// Uji alur utama API di atas basis data sementara di memori.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.JWT_SECRET ||= "rahasia-uji-jwt";
process.env.COUPON_SECRET ||= "rahasia-uji-kupon";

const folder = mkdtempSync(join(tmpdir(), "makmur-uji-"));
process.env.DB_PATH = join(folder, "uji.db");

const { buatApp } = await import("../src/app.js");
const { bukaDb } = await import("../src/db.js");

let server;
let asal;
let db;

before(async () => {
  db = bukaDb();
  server = buatApp(db).listen(0);
  await new Promise((r) => server.once("listening", r));
  asal = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  // Windows menolak menghapus berkas yang masih dipegang SQLite.
  db?.close();
  rmSync(folder, { recursive: true, force: true });
});

const panggil = async (jalan, opsi = {}) => {
  const res = await fetch(asal + jalan, {
    ...opsi,
    headers: { "content-type": "application/json", ...(opsi.headers ?? {}) },
    body: opsi.body ? JSON.stringify(opsi.body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

/**
 * Menyuntik satu baris foto yang sudah "diperiksa" langsung ke basis data.
 *
 * Uji ini tidak memanggil layanan Python: memuat model butuh dua menit dan uji
 * jadi bergantung pada proses luar. Yang diuji di sini adalah aturan API-nya --
 * foto wajib, nama harus dari kandidat, foto tidak boleh basi atau dipakai dua
 * kali. Ketepatan modelnya sendiri diukur di ml/latih_foto.py, bukan di sini.
 */
const sisipFoto = (ubah = {}) => {
  const id = `foto-uji-${Math.random().toString(36).slice(2, 10)}`;
  const analisa = {
    makanan: true,
    keyakinan_makanan: 0.97,
    kandidat_nama: [
      { nama: "Nasi Goreng", kategori: "Siap Santap", keyakinan: 0.8 },
      { nama: "Mie Goreng", kategori: "Siap Santap", keyakinan: 0.1 },
      { nama: "Apel", kategori: "Buah & Sayur", keyakinan: 0.03 },
    ],
    kerusakan: { diperiksa: false, sebab: "bukan buah" },
    foto_daur_ulang: false,
    ...ubah.analisa,
  };
  db.prepare(
    `INSERT INTO photos (id, vendor_id, berkas, diterima_pada, sidik, analisa)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    ubah.vendorId ?? vendorId,
    `${id}.jpg`,
    ubah.diterima_pada ?? new Date().toISOString(),
    JSON.stringify([]),
    JSON.stringify(analisa),
  );
  return id;
};

const produkBaru = (ubah = {}) => ({
  nama: "Nasi Goreng",
  foto_id: sisipFoto(),
  kategori: "Siap Santap",
  deskripsi: "Untuk pengujian",
  harga_normal: 35000,
  harga_hemat: 15000,
  kupon: 2,
  stok: 3,
  berat_gram: 350,
  dimasak_pada: new Date(Date.now() - 3_600_000).toISOString(),
  mode_simpan: "panas",
  suhu_c: 65,
  ...ubah,
});

let token;
let vendorId;
let productId;

test("health menjawab", async () => {
  const { status, body } = await panggil("/api/health");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
});

test("vendor bisa daftar lalu masuk", async () => {
  const daftar = await panggil("/api/auth/register", {
    method: "POST",
    body: { nama: "Warung Uji", email: "Uji@Warung.com", sandi: "rahasia123" },
  });
  assert.equal(daftar.status, 201);
  vendorId = daftar.body.vendor.id;
  assert.equal(daftar.body.vendor.email, "uji@warung.com", "email disimpan huruf kecil");

  const masuk = await panggil("/api/auth/login", {
    method: "POST",
    body: { email: "uji@warung.com", sandi: "rahasia123" },
  });
  assert.equal(masuk.status, 200);
  assert.ok(masuk.body.token);
  token = masuk.body.token;
});

test("email ganda ditolak dan sandi pendek ditolak", async () => {
  const ganda = await panggil("/api/auth/register", {
    method: "POST",
    body: { nama: "Lain", email: "uji@warung.com", sandi: "rahasia123" },
  });
  assert.equal(ganda.status, 409);

  const pendek = await panggil("/api/auth/register", {
    method: "POST",
    body: { nama: "Pendek", email: "pendek@uji.com", sandi: "123" },
  });
  assert.equal(pendek.status, 400);
});

test("sandi salah ditolak tanpa membocorkan email mana yang ada", async () => {
  const a = await panggil("/api/auth/login", { method: "POST", body: { email: "uji@warung.com", sandi: "salah" } });
  const b = await panggil("/api/auth/login", { method: "POST", body: { email: "tidakada@uji.com", sandi: "salah" } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test("konsol vendor tertutup tanpa token", async () => {
  const { status } = await panggil("/api/vendor/products");
  assert.equal(status, 401);
});

test("vendor menambah produk dan produk muncul di katalog", async () => {
  const tambah = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru(),
  });
  assert.equal(tambah.status, 201);
  productId = tambah.body.id;
  assert.equal(tambah.body.kelayakan.status, "layak");
  assert.equal(tambah.body.diskon_persen, 57);

  const katalog = await panggil("/api/products");
  assert.equal(katalog.status, 200);
  assert.ok(katalog.body.produk.some((p) => p.id === productId));
});

test("produk dengan harga hemat lebih mahal ditolak", async () => {
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ harga_hemat: 40000 }),
  });
  assert.equal(status, 400);
  assert.match(body.error, /harga_hemat harus lebih kecil/);
});

test("produk yang sudah lewat batas tidak muncul di katalog", async () => {
  const basi = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({
      nama: "Mie Goreng",
      mode_simpan: "ruang",
      suhu_c: 30,
      dimasak_pada: new Date(Date.now() - 9 * 3_600_000).toISOString(),
    }),
  });
  assert.equal(basi.status, 201);
  assert.equal(basi.body.kelayakan.status, "tolak");

  const katalog = await panggil("/api/products");
  assert.ok(!katalog.body.produk.some((p) => p.id === basi.body.id), "produk tidak layak tidak boleh ditawarkan");

  // Tapi vendor tetap melihatnya, supaya bisa ditindaklanjuti.
  const milikVendor = await panggil("/api/vendor/products", { headers: { authorization: `Bearer ${token}` } });
  assert.ok(milikVendor.body.produk.some((p) => p.id === basi.body.id));
});

let kodeKupon;

test("pembeli membeli paket kupon", async () => {
  const { status, body } = await panggil("/api/coupons/purchase", {
    method: "POST",
    body: { email: "pembeli@uji.com", paket_id: 5 },
  });
  assert.equal(status, 201);
  assert.equal(body.jumlah, 5);
  kodeKupon = body.kode;

  const cek = await panggil(`/api/coupons/${kodeKupon}`);
  assert.equal(cek.body.sah, true);
  assert.equal(cek.body.sisa, 5);
  assert.equal(cek.body.email, undefined, "email pembeli tidak boleh ikut terbuka");
});

test("email tidak sah ditolak saat beli kupon", async () => {
  const { status } = await panggil("/api/coupons/purchase", {
    method: "POST",
    body: { email: "bukan-email", paket_id: 1 },
  });
  assert.equal(status, 400);
});

let kodeVoucher;

test("kupon ditukar jadi voucher, stok dan kupon berkurang", async () => {
  const { status, body } = await panggil("/api/orders", {
    method: "POST",
    body: { product_id: productId, coupon_kode: kodeKupon, email: "pembeli@uji.com" },
  });
  assert.equal(status, 201);
  kodeVoucher = body.kode;
  assert.equal(body.kupon_dipakai, 2);

  const kupon = await panggil(`/api/coupons/${kodeKupon}`);
  assert.equal(kupon.body.sisa, 3);

  const produk = await panggil(`/api/products/${productId}`);
  assert.equal(produk.body.stok, 2);
});

test("kupon milik email lain tidak bisa dipakai", async () => {
  const { status } = await panggil("/api/orders", {
    method: "POST",
    body: { product_id: productId, coupon_kode: kodeKupon, email: "orang.lain@uji.com" },
  });
  assert.equal(status, 403);
});

test("kupon karangan ditolak", async () => {
  const { status } = await panggil("/api/orders", {
    method: "POST",
    body: { product_id: productId, coupon_kode: "MAKMUR-PALSU01", email: "pembeli@uji.com" },
  });
  assert.equal(status, 404);
});

test("kupon kurang dari kebutuhan produk ditolak", async () => {
  const beli = await panggil("/api/coupons/purchase", {
    method: "POST",
    body: { email: "kurang@uji.com", paket_id: 1 },
  });
  const { status, body } = await panggil("/api/orders", {
    method: "POST",
    body: { product_id: productId, coupon_kode: beli.body.kode, email: "kurang@uji.com" },
  });
  assert.equal(status, 400);
  assert.match(body.error, /butuh 2 kupon/);
});

test("voucher ditukar di toko hanya sekali", async () => {
  const pertama = await panggil(`/api/vendor/orders/${kodeVoucher}/redeem`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(pertama.status, 200);

  const kedua = await panggil(`/api/vendor/orders/${kodeVoucher}/redeem`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(kedua.status, 409);
});

test("ulasan hanya boleh dari voucher yang sudah ditukar, dan sekali saja", async () => {
  const sah = await panggil("/api/reviews", {
    method: "POST",
    body: { order_kode: kodeVoucher, nama: "Budi", bintang: 5, rasa: 5, kebersihan: 4, isi: "Enak" },
  });
  assert.equal(sah.status, 201);

  const ulang = await panggil("/api/reviews", {
    method: "POST",
    body: { order_kode: kodeVoucher, nama: "Budi", bintang: 1 },
  });
  assert.equal(ulang.status, 409);

  const palsu = await panggil("/api/reviews", {
    method: "POST",
    body: { order_kode: "MKM-TIDAKADA", nama: "X", bintang: 5 },
  });
  assert.equal(palsu.status, 404);

  const daftar = await panggil(`/api/reviews?vendor_id=${vendorId}`);
  assert.equal(daftar.body.ulasan.length, 1);
  assert.equal(daftar.body.sebaran["5"], 1);
});

test("dasbor vendor menghitung penjualan dan menandai produk bermasalah", async () => {
  const { status, body } = await panggil("/api/vendor/stats", { headers: { authorization: `Bearer ${token}` } });
  assert.equal(status, 200);
  assert.equal(body.produk_terjual, 1);
  assert.equal(body.total_pemasukan, 15000);
  assert.equal(body.makanan_diselamatkan_kg, 0.4);
  assert.equal(body.rating, 5);
  // Nama kini datang dari kandidat foto, jadi yang dicocokkan statusnya.
  assert.ok(body.perlu_perhatian.some((p) => p.status === "tolak"));
});

test("vendor lain tidak bisa mengubah produk milik orang", async () => {
  const lain = await panggil("/api/auth/register", {
    method: "POST",
    body: { nama: "Toko Lain", email: "lain@uji.com", sandi: "rahasia123" },
  });
  const { status } = await panggil(`/api/vendor/products/${productId}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${lain.body.token}` },
    body: { stok: 999 },
  });
  assert.equal(status, 404);
});

test("hapus produk hanya menonaktifkan", async () => {
  const buat = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ nama: "Mie Goreng" }),
  });
  const hapus = await panggil(`/api/vendor/products/${buat.body.id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(hapus.status, 200);
  assert.equal(hapus.body.dinonaktifkan, true);

  const katalog = await panggil("/api/products");
  assert.ok(!katalog.body.produk.some((p) => p.id === buat.body.id));
});

test("rute yang tidak ada menjawab 404 JSON", async () => {
  const { status, body } = await panggil("/api/entah");
  assert.equal(status, 404);
  assert.ok(body.error);
});

// ---------------------------------------------------------- aturan foto baru

test("produk tanpa foto ditolak", async () => {
  const { foto_id, ...tanpaFoto } = produkBaru();
  assert.ok(foto_id);
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: tanpaFoto,
  });
  assert.equal(status, 400);
  assert.match(body.error, /foto_id wajib/);
});

test("nama di luar kandidat foto ditolak", async () => {
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ nama: "Rendang Spesial Bu Imas" }),
  });
  assert.equal(status, 400);
  assert.match(body.error, /kandidat/);
});

