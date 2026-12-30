import express from "express";
import cors from "cors";
import { randomUUID, randomBytes } from "node:crypto";

import { bukaDb } from "./db.js";
import { hashSandi, cekSandi, buatToken, wajibVendor, tandaTangani, tandaTanganSah } from "./auth.js";
import { nilaiKelayakan, MODE_SIMPAN, KATEGORI } from "./kelayakan.js";
import { sarankanHarga, modelSiap } from "./harga.js";

const PAKET_KUPON = [
  { id: 1, kupon: 1, harga: 8000, judul: "1 Kupon" },
  { id: 2, kupon: 2, harga: 15000, judul: "2 Kupon" },
  { id: 5, kupon: 5, harga: 35000, judul: "5 Kupon" },
];
const MASA_KUPON_HARI = 30;

const sekarang = () => new Date().toISOString();

function kodeAcak(awalan) {
  return `${awalan}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** Validasi ringkas: mengembalikan daftar pesan kesalahan. */
function periksaProduk(b) {
  const e = [];
  if (!b.nama?.trim()) e.push("nama wajib diisi");
  if (!KATEGORI.includes(b.kategori)) e.push(`kategori harus salah satu dari ${KATEGORI.join(", ")}`);
  if (!MODE_SIMPAN.includes(b.mode_simpan)) e.push(`mode_simpan harus salah satu dari ${MODE_SIMPAN.join(", ")}`);
  if (!b.dimasak_pada || Number.isNaN(Date.parse(b.dimasak_pada))) e.push("dimasak_pada harus tanggal ISO");
  const hn = Number(b.harga_normal);
  const hh = Number(b.harga_hemat);
  if (!Number.isFinite(hn) || hn <= 0) e.push("harga_normal harus lebih dari 0");
  if (!Number.isFinite(hh) || hh <= 0) e.push("harga_hemat harus lebih dari 0");
  if (Number.isFinite(hn) && Number.isFinite(hh) && hh >= hn) e.push("harga_hemat harus lebih kecil dari harga_normal");
  const stok = Number(b.stok);
  if (!Number.isInteger(stok) || stok < 0) e.push("stok harus bilangan bulat tidak negatif");
  if (b.suhu_c != null && !Number.isFinite(Number(b.suhu_c))) e.push("suhu_c harus angka");
  return e;
}

/** Menempelkan hasil penilaian kelayakan ke baris produk. */
function denganKelayakan(p) {
  const nilai = nilaiKelayakan({
    kategori: p.kategori,
    modeSimpan: p.mode_simpan,
    dimasakPada: p.dimasak_pada,
    suhuC: p.suhu_c,
    berkuah: !!p.berkuah,
  });
  return {
    ...p,
    berkuah: !!p.berkuah,
    aktif: !!p.aktif,
    diskon_persen: Math.round((1 - p.harga_hemat / p.harga_normal) * 100),
    kelayakan: nilai,
  };
}

export function buatApp(db = bukaDb()) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(
    cors({
      origin: (process.env.CORS_ORIGIN || "http://localhost:3000").split(",").map((s) => s.trim()),
    }),
  );

  const q = (sql) => db.prepare(sql);

  // ---------------------------------------------------------------- umum

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      waktu: sekarang(),
      produk: q("SELECT COUNT(*) n FROM products").get().n,
      model_harga: modelSiap(),
    });
  });

  app.get("/api/meta", (_req, res) => {
    res.json({ kategori: KATEGORI, mode_simpan: MODE_SIMPAN, paket_kupon: PAKET_KUPON });
  });

  // ---------------------------------------------------------------- auth

  app.post("/api/auth/register", (req, res) => {
    const { nama, email, sandi } = req.body ?? {};
    if (!nama?.trim() || !email?.trim() || !sandi) {
      return res.status(400).json({ error: "nama, email dan sandi wajib diisi" });
    }
    if (String(sandi).length < 8) {
      return res.status(400).json({ error: "sandi minimal 8 karakter" });
    }
    if (q("SELECT 1 FROM vendors WHERE email = ?").get(email.trim().toLowerCase())) {
      return res.status(409).json({ error: "Email sudah terdaftar" });
    }
    const vendor = {
      id: randomUUID(),
      nama: nama.trim(),
      email: email.trim().toLowerCase(),
      sandi_hash: hashSandi(sandi),
      kategori: req.body.kategori || "Restoran",
      dibuat_pada: sekarang(),
    };
    q(
      `INSERT INTO vendors (id, nama, email, sandi_hash, kategori, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(vendor.id, vendor.nama, vendor.email, vendor.sandi_hash, vendor.kategori, vendor.dibuat_pada);

    res.status(201).json({ token: buatToken(vendor), vendor: { id: vendor.id, nama: vendor.nama, email: vendor.email } });
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, sandi } = req.body ?? {};
    if (!email || !sandi) return res.status(400).json({ error: "email dan sandi wajib diisi" });

    const vendor = q("SELECT * FROM vendors WHERE email = ?").get(String(email).trim().toLowerCase());
    // Pesan sengaja sama untuk email tidak ada dan sandi salah, supaya tidak
    // bisa dipakai menebak email mana yang terdaftar.
    if (!vendor || !cekSandi(sandi, vendor.sandi_hash)) {
      return res.status(401).json({ error: "Email atau sandi salah" });
    }
    res.json({ token: buatToken(vendor), vendor: { id: vendor.id, nama: vendor.nama, email: vendor.email } });
  });

  // ------------------------------------------------------------- katalog

  app.get("/api/products", (req, res) => {
    const { kategori, cari, vendor_id } = req.query;
    let sql = `SELECT p.*, v.nama vendor_nama,
                      (SELECT ROUND(AVG(bintang), 1) FROM reviews r WHERE r.vendor_id = v.id) vendor_rating
               FROM products p JOIN vendors v ON v.id = p.vendor_id
               WHERE p.aktif = 1 AND p.stok > 0`;
    const arg = [];
    if (kategori && kategori !== "Semua") {
      sql += " AND p.kategori = ?";
      arg.push(kategori);
    }
    if (vendor_id) {
      sql += " AND p.vendor_id = ?";
      arg.push(vendor_id);
    }
    if (cari) {
      sql += " AND (p.nama LIKE ? OR v.nama LIKE ?)";
      arg.push(`%${cari}%`, `%${cari}%`);
    }
    sql += " ORDER BY p.dimasak_pada DESC LIMIT 200";

    // Produk yang sudah tidak layak tidak pernah ditawarkan ke pembeli.
    const daftar = q(sql).all(...arg).map(denganKelayakan).filter((p) => p.kelayakan.status !== "tolak");
    res.json({ produk: daftar, jumlah: daftar.length });
  });

  app.get("/api/products/:id", (req, res) => {
    const p = q(
      `SELECT p.*, v.nama vendor_nama, v.alamat vendor_alamat, v.jam_buka vendor_jam_buka,
              v.kategori vendor_kategori,
              (SELECT ROUND(AVG(bintang), 1) FROM reviews r WHERE r.vendor_id = v.id) vendor_rating
       FROM products p JOIN vendors v ON v.id = p.vendor_id WHERE p.id = ?`,
    ).get(req.params.id);
    if (!p) return res.status(404).json({ error: "Produk tidak ditemukan" });
    res.json(denganKelayakan(p));
  });

  app.get("/api/vendors/:id", (req, res) => {
    const v = q("SELECT id, nama, kategori, deskripsi, alamat, jam_buka, telepon FROM vendors WHERE id = ?").get(
      req.params.id,
    );
    if (!v) return res.status(404).json({ error: "Toko tidak ditemukan" });

    const produk = q("SELECT * FROM products WHERE vendor_id = ? AND aktif = 1").all(v.id).map(denganKelayakan);
    const ulasan = q("SELECT ROUND(AVG(bintang), 1) rata, COUNT(*) jumlah FROM reviews WHERE vendor_id = ?").get(v.id);
    const terjual = q(
      "SELECT COUNT(*) n FROM orders WHERE vendor_id = ? AND date(dibuat_pada) = date('now')",
    ).get(v.id).n;

    res.json({ ...v, rating: ulasan.rata, jumlah_ulasan: ulasan.jumlah, terjual_hari_ini: terjual, produk });
  });

  app.get("/api/reviews", (req, res) => {
    const { vendor_id, product_id } = req.query;
    if (!vendor_id && !product_id) return res.status(400).json({ error: "vendor_id atau product_id wajib diisi" });
    const kolom = vendor_id ? "vendor_id" : "product_id";
    const ulasan = q(
      `SELECT id, nama, bintang, rasa, kebersihan, kesegaran, isi, dibuat_pada
       FROM reviews WHERE ${kolom} = ? ORDER BY dibuat_pada DESC LIMIT 100`,
    ).all(vendor_id || product_id);

    const sebaran = q(`SELECT bintang, COUNT(*) n FROM reviews WHERE ${kolom} = ? GROUP BY bintang`).all(
      vendor_id || product_id,
    );
    res.json({
      ulasan,
      sebaran: Object.fromEntries([5, 4, 3, 2, 1].map((b) => [b, sebaran.find((s) => s.bintang === b)?.n ?? 0])),
    });
  });

  app.post("/api/reviews", (req, res) => {
    const { order_kode, nama, bintang } = req.body ?? {};
    const pesanan = q("SELECT * FROM orders WHERE kode = ?").get(String(order_kode ?? ""));
    // Hanya pembeli yang voucher-nya sudah ditukar yang boleh menilai.
    if (!pesanan) return res.status(404).json({ error: "Kode voucher tidak ditemukan" });
    if (pesanan.status !== "ditukar") return res.status(400).json({ error: "Voucher belum ditukar di toko" });
    if (q("SELECT 1 FROM reviews WHERE order_kode = ?").get(pesanan.kode)) {
      return res.status(409).json({ error: "Voucher ini sudah pernah diulas" });
    }
    const b = Number(bintang);
    if (!Number.isInteger(b) || b < 1 || b > 5) return res.status(400).json({ error: "bintang harus 1 sampai 5" });

    const batas = (v) => (v == null ? null : Math.min(5, Math.max(1, Number(v))));
    const id = randomUUID();
    q(
      `INSERT INTO reviews (id, product_id, vendor_id, order_kode, nama, bintang, rasa, kebersihan, kesegaran, isi, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      pesanan.product_id,
      pesanan.vendor_id,
      pesanan.kode,
      String(nama || "Pembeli").slice(0, 60),
      b,
      batas(req.body.rasa),
      batas(req.body.kebersihan),
      batas(req.body.kesegaran),
      String(req.body.isi || "").slice(0, 1000),
      sekarang(),
    );
    res.status(201).json({ id });
  });

  // --------------------------------------------------------------- kupon

  app.post("/api/coupons/purchase", (req, res) => {
    const { email, paket_id } = req.body ?? {};
    const paket = PAKET_KUPON.find((p) => p.id === Number(paket_id));
    if (!paket) return res.status(400).json({ error: "paket_id tidak dikenal" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? ""))) {
      return res.status(400).json({ error: "Format email tidak sah" });
    }

    // Pembayaran belum tersambung ke penyedia mana pun. Endpoint ini
    // menerbitkan kupon begitu dipanggil, jadi hanya untuk demo dan uji.
    // Sebelum dipakai sungguhan, terbitkan kupon dari webhook penyedia
    // pembayaran setelah status "settlement", bukan dari sini.
    const kode = kodeAcak("MAKMUR");
    const dibuat = sekarang();
    const kedaluwarsa = new Date(Date.now() + MASA_KUPON_HARI * 86_400_000).toISOString();
    const tt = tandaTangani(`${kode}|${email}|${paket.kupon}|${dibuat}`);

    q(
      `INSERT INTO coupons (kode, email, jumlah, harga, tanda_tangan, kedaluwarsa, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(kode, String(email).toLowerCase(), paket.kupon, paket.harga, tt, kedaluwarsa, dibuat);

    res.status(201).json({ kode, jumlah: paket.kupon, harga: paket.harga, kedaluwarsa, simulasi_pembayaran: true });
  });

  app.get("/api/coupons/:kode", (req, res) => {
    const k = q("SELECT kode, email, jumlah, terpakai, kedaluwarsa, dibuat_pada, tanda_tangan FROM coupons WHERE kode = ?").get(
      req.params.kode.toUpperCase(),
    );
    if (!k) return res.status(404).json({ error: "Kupon tidak ditemukan" });
    const sah = tandaTanganSah(`${k.kode}|${k.email}|${k.jumlah}|${k.dibuat_pada}`, k.tanda_tangan);
    const { tanda_tangan, email, ...aman } = k;
    res.json({ ...aman, sisa: k.jumlah - k.terpakai, sah, kedaluwarsa_lewat: k.kedaluwarsa < sekarang() });
  });

  // ------------------------------------------------------------- pesanan

  app.post("/api/orders", (req, res) => {
    const { product_id, coupon_kode, email } = req.body ?? {};
    const produk = q("SELECT * FROM products WHERE id = ? AND aktif = 1").get(String(product_id ?? ""));
    if (!produk) return res.status(404).json({ error: "Produk tidak ditemukan" });

    const kupon = q("SELECT * FROM coupons WHERE kode = ?").get(String(coupon_kode ?? "").toUpperCase());
    if (!kupon) return res.status(404).json({ error: "ID kupon tidak sah" });
    if (!tandaTanganSah(`${kupon.kode}|${kupon.email}|${kupon.jumlah}|${kupon.dibuat_pada}`, kupon.tanda_tangan)) {
      return res.status(400).json({ error: "Kupon tidak sah" });
    }
    if (kupon.email !== String(email ?? "").toLowerCase()) {
      return res.status(403).json({ error: "Kupon ini terdaftar atas email lain" });
    }
    if (kupon.kedaluwarsa < sekarang()) return res.status(400).json({ error: "Kupon sudah kedaluwarsa" });
    if (kupon.jumlah - kupon.terpakai < produk.kupon) {
      return res.status(400).json({ error: `Kupon tidak cukup, produk ini butuh ${produk.kupon} kupon` });
    }
    if (produk.stok < 1) return res.status(409).json({ error: "Stok habis" });

    const nilai = nilaiKelayakan({
      kategori: produk.kategori,
      modeSimpan: produk.mode_simpan,
      dimasakPada: produk.dimasak_pada,
      suhuC: produk.suhu_c,
      berkuah: !!produk.berkuah,
    });
    if (nilai.status === "tolak") {
      return res.status(409).json({ error: "Produk sudah tidak layak dikonsumsi", kelayakan: nilai });
    }

    const kode = kodeAcak("MKM");
    // Stok, kupon dan voucher harus berubah bersama: kalau salah satu gagal,
    // jangan sampai kupon terpotong tanpa voucher terbit.
    const simpan = db.prepare("BEGIN IMMEDIATE");
    simpan.run();
    try {
      const ubah = q("UPDATE products SET stok = stok - 1 WHERE id = ? AND stok > 0").run(produk.id);
      if (ubah.changes !== 1) throw new Error("stok habis");
      q("UPDATE coupons SET terpakai = terpakai + ? WHERE kode = ?").run(produk.kupon, kupon.kode);
      q(
        `INSERT INTO orders (kode, product_id, vendor_id, coupon_kode, email, kupon_dipakai, dibuat_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(kode, produk.id, produk.vendor_id, kupon.kode, kupon.email, produk.kupon, sekarang());
      q(
        `INSERT INTO sales_daily (product_id, tanggal, terjual, harga_hemat) VALUES (?, date('now'), 1, ?)
         ON CONFLICT(product_id, tanggal) DO UPDATE SET terjual = terjual + 1`,
      ).run(produk.id, produk.harga_hemat);
      db.prepare("COMMIT").run();
    } catch (err) {
      db.prepare("ROLLBACK").run();
      return res.status(409).json({ error: err.message === "stok habis" ? "Stok habis" : "Gagal membuat pesanan" });
    }

    res.status(201).json({
      kode,
      produk: produk.nama,
      kupon_dipakai: produk.kupon,
      batas_pengambilan: nilai.batasKonsumsi,
      kelayakan: nilai,
    });
  });

  app.get("/api/orders/:kode", (req, res) => {
    const o = q(
      `SELECT o.kode, o.status, o.dibuat_pada, o.ditukar_pada, o.kupon_dipakai,
              p.nama produk, p.harga_hemat, v.nama vendor_nama, v.alamat vendor_alamat
       FROM orders o JOIN products p ON p.id = o.product_id JOIN vendors v ON v.id = o.vendor_id
       WHERE o.kode = ?`,
    ).get(req.params.kode.toUpperCase());
    if (!o) return res.status(404).json({ error: "Voucher tidak ditemukan" });
    o.sudah_diulas = Boolean(q("SELECT 1 FROM reviews WHERE order_kode = ?").get(o.kode));
    res.json(o);
  });

  // -------------------------------------------------------- konsol vendor

  app.get("/api/vendor/profile", wajibVendor, (req, res) => {
    const v = q("SELECT id, nama, email, kategori, deskripsi, alamat, jam_buka, telepon FROM vendors WHERE id = ?").get(
      req.vendorId,
    );
    if (!v) return res.status(404).json({ error: "Vendor tidak ditemukan" });
    res.json(v);
  });

  app.patch("/api/vendor/profile", wajibVendor, (req, res) => {
    const boleh = ["nama", "kategori", "deskripsi", "alamat", "jam_buka", "telepon"];
    const isi = boleh.filter((k) => typeof req.body?.[k] === "string");
    if (isi.length === 0) return res.status(400).json({ error: `Tidak ada kolom yang bisa diubah (${boleh.join(", ")})` });
    q(`UPDATE vendors SET ${isi.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(
      ...isi.map((k) => String(req.body[k]).slice(0, 500)),
      req.vendorId,
    );
    res.json({ ok: true });
  });

  app.get("/api/vendor/products", wajibVendor, (req, res) => {
    const daftar = q("SELECT * FROM products WHERE vendor_id = ? ORDER BY dibuat_pada DESC").all(req.vendorId);
    res.json({ produk: daftar.map(denganKelayakan) });
  });

  app.post("/api/vendor/products", wajibVendor, (req, res) => {
    const salah = periksaProduk(req.body ?? {});
    if (salah.length) return res.status(400).json({ error: salah.join("; "), rincian: salah });

    const b = req.body;
    const id = randomUUID();
    q(
      `INSERT INTO products (id, vendor_id, nama, kategori, deskripsi, harga_normal, harga_hemat, kupon,
                             stok, berat_gram, foto_url, dimasak_pada, mode_simpan, suhu_c, berkuah, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      req.vendorId,
      b.nama.trim(),
      b.kategori,
      String(b.deskripsi || "").slice(0, 2000),
      Math.round(Number(b.harga_normal)),
      Math.round(Number(b.harga_hemat)),
      Math.max(1, Number(b.kupon) || 1),
      Number(b.stok),
      Number(b.berat_gram) || 0,
      String(b.foto_url || ""),
      new Date(b.dimasak_pada).toISOString(),
      b.mode_simpan,
      b.suhu_c == null ? null : Number(b.suhu_c),
      b.berkuah ? 1 : 0,
      sekarang(),
    );
    res.status(201).json(denganKelayakan(q("SELECT * FROM products WHERE id = ?").get(id)));
  });

  app.patch("/api/vendor/products/:id", wajibVendor, (req, res) => {
    const lama = q("SELECT * FROM products WHERE id = ? AND vendor_id = ?").get(req.params.id, req.vendorId);
    if (!lama) return res.status(404).json({ error: "Produk tidak ditemukan" });

    const gabung = { ...lama, ...req.body };
    const salah = periksaProduk(gabung);
    if (salah.length) return res.status(400).json({ error: salah.join("; "), rincian: salah });

    q(
      `UPDATE products SET nama = ?, kategori = ?, deskripsi = ?, harga_normal = ?, harga_hemat = ?,
              kupon = ?, stok = ?, berat_gram = ?, foto_url = ?, dimasak_pada = ?, mode_simpan = ?,
              suhu_c = ?, berkuah = ?, aktif = ? WHERE id = ?`,
    ).run(
      String(gabung.nama).trim(),
      gabung.kategori,
      String(gabung.deskripsi || ""),
      Math.round(Number(gabung.harga_normal)),
      Math.round(Number(gabung.harga_hemat)),
      Math.max(1, Number(gabung.kupon) || 1),
      Number(gabung.stok),
      Number(gabung.berat_gram) || 0,
      String(gabung.foto_url || ""),
      new Date(gabung.dimasak_pada).toISOString(),
      gabung.mode_simpan,
      gabung.suhu_c == null ? null : Number(gabung.suhu_c),
      gabung.berkuah ? 1 : 0,
      gabung.aktif ? 1 : 0,
      lama.id,
    );
    res.json(denganKelayakan(q("SELECT * FROM products WHERE id = ?").get(lama.id)));
  });

  app.delete("/api/vendor/products/:id", wajibVendor, (req, res) => {
    // Dinonaktifkan, bukan dihapus: voucher yang sudah dibeli harus tetap
    // bisa ditukar dan riwayat penjualan tetap utuh.
    const ubah = q("UPDATE products SET aktif = 0 WHERE id = ? AND vendor_id = ?").run(req.params.id, req.vendorId);
    if (ubah.changes !== 1) return res.status(404).json({ error: "Produk tidak ditemukan" });
    res.json({ ok: true, dinonaktifkan: true });
  });

  app.get("/api/vendor/stats", wajibVendor, (req, res) => {
    const id = req.vendorId;
    const ringkas = q(
      `SELECT
         (SELECT COUNT(*) FROM products WHERE vendor_id = $id AND aktif = 1) produk_aktif,
         (SELECT COALESCE(SUM(stok), 0) FROM products WHERE vendor_id = $id AND aktif = 1) sisa_stok,
         (SELECT COUNT(*) FROM orders WHERE vendor_id = $id) produk_terjual,
         (SELECT COUNT(DISTINCT email) FROM orders WHERE vendor_id = $id) total_pembeli`,
    ).get({ id });

    const pemasukan = q(
      `SELECT COALESCE(SUM(p.harga_hemat), 0) total FROM orders o JOIN products p ON p.id = o.product_id
       WHERE o.vendor_id = ?`,
    ).get(id).total;

    const diselamatkan = q(
      `SELECT COALESCE(SUM(p.berat_gram), 0) gram FROM orders o JOIN products p ON p.id = o.product_id
       WHERE o.vendor_id = ?`,
    ).get(id).gram;

    const tren = q(
      `SELECT date(dibuat_pada) tanggal, COUNT(*) terjual FROM orders
       WHERE vendor_id = ? AND dibuat_pada >= date('now', '-6 days')
       GROUP BY date(dibuat_pada) ORDER BY tanggal`,
    ).all(id);

    const perhatian = q("SELECT * FROM products WHERE vendor_id = ? AND aktif = 1").all(id)
      .map(denganKelayakan)
      .filter((p) => p.kelayakan.status !== "layak")
      .map((p) => ({ id: p.id, nama: p.nama, status: p.kelayakan.status, sisa_menit: p.kelayakan.sisaMenit }));

    const ulasan = q("SELECT ROUND(AVG(bintang), 1) rata, COUNT(*) jumlah FROM reviews WHERE vendor_id = ?").get(id);

    res.json({
      ...ringkas,
      total_pemasukan: pemasukan,
      makanan_diselamatkan_kg: Math.round(diselamatkan / 100) / 10,
      rating: ulasan.rata,
      jumlah_ulasan: ulasan.jumlah,
      tren_7_hari: tren,
      perlu_perhatian: perhatian,
    });
  });

  app.get("/api/vendor/orders", wajibVendor, (req, res) => {
    const daftar = q(
      `SELECT o.kode, o.status, o.dibuat_pada, o.ditukar_pada, o.email, p.nama produk, p.harga_hemat
       FROM orders o JOIN products p ON p.id = o.product_id
       WHERE o.vendor_id = ? ORDER BY o.dibuat_pada DESC LIMIT 100`,
    ).all(req.vendorId);
    res.json({ transaksi: daftar });
  });

  app.post("/api/vendor/orders/:kode/redeem", wajibVendor, (req, res) => {
    const o = q("SELECT * FROM orders WHERE kode = ? AND vendor_id = ?").get(
      req.params.kode.toUpperCase(),
      req.vendorId,
    );
    if (!o) return res.status(404).json({ error: "Voucher tidak ditemukan di toko ini" });
    if (o.status === "ditukar") {
      return res.status(409).json({ error: "Voucher sudah pernah ditukar", ditukar_pada: o.ditukar_pada });
    }
    q("UPDATE orders SET status = 'ditukar', ditukar_pada = ? WHERE kode = ?").run(sekarang(), o.kode);
    const p = q("SELECT nama, harga_hemat FROM products WHERE id = ?").get(o.product_id);
    res.json({ ok: true, kode: o.kode, produk: p.nama, nilai: p.harga_hemat });
  });

  app.get("/api/vendor/products/:id/pricing", wajibVendor, (req, res) => {
    const p = q("SELECT * FROM products WHERE id = ? AND vendor_id = ?").get(req.params.id, req.vendorId);
    if (!p) return res.status(404).json({ error: "Produk tidak ditemukan" });
    try {
      res.json(sarankanHarga(denganKelayakan(p)));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------- penutup

  app.use((_req, res) => res.status(404).json({ error: "Rute tidak ditemukan" }));

  app.use((err, _req, res, _next) => {
    console.error(err);
    const sintaks = err instanceof SyntaxError && "body" in err;
    res.status(sintaks ? 400 : 500).json({ error: sintaks ? "JSON tidak sah" : "Kesalahan internal" });
  });

  return app;
}

export { PAKET_KUPON };
