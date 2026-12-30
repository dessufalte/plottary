// Rantai hash tiket: catatan kejadian voucher yang tidak bisa diubah diam-diam.
//
// Tiap baris menyimpan hash dirinya sendiri yang ikut memuat hash baris
// sebelumnya. Mengubah satu baris lama berarti hash baris itu tidak lagi cocok,
// dan karena hash itu ikut dihitung di baris berikutnya, seluruh rantai
// sesudahnya ikut rusak. Jadi pemalsuan ketahuan tanpa perlu pihak ketiga.
//
// Ini bukan blockchain: tidak ada jaringan, konsensus, maupun biaya gas. Yang
// diberikan blockchain dan tidak diberikan di sini adalah bukti bahwa bukan
// pemilik server sendiri yang menulis ulang seluruh rantai dari awal. Untuk itu
// hash puncaknya perlu ditanam ke tempat di luar kendali kita; lihat
// akarRantai() yang sudah menyiapkan nilainya.
//
// shortcut: belum ada jangkar ke luar, jadi rantai ini tahan terhadap perubahan
// diam-diam di satu baris, bukan terhadap penulisan ulang total oleh pemilik
// server. Tambahkan penjangkaran harian kalau sudah dipakai sungguhan.

import { createHash } from "node:crypto";

const AWAL = "0".repeat(64);

/** Hash satu mata rantai. Urutan ruasnya ikut menentukan hasil, jangan diubah. */
export function hitungHash({ urut, waktu, jenis, voucher_kode, muatan, hash_sebelum }) {
  return createHash("sha256")
    .update(`${urut}\n${waktu}\n${jenis}\n${voucher_kode}\n${muatan}\n${hash_sebelum}`)
    .digest("hex");
}

/**
 * Menambah satu kejadian ke rantai. Harus dipanggil di dalam transaksi yang
 * sama dengan perubahan yang dicatatnya, supaya rantai tidak pernah mencatat
 * kejadian yang batal, atau sebaliknya melewatkan kejadian yang jadi.
 */
export function catat(db, { jenis, voucherKode, muatan = {}, waktu }) {
  const sebelum = db
    .prepare("SELECT urut, hash FROM rantai ORDER BY urut DESC LIMIT 1")
    .get();

  const baris = {
    urut: (sebelum?.urut ?? 0) + 1,
    waktu: waktu ?? new Date().toISOString(),
    jenis,
    voucher_kode: voucherKode,
    // Kunci diurutkan supaya hash tidak bergantung pada urutan penulisan objek.
    muatan: JSON.stringify(muatan, Object.keys(muatan).sort()),
    hash_sebelum: sebelum?.hash ?? AWAL,
  };
  baris.hash = hitungHash(baris);

  db.prepare(
    `INSERT INTO rantai (urut, waktu, jenis, voucher_kode, muatan, hash_sebelum, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(baris.urut, baris.waktu, baris.jenis, baris.voucher_kode, baris.muatan, baris.hash_sebelum, baris.hash);

  return baris;
}

/**
 * Menghitung ulang seluruh rantai dan melaporkan mata rantai pertama yang
 * rusak. Sengaja menghitung ulang semuanya, bukan memeriksa hash terakhir saja:
 * yang ingin diketahui adalah di mana perubahannya, bukan sekadar ada atau tidak.
 */
export function verifikasi(db) {
  const baris = db.prepare("SELECT * FROM rantai ORDER BY urut ASC").all();
  let sebelum = AWAL;
  let urutDiharap = 1;

  for (const b of baris) {
    if (b.urut !== urutDiharap) {
      return { sah: false, diperiksa: urutDiharap - 1, rusak_di: b.urut, sebab: `nomor urut melompat, seharusnya ${urutDiharap}` };
    }
    if (b.hash_sebelum !== sebelum) {
      return { sah: false, diperiksa: urutDiharap - 1, rusak_di: b.urut, sebab: "tidak menyambung ke mata rantai sebelumnya" };
    }
    if (hitungHash(b) !== b.hash) {
      return { sah: false, diperiksa: urutDiharap - 1, rusak_di: b.urut, sebab: "isi baris berubah setelah dicatat" };
    }
    sebelum = b.hash;
    urutDiharap += 1;
  }

  return { sah: true, diperiksa: baris.length, akar: sebelum };
}

/** Hash puncak rantai: satu nilai yang mewakili seluruh riwayat. */
export function akarRantai(db) {
  return db.prepare("SELECT hash FROM rantai ORDER BY urut DESC LIMIT 1").get()?.hash ?? AWAL;
}

/** Jejak satu voucher, untuk ditunjukkan ke pembeli. */
export function jejakVoucher(db, kode) {
  return db
    .prepare("SELECT urut, waktu, jenis, muatan, hash_sebelum, hash FROM rantai WHERE voucher_kode = ? ORDER BY urut ASC")
    .all(kode)
    .map((b) => ({ ...b, muatan: JSON.parse(b.muatan) }));
}
