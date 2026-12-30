// Foto produk: disimpan, dicap waktu oleh server, lalu diperiksa model di ml/.
//
// Yang bisa dijamin dan yang tidak, supaya tidak ada yang salah paham:
//
//   BISA   - foto ini sampai ke server kami pada waktu tertentu (cap waktu kami,
//            bukan cap waktu dari perangkat vendor, yang bisa diatur sesuka hati)
//   BISA   - foto ini belum pernah dipakai vendor yang sama sebelumnya
//   BISA   - isi fotonya makanan, dan kira-kira makanan apa
//   BISA   - ada tanda kerusakan terlihat (khusus buah utuh)
//   TIDAK  - foto ini benar-benar diambil langsung dari kamera saat itu juga
//
// Yang terakhir memang tidak bisa dijamin di web mana pun: kamera virtual, atau
// memotret layar yang menampilkan foto lama, akan lolos. Jadi antarmuka hanya
// membuka kamera dan menutup jalur galeri sebagai penghalang, dan kekuatan
// sebenarnya ada di gabungan cap waktu + anti-daur-ulang + laporan pembeli.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const AKAR = resolve(fileURLToPath(new URL("..", import.meta.url)));
const FOLDER = resolve(AKAR, process.env.FOTO_PATH || "data/foto");
const LAYANAN = process.env.LAYANAN_FOTO || "http://127.0.0.1:5005";

// Foto harus masih baru saat produk didaftarkan. Ini yang membuat cap waktu
// server ada gunanya: vendor tidak bisa memotret pagi lalu mendaftarkan malam.
export const UMUR_FOTO_MENIT = 15;

const BATAS_BYTE = 8 * 1024 * 1024;

export function siapkanFolder() {
  mkdirSync(FOLDER, { recursive: true });
  return FOLDER;
}

export function simpanFoto(base64) {
  const bersih = String(base64 || "").replace(/^data:image\/\w+;base64,/, "");
  const data = Buffer.from(bersih, "base64");
  if (data.length === 0) throw new Error("Foto kosong");
  if (data.length > BATAS_BYTE) throw new Error("Foto terlalu besar, maksimal 8 MB");
  // Periksa isi, bukan nama berkas: yang dikirim pembuat berkas bisa dibohongi.
  const jpeg = data[0] === 0xff && data[1] === 0xd8;
  const png = data[0] === 0x89 && data[1] === 0x50;
  if (!jpeg && !png) throw new Error("Berkas bukan JPEG atau PNG");

  const id = randomUUID();
  const nama = `${id}.${jpeg ? "jpg" : "png"}`;
  siapkanFolder();
  writeFileSync(resolve(FOLDER, nama), data);
  return { id, nama, url: `/foto/${nama}`, data };
}

/** Memanggil layanan Python. Kalau layanan mati, pemanggil yang memutuskan. */
export async function analisa(data, { kategori, fiturLama = [] }) {
  const res = await fetch(`${LAYANAN}/analisa`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ foto_hex: data.toString("hex"), kategori, fitur_lama: fiturLama }),
    signal: AbortSignal.timeout(60_000),
  });
  const isi = await res.json();
  if (!res.ok) throw new Error(isi.error || "Layanan foto menolak foto ini");
  return isi;
}

export async function layananHidup() {
  try {
    const r = await fetch(`${LAYANAN}/sehat`, { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Deskripsi produk ditulis sistem, bukan vendor. Isinya hanya yang bisa
 * dipertanggungjawabkan: hasil mesin kelayakan dan hasil pemeriksaan foto.
 * Vendor tidak bisa menulis "masih segar banget" di atas makanan yang sudah
 * lewat batas.
 */
export function susunDeskripsi({ nama, kategori, kelayakan, mode_simpan, suhu_c, analisaFoto }) {
  const b = [];
  const simpan = {
    panas: "dijaga panas di wadah pemanas",
    dingin: "disimpan di lemari pendingin",
    beku: "disimpan beku",
    ruang: "disimpan di suhu ruang",
  }[mode_simpan];

  b.push(`${nama} dari kategori ${kategori}, ${simpan}${suhu_c != null ? ` pada ${suhu_c} °C` : ""}.`);

  const sisaJam = Math.floor(kelayakan.sisaMenit / 60);
  const sisaMenit = kelayakan.sisaMenit % 60;
  const sisa = sisaJam > 0 ? `${sisaJam} jam ${sisaMenit} menit` : `${sisaMenit} menit`;

  if (kelayakan.status === "layak") {
    b.push(`Masih layak dikonsumsi, batas aman ${sisa} lagi.`);
  } else if (kelayakan.status === "segera") {
    b.push(`Sebaiknya segera dihabiskan: sisa waktu aman tinggal ${sisa}.`);
  } else {
    b.push("Sudah melewati batas konsumsi dan tidak ditawarkan.");
  }

  if (kelayakan.peringatan?.length) {
    b.push(kelayakan.peringatan.map((p) => p.pesan).join(" "));
  }

  if (analisaFoto?.kerusakan?.diperiksa) {
    b.push(
      analisaFoto.kerusakan.rusak
        ? "Pemeriksaan foto menemukan tanda kerusakan."
        : "Pemeriksaan foto tidak menemukan tanda kerusakan terlihat.",
    );
  }

  b.push("Keterangan ini disusun otomatis dari waktu matang, suhu simpan dan foto produk.");
  return b.join(" ");
}
