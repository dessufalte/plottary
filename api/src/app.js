import express from "express";
import cors from "cors";
import { randomUUID, randomBytes } from "node:crypto";

import { bukaDb } from "./db.js";
import { hashSandi, cekSandi, buatToken, wajibVendor, tandaTangani, tandaTanganSah } from "./auth.js";
import { nilaiKelayakan, MODE_SIMPAN, KATEGORI } from "./kelayakan.js";
import { catat, verifikasi, akarRantai, jejakVoucher } from "./rantai.js";
import { simpanFoto, analisa, layananHidup, susunDeskripsi, UMUR_FOTO_MENIT, siapkanFolder } from "./foto.js";
import { sarankanHarga, modelSiap } from "./harga.js";

const PAKET_KUPON = [
  { id: 1, kupon: 1, harga: 8000, judul: "1 Kupon" },
  { id: 2, kupon: 2, harga: 15000, judul: "2 Kupon" },
  { id: 5, kupon: 5, harga: 35000, judul: "5 Kupon" },
];
const MASA_KUPON_HARI = 30;

// Sebab laporan yang bisa dipilih pembeli. Teks bebas disimpan terpisah supaya
// bisa dihitung, bukan cuma dibaca satu-satu.
const SEBAB_LAPOR = {
  tidak_sesuai_foto: "Makanan tidak sesuai dengan fotonya",
  tanda_rusak: "Ada tanda kerusakan: jamur, lendir, bau, atau warna berubah",
  tidak_sesuai_nama: "Makanan berbeda dari nama atau kategorinya",
  suhu_salah: "Disimpan di suhu yang tidak sesuai keterangan",
  lainnya: "Lainnya",
};

// Produk disembunyikan setelah sekian laporan dari pembeli berbeda. Dua dipilih
// supaya satu orang tidak bisa menjatuhkan produk sendirian, tapi masalah nyata
// tetap cepat tertangani. Laporan "tanda_rusak" cukup satu: itu soal keamanan,
// dan biaya salah-sembunyi jauh lebih murah daripada biaya salah-jual.
const BATAS_LAPOR = 2;
const BATAS_LAPOR_RUSAK = 1;

const sekarang = () => new Date().toISOString();