test("foto yang sudah basi ditolak", async () => {
  const basi = sisipFoto({ diterima_pada: new Date(Date.now() - 30 * 60_000).toISOString() });
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ foto_id: basi }),
  });
  assert.equal(status, 400);
  assert.match(body.error, /menit/);
});

test("satu foto tidak bisa dipakai dua produk", async () => {
  const sekali = sisipFoto();
  const pertama = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ foto_id: sekali }),
  });
  assert.equal(pertama.status, 201);

  const kedua = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ foto_id: sekali }),
  });
  assert.equal(kedua.status, 400);
  assert.match(kedua.body.error, /sudah dipakai/);
});

test("foto bertanda kerusakan tidak bisa dijual", async () => {
  const rusak = sisipFoto({
    analisa: {
      kandidat_nama: [{ nama: "Apel", kategori: "Buah & Sayur", keyakinan: 0.9 }],
      kerusakan: { diperiksa: true, rusak: true, peluang_rusak: 0.98 },
    },
  });
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ foto_id: rusak, nama: "Apel", kategori: "Buah & Sayur" }),
  });
  assert.equal(status, 400);
  assert.match(body.error, /kerusakan/);
});

test("foto yang bukan makanan ditolak", async () => {
  const bukan = sisipFoto({ analisa: { makanan: false, keyakinan_makanan: 0.2 } });
  const { status } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ foto_id: bukan }),
  });
  assert.equal(status, 400);
});

