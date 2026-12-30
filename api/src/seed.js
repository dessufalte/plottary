// Mengisi basis data dengan data contoh supaya aplikasi bisa langsung dicoba.
// Aman dijalankan berulang: isinya dihapus dulu.
//
// Jalankan: cd api && npm run seed

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { bukaDb } from "./db.js";
import { hashSandi, tandaTangani } from "./auth.js";

const db = bukaDb();
const q = (s) => db.prepare(s);
const sekarang = () => new Date().toISOString();
const jamLalu = (j) => new Date(Date.now() - j * 3_600_000).toISOString();

for (const t of ["reviews", "orders", "sales_daily", "coupons", "products", "vendors"]) {
  db.exec(`DELETE FROM ${t}`);
}

const VENDOR = [
  {
    nama: "Warung Berkah",
    email: "owner@warungberkah.com",
    kategori: "Restoran",
    deskripsi: "Restoran keluarga dengan masakan tradisional Indonesia yang lezat dan terjangkau.",
    alamat: "Jl. Sudirman No. 123, Jakarta Pusat",
    jam_buka: "08:00 - 20:00",
    telepon: "+62 812-3456-7890",
  },
  {
    nama: "Toko Roti Segar",
    email: "owner@rotisegar.com",
    kategori: "Toko Roti",
    deskripsi: "Roti dan kue dipanggang setiap pagi. Sisa produksi sore dijual hemat.",
    alamat: "Jl. Melawai Raya No. 8, Jakarta Selatan",
    jam_buka: "06:00 - 19:00",
    telepon: "+62 813-2222-1111",
  },
  {
    nama: "Kafe Hijau",
    email: "owner@kafehijau.com",
    kategori: "Kafe",
    deskripsi: "Kafe dengan menu sehat berbahan sayuran organik lokal.",
    alamat: "Jl. Kemang Raya No. 45, Jakarta Selatan",
    jam_buka: "09:00 - 22:00",
    telepon: "+62 811-9999-8888",
  },
];

const PRODUK = [
  {
    vendor: "Warung Berkah",
    nama: "Nasi Goreng Spesial",
    kategori: "Siap Santap",
    deskripsi: "Nasi goreng dengan telur, ayam suwir dan acar. Dimasak pagi ini.",
    harga_normal: 35000,
    harga_hemat: 15000,
    kupon: 2,
    stok: 8,
    berat_gram: 350,
    foto_url: "/images/nasiGorengSpesial.png",
    jam_lalu: 1,
    mode_simpan: "panas",
    suhu_c: 63,
    berkuah: 0,
  },
  {
    vendor: "Warung Berkah",
    nama: "Soto Ayam Kuah Bening",
    kategori: "Siap Santap",
    deskripsi: "Soto ayam kampung dengan kuah bening, disimpan panas di wadah pemanas.",
    harga_normal: 28000,
    harga_hemat: 12000,
    kupon: 1,
    stok: 6,
    berat_gram: 400,
    foto_url: "",
    jam_lalu: 2,
    mode_simpan: "panas",
    suhu_c: 65,
    berkuah: 1,
  },
  {
    vendor: "Toko Roti Segar",
    nama: "Roti Croissant",
    kategori: "Roti & Kue",
    deskripsi: "Croissant mentega, dipanggang subuh tadi.",
    harga_normal: 25000,
    harga_hemat: 10000,
    kupon: 1,
    stok: 12,
    berat_gram: 80,
    foto_url: "/images/croissant.png",
    jam_lalu: 5,
    mode_simpan: "ruang",
    suhu_c: 28,
    berkuah: 0,
  },
  {
    vendor: "Toko Roti Segar",
    nama: "Donat Aneka Rasa",
    kategori: "Roti & Kue",
    deskripsi: "Donat isi cokelat, keju dan selai stroberi.",
    harga_normal: 30000,
    harga_hemat: 12000,
    kupon: 1,
    stok: 6,
    berat_gram: 300,
    foto_url: "/images/donatAnekaRasa.png",
    jam_lalu: 9,
    mode_simpan: "ruang",
    suhu_c: 29,
    berkuah: 0,
  },
  {
    vendor: "Kafe Hijau",
    nama: "Salad Bowl Organik",
    kategori: "Buah & Sayur",
    deskripsi: "Salad sayuran organik dengan dressing wijen, disimpan di lemari pendingin.",
    harga_normal: 45000,
    harga_hemat: 20000,
    kupon: 2,
    stok: 5,
    berat_gram: 250,
    foto_url: "/images/saladBowlOrganik.png",
    jam_lalu: 3,
    mode_simpan: "dingin",
    suhu_c: 4,
    berkuah: 0,
  },
  {
    vendor: "Kafe Hijau",
    nama: "Sandwich Ayam",
    kategori: "Siap Santap",
    deskripsi: "Roti gandum isi ayam panggang, selada dan tomat.",
    harga_normal: 35000,
    harga_hemat: 16000,
    kupon: 2,
    stok: 7,
    berat_gram: 220,
    foto_url: "/images/sandwichAyam.png",
    jam_lalu: 2,
    mode_simpan: "dingin",
    suhu_c: 5,
    berkuah: 0,
  },
];

