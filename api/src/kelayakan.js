// Penilai kelayakan konsumsi pangan surplus.
//
// Ini mesin aturan, bukan model statistik: keluarannya harus bisa
// dipertanggungjawabkan ke regulasi, bukan ke data latih. Setiap angka diambil
// dari shared/aturan-pangan.json dan setiap keputusan membawa kode aturannya.
//
// Keamanan pangan dinilai dari dua hal yang memang dikendalikan vendor:
// suhu penyimpanan dan lama waktu sejak matang. Mutu (masih enak atau tidak)
// dinilai terpisah dengan batas internal Makmur yang lebih ketat.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ATURAN = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../shared/aturan-pangan.json", import.meta.url)), "utf8"),
);

export const MODE_SIMPAN = ["panas", "dingin", "beku", "ruang"];
export const KATEGORI = Object.keys(ATURAN.batas_mutu_jam);

const JAM = 3_600_000;

/** Aturan yang bisa dirujuk keluaran penilaian. */
export const ATURAN_RUJUKAN = {
  SUHU_PANAS_KURANG: {
    pesan: `Pangan panas tersimpan di bawah ${ATURAN.suhu.panas_min_c} C.`,
    sumber: ATURAN.suhu.panas_min_c_sumber,
  },
  SUHU_DINGIN_LEBIH: {
    pesan: `Pangan dingin tersimpan di atas ${ATURAN.suhu.dingin_maks_c} C.`,
    sumber: ATURAN.suhu.dingin_maks_c_sumber,
  },
  SUHU_BEKU_LEBIH: {
    pesan: `Pangan beku tersimpan di atas ${ATURAN.suhu.beku_maks_c} C.`,
    sumber: ATURAN.suhu.beku_maks_c_sumber,
  },
  ZONA_BAHAYA: {
    pesan: `Suhu berada di zona bahaya ${ATURAN.suhu.zona_bahaya_c[0]}-${ATURAN.suhu.zona_bahaya_c[1]} C.`,
    sumber: ATURAN.suhu.zona_bahaya_sumber,
  },
  SUAM_TERLAMPAUI: {
    pesan: `Suhu pangan melewati ${ATURAN.suhu.batas_suam_c} C, batas kendali waktu gugur.`,
    sumber: ATURAN.suhu.batas_suam_c_sumber,
  },
  WAKTU_RUANG: {
    pesan: `Tanpa kendali suhu, batasnya ${ATURAN.batas_waktu_jam.ruang_dari_suhu_aman} jam sejak keluar dari suhu aman.`,
    sumber: ATURAN.batas_waktu_jam.ruang_dari_suhu_aman_sumber,
  },
  WAKTU_DINGIN: {
    pesan: `Pangan siap santap yang didinginkan maksimal ${ATURAN.batas_waktu_jam.dingin_maks_hari} hari pada ${ATURAN.suhu.dingin_maks_c} C atau kurang.`,
    sumber: ATURAN.batas_waktu_jam.dingin_maks_hari_sumber,
  },
  WAJIB_DINGIN: {
    pesan: "Kategori ini wajib disimpan dingin, tidak boleh di suhu ruang atau panas.",
    sumber: ATURAN.kategori_wajib_dingin_sumber,
  },
  BATAS_MUTU: {
    pesan: "Melewati batas mutu internal Makmur untuk kategori dan cara simpan ini.",
    sumber: ["Batas internal Makmur, bukan regulasi. Lihat batas_mutu_jam di shared/aturan-pangan.json."],
  },
  LEWAT_BATAS: {
    pesan: "Pangan matang sisa yang melampaui batas waktu konsumsi dan suhu penyimpanan tidak boleh dikonsumsi.",
    sumber: ["PMK2-2023: pangan matang sisa jika sudah melampaui batas waktu konsumsi dan suhu penyimpanan tidak boleh dikonsumsi"],
  },
};

function jamMutu(kategori, mode) {
  const baris = ATURAN.batas_mutu_jam[kategori] ?? ATURAN.batas_mutu_jam["Lainnya"];
  return baris[mode];
}

/**
 * Menilai satu produk.
 *
 * @param {object} p
 * @param {string} p.kategori      salah satu KATEGORI
 * @param {string} p.modeSimpan    salah satu MODE_SIMPAN
 * @param {string|Date} p.dimasakPada  waktu matang / keluar dari dapur (ISO)
 * @param {number|null} [p.suhuC]  suhu penyimpanan terakhir yang tercatat, null bila belum diukur
 * @param {boolean} [p.berkuah]    pangan berkuah wajib panas di atas 60 C
 * @param {Date} [p.sekarang]
 * @returns {{status: 'layak'|'segera'|'tolak', aman: boolean, skor: number,
 *            batasKonsumsi: string, sisaMenit: number, alasan: Array, peringatan: Array}}
 */
