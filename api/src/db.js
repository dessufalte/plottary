// Basis data: SQLite bawaan Node (node:sqlite), tanpa dependensi dan tanpa
// kredensial awan. Satu berkas di api/data/makmur.db.

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AKAR = resolve(fileURLToPath(new URL("..", import.meta.url)));

const SKEMA = `
CREATE TABLE IF NOT EXISTS vendors (
  id          TEXT PRIMARY KEY,
  nama        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  sandi_hash  TEXT NOT NULL,
  kategori    TEXT NOT NULL DEFAULT 'Restoran',
  deskripsi   TEXT NOT NULL DEFAULT '',
  alamat      TEXT NOT NULL DEFAULT '',
  jam_buka    TEXT NOT NULL DEFAULT '',
  telepon     TEXT NOT NULL DEFAULT '',
  dibuat_pada TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id             TEXT PRIMARY KEY,
  vendor_id      TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  nama           TEXT NOT NULL,
  kategori       TEXT NOT NULL,
  deskripsi      TEXT NOT NULL DEFAULT '',
  harga_normal   INTEGER NOT NULL CHECK (harga_normal > 0),
  harga_hemat    INTEGER NOT NULL CHECK (harga_hemat > 0),
  kupon          INTEGER NOT NULL DEFAULT 1 CHECK (kupon > 0),
  stok           INTEGER NOT NULL CHECK (stok >= 0),
  berat_gram     INTEGER NOT NULL DEFAULT 0,
  foto_url       TEXT NOT NULL DEFAULT '',
  dimasak_pada   TEXT NOT NULL,
  mode_simpan    TEXT NOT NULL,
  suhu_c         REAL,
  berkuah        INTEGER NOT NULL DEFAULT 0,
  aktif          INTEGER NOT NULL DEFAULT 1,
  dibuat_pada    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_vendor ON products(vendor_id);

-- Kupon Makmur: pembeli membeli paket kupon, lalu membelanjakannya ke produk.
CREATE TABLE IF NOT EXISTS coupons (
  kode         TEXT PRIMARY KEY,
  email        TEXT NOT NULL,
  jumlah       INTEGER NOT NULL CHECK (jumlah > 0),
  terpakai     INTEGER NOT NULL DEFAULT 0 CHECK (terpakai >= 0),
  harga        INTEGER NOT NULL,
  tanda_tangan TEXT NOT NULL,
  kedaluwarsa  TEXT NOT NULL,
  dibuat_pada  TEXT NOT NULL,
  CHECK (terpakai <= jumlah)
);
CREATE INDEX IF NOT EXISTS idx_coupons_email ON coupons(email);

-- Voucher hasil penukaran kupon dengan satu produk.
CREATE TABLE IF NOT EXISTS orders (
  kode          TEXT PRIMARY KEY,
  product_id    TEXT NOT NULL REFERENCES products(id),
  vendor_id     TEXT NOT NULL REFERENCES vendors(id),
  coupon_kode   TEXT NOT NULL REFERENCES coupons(kode),
  email         TEXT NOT NULL,
  kupon_dipakai INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'aktif',
  dibuat_pada   TEXT NOT NULL,
  ditukar_pada  TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_vendor ON orders(vendor_id);

CREATE TABLE IF NOT EXISTS reviews (
  id          TEXT PRIMARY KEY,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  vendor_id   TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  order_kode  TEXT REFERENCES orders(kode),
  nama        TEXT NOT NULL,
  bintang     INTEGER NOT NULL CHECK (bintang BETWEEN 1 AND 5),
  rasa        INTEGER CHECK (rasa BETWEEN 1 AND 5),
  kebersihan  INTEGER CHECK (kebersihan BETWEEN 1 AND 5),
  kesegaran   INTEGER CHECK (kesegaran BETWEEN 1 AND 5),
  isi         TEXT NOT NULL DEFAULT '',
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_vendor ON reviews(vendor_id);

-- Riwayat penjualan harian per produk, bahan masukan model penjualan.
CREATE TABLE IF NOT EXISTS sales_daily (
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  tanggal     TEXT NOT NULL,
  terjual     INTEGER NOT NULL DEFAULT 0,
  harga_hemat INTEGER NOT NULL,
  PRIMARY KEY (product_id, tanggal)
);

-- Rantai hash kejadian voucher. Lihat src/rantai.js. Tidak pernah diubah atau
-- dihapus: satu-satunya operasi yang sah adalah menambah di ujung.
CREATE TABLE IF NOT EXISTS rantai (
  urut         INTEGER PRIMARY KEY,
  waktu        TEXT NOT NULL,
  jenis        TEXT NOT NULL,
  voucher_kode TEXT NOT NULL,
  muatan       TEXT NOT NULL,
  hash_sebelum TEXT NOT NULL,
  hash         TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_rantai_voucher ON rantai(voucher_kode);

-- Foto produk, dengan cap waktu server dan hasil pemeriksaan modelnya.
CREATE TABLE IF NOT EXISTS photos (
  id            TEXT PRIMARY KEY,
  vendor_id     TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  berkas        TEXT NOT NULL,
  -- Cap waktu SERVER, bukan dari perangkat vendor: itu satu-satunya waktu yang
  -- tidak bisa diatur oleh yang mengunggah.
  diterima_pada TEXT NOT NULL,
  sidik         TEXT NOT NULL,
  analisa       TEXT NOT NULL,
  dipakai_oleh  TEXT REFERENCES products(id)
);
CREATE INDEX IF NOT EXISTS idx_photos_vendor ON photos(vendor_id);

-- Laporan pembeli atas sebuah produk.
CREATE TABLE IF NOT EXISTS reports (
  id          TEXT PRIMARY KEY,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  vendor_id   TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  order_kode  TEXT NOT NULL REFERENCES orders(kode),
  email       TEXT NOT NULL,
  sebab       TEXT NOT NULL,
  isi         TEXT NOT NULL DEFAULT '',
  dibuat_pada TEXT NOT NULL,
  -- Satu voucher satu laporan: mencegah satu orang menenggelamkan produk sendirian.
  UNIQUE (order_kode)
);
CREATE INDEX IF NOT EXISTS idx_reports_product ON reports(product_id);
`;


export function bukaDb(path = process.env.DB_PATH || "data/makmur.db") {
  const berkas = resolve(AKAR, path);
  mkdirSync(dirname(berkas), { recursive: true });
  const db = new DatabaseSync(berkas);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(SKEMA);
  return db;
}