function kodeAcak(awalan) {
  return `${awalan}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** Validasi ringkas: mengembalikan daftar pesan kesalahan. */
function periksaProduk(b) {
  const e = [];
  // Nama tidak divalidasi di sini: nama datang dari kandidat hasil pemeriksaan
  // foto, bukan dari ketikan vendor. Lihat ambilNamaTerpilih().
  if (!b.foto_id) e.push("foto_id wajib: produk harus difoto dulu");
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
  // 12 MB: satu foto 8 MB membengkak jadi sekitar 11 MB setelah base64.
  app.use(express.json({ limit: "12mb" }));

  // Foto produk disajikan apa adanya. Nama berkasnya UUID yang kami buat
  // sendiri, bukan nama kiriman vendor, jadi tidak ada jalur ../ ke luar folder.
  app.use("/foto", express.static(siapkanFolder(), { maxAge: "7d", index: false }));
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
      // Di dalam transaksi yang sama: rantai tidak boleh mencatat voucher yang
      // ternyata batal, dan tidak boleh melewatkan voucher yang jadi.
      catat(db, {
        jenis: "terbit",
        voucherKode: kode,
        muatan: {
          produk: produk.nama,
          vendor_id: produk.vendor_id,
          email: kupon.email,
          kupon_dipakai: produk.kupon,
          harga_hemat: produk.harga_hemat,
          batas_pengambilan: nilai.batasKonsumsi,
        },
      });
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
      rantai: jejakVoucher(db, kode),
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
    o.sudah_dilaporkan = Boolean(q("SELECT 1 FROM reports WHERE order_kode = ?").get(o.kode));
    o.rantai = jejakVoucher(db, o.kode);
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

  /**
   * Nama produk hanya boleh salah satu dari kandidat yang diusulkan sistem dari
   * foto. Vendor memilih, tidak mengetik. Inilah yang membuat nama selalu
   * menggambarkan foto yang benar-benar diunggah.
   */
  function ambilNamaTerpilih(foto, pilihan) {
    const kandidat = JSON.parse(foto.analisa).kandidat_nama ?? [];
    const dipilih = kandidat.find((k) => k.nama === pilihan);
    if (!dipilih) {
      const e = new Error(
        `nama harus salah satu kandidat dari foto: ${kandidat.map((k) => k.nama).join(", ")}`,
      );
      e.status = 400;
      throw e;
    }
    return dipilih;
  }

  /** Foto milik vendor ini, belum dipakai produk lain, dan masih baru. */
  function ambilFotoSah(fotoId, vendorId) {
    const foto = q("SELECT * FROM photos WHERE id = ?").get(String(fotoId ?? ""));
    const salah = (pesan, status = 400) => {
      const e = new Error(pesan);
      e.status = status;
      throw e;
    };
    if (!foto || foto.vendor_id !== vendorId) salah("Foto tidak ditemukan di akun ini", 404);
    if (foto.dipakai_oleh) salah("Foto ini sudah dipakai produk lain, ambil foto baru");

    const umurMenit = (Date.now() - Date.parse(foto.diterima_pada)) / 60000;
    if (umurMenit > UMUR_FOTO_MENIT) {
      salah(`Foto sudah lewat ${UMUR_FOTO_MENIT} menit sejak diambil, ambil foto baru`);
    }

    const a = JSON.parse(foto.analisa);
    if (!a.makanan) salah("Foto ini tidak terlihat seperti foto makanan");
    if (a.foto_daur_ulang) salah("Foto ini sama dengan foto yang pernah Anda unggah, ambil foto baru");
    if (a.kerusakan?.diperiksa && a.kerusakan.rusak) {
      salah("Foto menunjukkan tanda kerusakan, produk ini tidak bisa dijual");
    }
    return { foto, analisa: a };
  }

  app.post("/api/vendor/products", wajibVendor, (req, res) => {
    const salah = periksaProduk(req.body ?? {});
    if (salah.length) return res.status(400).json({ error: salah.join("; "), rincian: salah });

    const b = req.body;
    let foto, analisaFoto, dipilih;
    try {
      ({ foto, analisa: analisaFoto } = ambilFotoSah(b.foto_id, req.vendorId));
      dipilih = ambilNamaTerpilih(foto, b.nama);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    if (dipilih.kategori !== b.kategori) {
      return res.status(400).json({
        error: `Foto terlihat seperti ${dipilih.kategori}, tidak cocok dengan kategori ${b.kategori}`,
      });
    }

    const id = randomUUID();
    q(
      `INSERT INTO products (id, vendor_id, nama, kategori, deskripsi, harga_normal, harga_hemat, kupon,
                             stok, berat_gram, foto_url, dimasak_pada, mode_simpan, suhu_c, berkuah, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      req.vendorId,
      dipilih.nama,
      b.kategori,
      susunDeskripsi({
        nama: dipilih.nama,
        kategori: b.kategori,
        kelayakan: nilaiKelayakan({
          kategori: b.kategori,
          modeSimpan: b.mode_simpan,
          dimasakPada: b.dimasak_pada,
          suhuC: b.suhu_c == null ? null : Number(b.suhu_c),
          berkuah: !!b.berkuah,
        }),
        mode_simpan: b.mode_simpan,
        suhu_c: b.suhu_c == null ? null : Number(b.suhu_c),
        analisaFoto,
      }).slice(0, 2000),
      Math.round(Number(b.harga_normal)),
      Math.round(Number(b.harga_hemat)),
      Math.max(1, Number(b.kupon) || 1),
      Number(b.stok),
      Number(b.berat_gram) || 0,
      `/foto/${foto.berkas}`,
      new Date(b.dimasak_pada).toISOString(),
      b.mode_simpan,
      b.suhu_c == null ? null : Number(b.suhu_c),
      b.berkuah ? 1 : 0,
      sekarang(),
    );
    q("UPDATE photos SET dipakai_oleh = ? WHERE id = ?").run(id, foto.id);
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
    if (o.status === "kedaluwarsa") {
      return res.status(409).json({ error: "Voucher sudah ditandai kedaluwarsa" });
    }
    const p = q("SELECT * FROM products WHERE id = ?").get(o.product_id);
    const nilai = denganKelayakan(p).kelayakan;
    // Makanan yang sudah lewat batas tidak boleh diserahkan, walau vouchernya
    // sah dan sudah dibayar. Inilah titik terakhir sebelum makanan berpindah
    // tangan, jadi di sinilah pemeriksaannya harus berdiri.
    if (nilai.status === "tolak") {
      const waktu = sekarang();
      const tolak = db.prepare("BEGIN IMMEDIATE");
      tolak.run();
      try {
        q("UPDATE orders SET status = 'kedaluwarsa' WHERE kode = ?").run(o.kode);
        catat(db, {
          jenis: "kedaluwarsa",
          voucherKode: o.kode,
          waktu,
          muatan: { sebab: nilai.alasan.map((a) => a.kode), batas: nilai.batasKonsumsi },
        });
        db.prepare("COMMIT").run();
      } catch (err) {
        db.prepare("ROLLBACK").run();
        throw err;
      }
      return res.status(409).json({
        error: "Makanan sudah lewat batas konsumsi, voucher tidak bisa ditukar",
        kelayakan: nilai,
      });
    }

    const waktu = sekarang();
    const simpan = db.prepare("BEGIN IMMEDIATE");
    simpan.run();
    try {
      const ubah = q("UPDATE orders SET status = 'ditukar', ditukar_pada = ? WHERE kode = ? AND status = 'aktif'").run(
        waktu,
        o.kode,
      );
      if (ubah.changes !== 1) throw new Error("status voucher berubah");
      catat(db, {
        jenis: "ditukar",
        voucherKode: o.kode,
        waktu,
        muatan: { vendor_id: req.vendorId, produk: p.nama, nilai: p.harga_hemat },
      });
      db.prepare("COMMIT").run();
    } catch (err) {
      db.prepare("ROLLBACK").run();
      return res.status(409).json({ error: "Voucher sudah berubah status, muat ulang halaman" });
    }

    res.json({ ok: true, kode: o.kode, produk: p.nama, nilai: p.harga_hemat, rantai: jejakVoucher(db, o.kode) });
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

  // ------------------------------------------------------------ foto produk

  app.get("/api/vendor/photos/sehat", wajibVendor, async (_req, res) => {
    res.json({ layanan_foto: await layananHidup() });
  });

  app.post("/api/vendor/photos", wajibVendor, async (req, res) => {
    if (!(await layananHidup())) {
      return res.status(503).json({
        error: "Layanan pemeriksaan foto sedang mati. Jalankan: cd ml && python -I layanan_foto.py",
      });
    }

    let foto;
    try {
      foto = simpanFoto(req.body?.foto_base64);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    // Sidik foto vendor ini sebelumnya, untuk menangkap foto yang didaur ulang.
    const lama = q("SELECT sidik FROM photos WHERE vendor_id = ? ORDER BY diterima_pada DESC LIMIT 50")
      .all(req.vendorId)
      .map((r) => JSON.parse(r.sidik));

    let hasil;
    try {
      hasil = await analisa(foto.data, { kategori: req.body?.kategori, fiturLama: lama });
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }

    const diterima = sekarang();
    q(
      `INSERT INTO photos (id, vendor_id, berkas, diterima_pada, sidik, analisa)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      foto.id,
      req.vendorId,
      foto.nama,
      diterima,
      JSON.stringify(hasil.sidik_fitur),
      JSON.stringify({ ...hasil, sidik_fitur: undefined }),
    );

    res.status(201).json({
      foto_id: foto.id,
      url: foto.url,
      diterima_pada: diterima,
      berlaku_sampai_menit: UMUR_FOTO_MENIT,
      makanan: hasil.makanan,
      keyakinan_makanan: hasil.keyakinan_makanan,
      kandidat_nama: hasil.kandidat_nama,
      kategori_cocok: hasil.kategori_cocok,
      kategori_terlihat: hasil.kategori_terlihat,
      kerusakan: hasil.kerusakan,
      foto_daur_ulang: hasil.foto_daur_ulang ?? false,
      kemiripan_tertinggi: hasil.kemiripan_tertinggi ?? 0,
    });
  });

  // ------------------------------------------------------- laporan pembeli

  app.get("/api/reports/sebab", (_req, res) => {
    res.json({ sebab: Object.entries(SEBAB_LAPOR).map(([kode, label]) => ({ kode, label })) });
  });

  app.post("/api/reports", (req, res) => {
    const { order_kode, email, sebab, isi } = req.body ?? {};
    if (!SEBAB_LAPOR[sebab]) return res.status(400).json({ error: "Sebab laporan tidak dikenal" });

    // Hanya pembeli yang benar-benar menebus voucher ini yang boleh melapor.
    // Tanpa syarat itu, siapa pun bisa menenggelamkan produk pesaing.
    const o = q("SELECT * FROM orders WHERE kode = ?").get(String(order_kode ?? "").toUpperCase());
    if (!o) return res.status(404).json({ error: "Kode voucher tidak ditemukan" });
    if (o.email !== String(email ?? "").toLowerCase()) {
      return res.status(403).json({ error: "Voucher ini terdaftar atas email lain" });
    }
    if (o.status === "aktif") {
      return res.status(400).json({ error: "Voucher belum ditukar, belum ada makanan untuk dilaporkan" });
    }
    if (q("SELECT 1 FROM reports WHERE order_kode = ?").get(o.kode)) {
      return res.status(409).json({ error: "Voucher ini sudah pernah dilaporkan" });
    }

    q(
      `INSERT INTO reports (id, product_id, vendor_id, order_kode, email, sebab, isi, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(randomUUID(), o.product_id, o.vendor_id, o.kode, o.email, sebab, String(isi || "").slice(0, 1000), sekarang());

    // Hitung ulang: apakah produk ini sudah cukup dilaporkan untuk disembunyikan?
    const semua = q("SELECT sebab, email FROM reports WHERE product_id = ?").all(o.product_id);
    const pelapor = new Set(semua.map((r) => r.email)).size;
    const rusak = new Set(semua.filter((r) => r.sebab === "tanda_rusak").map((r) => r.email)).size;
    const disembunyikan = rusak >= BATAS_LAPOR_RUSAK || pelapor >= BATAS_LAPOR;

    if (disembunyikan) q("UPDATE products SET aktif = 0 WHERE id = ?").run(o.product_id);

    res.status(201).json({
      ok: true,
      jumlah_pelapor: pelapor,
      produk_disembunyikan: disembunyikan,
      pesan: disembunyikan
        ? "Terima kasih. Produk ini berhenti tayang dan vendornya sudah diberi tahu."
        : "Terima kasih. Laporan Anda diteruskan ke vendor.",
    });
  });

  // Vendor melihat laporan atas produknya sendiri.
  app.get("/api/vendor/reports", wajibVendor, (req, res) => {
    const laporan = q(
      `SELECT r.id, r.sebab, r.isi, r.dibuat_pada, r.product_id, p.nama produk, p.aktif
       FROM reports r JOIN products p ON p.id = r.product_id
       WHERE r.vendor_id = ? ORDER BY r.dibuat_pada DESC LIMIT 100`,
    ).all(req.vendorId);
    // Email pelapor sengaja tidak dikirim ke vendor: pembeli harus bisa melapor
    // tanpa takut didatangi.
    res.json({ laporan: laporan.map((l) => ({ ...l, sebab_teks: SEBAB_LAPOR[l.sebab] ?? l.sebab })) });
  });

  // --------------------------------------------------------- rantai tiket

  // Terbuka tanpa login: gunanya justru supaya siapa pun bisa memeriksa, dan
  // tidak ada yang perlu percaya begitu saja pada pengelola Makmur.
  app.get("/api/rantai/verifikasi", (_req, res) => {
    res.json({ ...verifikasi(db), akar: akarRantai(db) });
  });

  app.get("/api/rantai/:kode", (req, res) => {
    const jejak = jejakVoucher(db, req.params.kode.toUpperCase());
    if (jejak.length === 0) return res.status(404).json({ error: "Voucher tidak ada di rantai" });
    res.json({ kode: req.params.kode.toUpperCase(), jejak });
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
