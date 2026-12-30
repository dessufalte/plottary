// Sandi vendor: scrypt dari node:crypto. Dipilih menggantikan bcrypt karena
// bcrypt perlu kompilasi native, dan di mesin ini skrip install paket native
// diblokir sehingga backend lama tidak bisa dipasang sama sekali.

import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";
import jwt from "jsonwebtoken";

const BIAYA = { N: 16384, r: 8, p: 1 };
const PANJANG = 64;

export function hashSandi(sandi) {
  const garam = randomBytes(16);
  const kunci = scryptSync(sandi, garam, PANJANG, BIAYA);
  return `scrypt$${BIAYA.N}$${BIAYA.r}$${BIAYA.p}$${garam.toString("base64")}$${kunci.toString("base64")}`;
}

export function cekSandi(sandi, tersimpan) {
  const bagian = String(tersimpan).split("$");
  if (bagian.length !== 6 || bagian[0] !== "scrypt") return false;
  const [, N, r, p, garam, kunci] = bagian;
  const harap = Buffer.from(kunci, "base64");
  const dapat = scryptSync(sandi, Buffer.from(garam, "base64"), harap.length, {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return harap.length === dapat.length && timingSafeEqual(harap, dapat);
}

function rahasia(nama) {
  const v = process.env[nama];
  if (!v) throw new Error(`${nama} belum diisi. Salin api/.env.example ke api/.env.`);
  return v;
}

export function buatToken(vendor) {
  return jwt.sign({ sub: vendor.id, email: vendor.email, nama: vendor.nama }, rahasia("JWT_SECRET"), {
    expiresIn: "7d",
  });
}

/** Middleware Express: menolak permintaan tanpa token vendor yang sah. */
export function wajibVendor(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Header Authorization tidak ada atau salah bentuk" });
  }
  try {
    const isi = jwt.verify(header.slice(7), rahasia("JWT_SECRET"));
    req.vendorId = isi.sub;
    next();
  } catch {
    res.status(401).json({ error: "Token tidak sah atau sudah kedaluwarsa" });
  }
}

/** Tanda tangan kupon, supaya kode kupon tidak bisa dikarang pembeli. */
export function tandaTangani(muatan) {
  return createHmac("sha256", rahasia("COUPON_SECRET")).update(muatan).digest("hex");
}

export function tandaTanganSah(muatan, tandaTangan) {
  const harap = Buffer.from(tandaTangani(muatan), "hex");
  const dapat = Buffer.from(String(tandaTangan), "hex");
  return harap.length === dapat.length && timingSafeEqual(harap, dapat);
}