export function nilaiKelayakan(p) {
  const sekarang = p.sekarang ?? new Date();
  const dimasak = new Date(p.dimasakPada);
  if (Number.isNaN(dimasak.getTime())) throw new TypeError("dimasakPada bukan tanggal yang sah");
  if (!MODE_SIMPAN.includes(p.modeSimpan)) throw new TypeError(`modeSimpan tidak dikenal: ${p.modeSimpan}`);

  const kategori = KATEGORI.includes(p.kategori) ? p.kategori : "Lainnya";
  const suhu = p.suhuC ?? null;
  let mode = p.modeSimpan;

  const pelanggaran = []; // membatalkan kelayakan
  const peringatan = []; // tidak membatalkan, tapi perlu diperbaiki vendor

  // 1. Kategori yang regulasinya mewajibkan dingin.
  if (ATURAN.kategori_wajib_dingin.includes(kategori) && mode !== "dingin" && mode !== "beku") {
    pelanggaran.push("WAJIB_DINGIN");
  }

  // 2. Kesesuaian suhu dengan cara simpan yang diklaim vendor.
  if (suhu === null) {
    peringatan.push("ZONA_BAHAYA"); // belum ada bukti suhu, vendor diminta mengukur
  } else if (mode === "panas" && suhu < ATURAN.suhu.panas_min_c) {
    pelanggaran.push("SUHU_PANAS_KURANG");
    if (suhu > ATURAN.suhu.zona_bahaya_c[0]) pelanggaran.push("ZONA_BAHAYA");
  } else if (mode === "dingin" && suhu > ATURAN.suhu.dingin_maks_c) {
    pelanggaran.push("SUHU_DINGIN_LEBIH");
    if (suhu < ATURAN.suhu.zona_bahaya_c[1]) pelanggaran.push("ZONA_BAHAYA");
  } else if (mode === "beku" && suhu > ATURAN.suhu.beku_maks_c) {
    pelanggaran.push("SUHU_BEKU_LEBIH");
  } else if (mode === "ruang" && suhu > ATURAN.suhu.batas_suam_c) {
    // Kendali waktu hanya sah selama pangan tidak melewati batas suam.
    peringatan.push("SUAM_TERLAMPAUI");
  }

  // 3. Pangan berkuah: regulasi mewajibkan kondisi panas di atas 60 C.
  if (p.berkuah && mode !== "panas" && mode !== "dingin" && mode !== "beku") {
    pelanggaran.push("SUHU_PANAS_KURANG");
  }

  // 4. Batas waktu konsumsi: ambil yang paling cepat habis antara keamanan dan mutu.
  const kandidat = [];
  if (mode === "ruang") {
    // Sengaja selalu memakai opsi 4 jam, bukan 6 jam. Opsi 6 jam di FC-2022
    // 3-501.19(C) menuntut pemantauan suhu berkala yang tidak dimiliki aplikasi ini.
    kandidat.push({ jam: ATURAN.batas_waktu_jam.ruang_dari_suhu_aman, kode: "WAKTU_RUANG" });
  }
  if (mode === "dingin") {
    kandidat.push({ jam: ATURAN.batas_waktu_jam.dingin_maks_hari * 24, kode: "WAKTU_DINGIN" });
  }
  kandidat.push({ jam: jamMutu(kategori, mode), kode: "BATAS_MUTU" });

  const terketat = kandidat.reduce((a, b) => (b.jam < a.jam ? b : a));
  const totalMenit = terketat.jam * 60;
  const batasKonsumsi = new Date(dimasak.getTime() + terketat.jam * JAM);
  const sisaMenit = Math.round((batasKonsumsi.getTime() - sekarang.getTime()) / 60_000);

  if (sisaMenit <= 0) pelanggaran.push("LEWAT_BATAS");

  // 5. Status akhir.
  const aman = pelanggaran.length === 0;
  const rasio = Math.max(0, Math.min(1, sisaMenit / totalMenit));
  let status;
  if (!aman) {
    status = "tolak";
  } else if (
    sisaMenit <= ATURAN.ambang_status.segera_jika_sisa_menit_kurang_dari_sama_dengan ||
    rasio <= ATURAN.ambang_status.segera_jika_sisa_rasio_kurang_dari_sama_dengan
  ) {
    status = "segera";
  } else {
    status = "layak";
  }

  const jelaskan = (kode) => ({ kode, ...ATURAN_RUJUKAN[kode] });

  return {
    status,
    aman,
    skor: Number(rasio.toFixed(3)),
    batasKonsumsi: batasKonsumsi.toISOString(),
    sisaMenit,
    dasarBatas: terketat.kode,
    alasan: [...new Set(pelanggaran)].map(jelaskan),
    peringatan: [...new Set(peringatan)].map(jelaskan),
  };
}

/** Label pendek untuk ditampilkan di kartu produk. */
export function labelStatus(status) {
  return { layak: "Layak", segera: "Segera habiskan", tolak: "Tidak layak" }[status] ?? status;
}

export { ATURAN };