test("deskripsi ditulis sistem, bukan vendor", async () => {
  const { status, body } = await panggil("/api/vendor/products", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: produkBaru({ deskripsi: "DIKETIK VENDOR, SEHARUSNYA DIABAIKAN" }),
  });
  assert.equal(status, 201);
  assert.ok(!body.deskripsi.includes("DIKETIK VENDOR"), "deskripsi vendor tidak boleh dipakai");
  assert.match(body.deskripsi, /disusun otomatis/);
  assert.ok(body.foto_url.startsWith("/foto/"), "foto_url harus menunjuk foto yang diunggah");
});

// --------------------------------------------------------------- rantai hash

test("rantai voucher sah dan bisa diperiksa siapa saja", async () => {
  const { status, body } = await panggil("/api/rantai/verifikasi");
  assert.equal(status, 200);
  assert.equal(body.sah, true, "rantai harus utuh");
  assert.ok(body.diperiksa > 0, "harus ada mata rantai yang diperiksa");
});

test("mengubah satu baris rantai langsung ketahuan", async () => {
  const baris = db.prepare("SELECT urut, muatan FROM rantai ORDER BY urut LIMIT 1").get();
  db.prepare("UPDATE rantai SET muatan = ? WHERE urut = ?").run('{"dipalsukan":true}', baris.urut);

  const { body } = await panggil("/api/rantai/verifikasi");
  assert.equal(body.sah, false, "perubahan diam-diam harus terdeteksi");
  assert.equal(body.rusak_di, baris.urut);

  db.prepare("UPDATE rantai SET muatan = ? WHERE urut = ?").run(baris.muatan, baris.urut);
  const pulih = await panggil("/api/rantai/verifikasi");
  assert.equal(pulih.body.sah, true, "setelah dikembalikan harus sah lagi");
});