const idVendor = new Map();
for (const v of VENDOR) {
  const id = randomUUID();
  idVendor.set(v.nama, id);
  q(
    `INSERT INTO vendors (id, nama, email, sandi_hash, kategori, deskripsi, alamat, jam_buka, telepon, dibuat_pada)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, v.nama, v.email, hashSandi("rahasia123"), v.kategori, v.deskripsi, v.alamat, v.jam_buka, v.telepon, sekarang());
}

const idProduk = [];
for (const p of PRODUK) {
  const id = randomUUID();
  idProduk.push({ id, vendor: p.vendor, harga: p.harga_hemat });
  q(
    `INSERT INTO products (id, vendor_id, nama, kategori, deskripsi, harga_normal, harga_hemat, kupon, stok,
                           berat_gram, foto_url, dimasak_pada, mode_simpan, suhu_c, berkuah, dibuat_pada)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    idVendor.get(p.vendor),
    p.nama,
    p.kategori,
    p.deskripsi,
    p.harga_normal,
    p.harga_hemat,
    p.kupon,
    p.stok,
    p.berat_gram,
    p.foto_url,
    jamLalu(p.jam_lalu),
    p.mode_simpan,
    p.suhu_c,
    p.berkuah,
    sekarang(),
  );
}

// Satu kupon contoh supaya alur beli bisa dicoba tanpa membeli dulu.
const KODE_CONTOH = "MAKMUR-A1B2C3D4";
const emailContoh = "pembeli@contoh.com";
const dibuat = sekarang();
q(
  `INSERT INTO coupons (kode, email, jumlah, harga, tanda_tangan, kedaluwarsa, dibuat_pada)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
).run(
  KODE_CONTOH,
  emailContoh,
  10,
  35000,
  tandaTangani(`${KODE_CONTOH}|${emailContoh}|10|${dibuat}`),
  new Date(Date.now() + 30 * 86_400_000).toISOString(),
  dibuat,
);

// Riwayat penjualan 14 hari supaya dasbor dan model harga punya bahan.
for (const p of idProduk) {
  for (let h = 14; h >= 1; h--) {
    const terjual = 2 + ((h * 7 + p.harga) % 6);
    q(
      `INSERT INTO sales_daily (product_id, tanggal, terjual, harga_hemat)
       VALUES (?, date('now', ?), ?, ?)`,
    ).run(p.id, `-${h} days`, terjual, p.harga);
  }
}

console.log(`Terisi: ${VENDOR.length} vendor, ${PRODUK.length} produk, 1 kupon contoh.`);
console.log(`Login vendor  : ${VENDOR[0].email} / rahasia123`);
console.log(`Kupon contoh  : ${KODE_CONTOH} (email ${emailContoh}, 10 kupon)`);
