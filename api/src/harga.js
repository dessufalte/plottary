// Saran harga hemat untuk produk surplus.
//
// Model permintaannya dilatih di ml/ (Python) lalu diekspor sebagai kurva
// respons diskon per kategori ke ml/models/model-penjualan.json. Di sini kurva
// itu hanya dibaca dan dipakai mencari harga dengan perkiraan pemasukan
// tertinggi yang masih bisa menghabiskan stok sebelum batas konsumsi.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BERKAS = fileURLToPath(new URL("../../ml/models/model-penjualan.json", import.meta.url));

// Laju dugaan saat produk belum punya riwayat: bagian stok yang dianggap laku
// tiap jam di harga normal. Harus laju per jam, bukan bagian dari sisa waktu --
// kalau dibagi sisa waktu, sisa waktunya saling meniadakan dan saran harganya
// jadi sama saja untuk 6 jam lagi dan 2 jam lagi.
const BAGIAN_STOK_LAKU_PER_JAM = 0.1;

let model = null;
let dimuatPada = 0;

function muat() {
  if (!existsSync(BERKAS)) return null;
  // Muat ulang kalau sudah lebih dari semenit, supaya hasil latihan baru
  // terpakai tanpa perlu menyalakan ulang server.
  if (!model || Date.now() - dimuatPada > 60_000) {
    model = JSON.parse(readFileSync(BERKAS, "utf8"));
    dimuatPada = Date.now();
  }
  return model;
}

export function modelSiap() {
  return muat() !== null;
}

/** Pengali permintaan pada diskon tertentu, interpolasi linear dari kurva. */
function pengaliDiskon(kurva, diskon) {
  const titik = kurva.titik;
  if (diskon <= titik[0].diskon) return titik[0].pengali;
  const akhir = titik[titik.length - 1];
  if (diskon >= akhir.diskon) return akhir.pengali;
  for (let i = 1; i < titik.length; i++) {
    const a = titik[i - 1];
    const b = titik[i];
    if (diskon <= b.diskon) {
      const t = (diskon - a.diskon) / (b.diskon - a.diskon);
      return a.pengali + t * (b.pengali - a.pengali);
    }
  }
  return akhir.pengali;
}

/**
 * @param {object} produk baris produk yang sudah lewat denganKelayakan()
 * @param {number} [lajuDasarPerJam] penjualan per jam pada diskon acuan; kalau
 *        tidak diberi, dipakai perkiraan dari stok dan sisa waktu.
 */
export function sarankanHarga(produk, lajuDasarPerJam) {
  const m = muat();
  if (!m) {
    throw new Error("Model penjualan belum ada. Jalankan: cd ml && python latih_penjualan.py");
  }

  const kurva = m.kurva[produk.kategori] ?? m.kurva["Lainnya"] ?? Object.values(m.kurva)[0];
  const jamTersisa = Math.max(0, produk.kelayakan.sisaMenit / 60);
  const stok = produk.stok;

  if (jamTersisa <= 0 || stok <= 0) {
    return {
      model: m.meta,
      kategori: produk.kategori,
      jam_tersisa: Number(jamTersisa.toFixed(2)),
      pesan: jamTersisa <= 0 ? "Sudah lewat batas konsumsi, tidak ada saran harga." : "Stok habis.",
      pilihan: [],
    };
  }

  // Tanpa riwayat, laju di harga normal ditebak rendah: produk ini ada di Makmur
  // justru karena tidak laku di harga normal menjelang batas waktunya. Angkanya
  // asumsi, bukan hasil model, dan dinyatakan begitu di keluaran.
  // shortcut: SEBAGIAN_LAKU_TANPA_DISKON ditebak, bukan diukur; ganti dengan laju
  // nyata per produk begitu sales_daily punya riwayat yang cukup.
  const laju = lajuDasarPerJam ?? stok * BAGIAN_STOK_LAKU_PER_JAM;

  const pilihan = m.meta.diskon_diuji.map((diskon) => {
    const harga = Math.max(500, Math.round((produk.harga_normal * (1 - diskon)) / 500) * 500);
    const perkiraan = laju * pengaliDiskon(kurva, diskon) * jamTersisa;
    const terjual = Math.min(stok, perkiraan);
    const terbuang = Math.max(0, stok - terjual);
    return {
      diskon_persen: Math.round(diskon * 100),
      harga_hemat: harga,
      perkiraan_terjual: Number(terjual.toFixed(1)),
      perkiraan_terbuang: Number(terbuang.toFixed(1)),
      perkiraan_pemasukan: Math.round(terjual * harga),
    };
  });

  // Tujuannya bukan pemasukan tertinggi. Pada data sumbernya permintaan tidak
  // elastis (diskon 70% cuma menaikkan permintaan sekitar 1,5 kali), jadi
  // memaksimalkan pemasukan selalu berujung "jual harga penuh" -- padahal porsi
  // yang tidak terjual nilainya nol, bukan tetap. Jadi: diskon paling kecil yang
  // diperkirakan masih menghabiskan stok; kalau tidak ada yang sanggup, ambil
  // diskon terdalam yang diuji.
  const habis = pilihan.find((p) => p.perkiraan_terbuang < 0.5);
  const terbaik = habis ?? pilihan[pilihan.length - 1];
  const sekarangIni = pilihan.reduce((a, b) =>
    Math.abs(b.harga_hemat - produk.harga_hemat) < Math.abs(a.harga_hemat - produk.harga_hemat) ? b : a,
  );

  return {
    model: m.meta,
    kategori: produk.kategori,
    jam_tersisa: Number(jamTersisa.toFixed(2)),
    stok,
    harga_sekarang: produk.harga_hemat,
    saran: terbaik,
    selisih_pemasukan: terbaik.perkiraan_pemasukan - sekarangIni.perkiraan_pemasukan,
    pilihan,
    alasan: habis
      ? "Diskon paling kecil yang diperkirakan masih menghabiskan stok sebelum batas konsumsi."
      : "Tidak ada diskon yang diuji yang diperkirakan sanggup menghabiskan stok, jadi dipakai yang terdalam.",
    catatan:
      lajuDasarPerJam == null
        ? `Produk ini belum punya riwayat penjualan. Diasumsikan di harga normal sekitar ${Math.round(
            BAGIAN_STOK_LAKU_PER_JAM * 100,
          )}% stok laku tiap jam; kurva diskonnya dari model, laju awal ini tebakan.`
        : "Laju penjualan diambil dari riwayat produk ini.",
  };
}
