// Satu-satunya tempat frontend memanggil backend.

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

const KUNCI_TOKEN = "makmur_token";
const KUNCI_VENDOR = "makmur_vendor";
const KUNCI_EMAIL = "makmur_email";

export class ApiError extends Error {
  constructor(pesan, status, rincian) {
    super(pesan);
    this.status = status;
    this.rincian = rincian;
  }
}

/** Sesi vendor disimpan di localStorage, jadi hanya boleh disentuh di browser. */
export const sesi = {
  token: () => (typeof window === "undefined" ? null : localStorage.getItem(KUNCI_TOKEN)),
  vendor: () => {
    if (typeof window === "undefined") return null;
    try {
      return JSON.parse(localStorage.getItem(KUNCI_VENDOR) || "null");
    } catch {
      return null;
    }
  },
  masuk: (token, vendor) => {
    localStorage.setItem(KUNCI_TOKEN, token);
    localStorage.setItem(KUNCI_VENDOR, JSON.stringify(vendor));
  },
  keluar: () => {
    localStorage.removeItem(KUNCI_TOKEN);
    localStorage.removeItem(KUNCI_VENDOR);
  },
  // Email pembeli dipakai ulang di halaman beli kupon dan checkout.
  email: () => (typeof window === "undefined" ? "" : localStorage.getItem(KUNCI_EMAIL) || ""),
  simpanEmail: (email) => localStorage.setItem(KUNCI_EMAIL, email),
};

async function panggil(jalan, { method = "GET", body, auth = false } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth) {
    const token = sesi.token();
    if (!token) throw new ApiError("Belum masuk sebagai vendor", 401);
    headers.authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API}${jalan}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(`Tidak bisa menghubungi server di ${API}. Pastikan API sudah jalan.`, 0);
  }

  const isi = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) sesi.keluar();
    throw new ApiError(isi.error || `Permintaan gagal (${res.status})`, res.status, isi.rincian);
  }
  return isi;
}

export const api = {
  meta: () => panggil("/api/meta"),

  produk: ({ kategori, cari, vendorId } = {}) => {
    const p = new URLSearchParams();
    if (kategori && kategori !== "Semua") p.set("kategori", kategori);
    if (cari) p.set("cari", cari);
    if (vendorId) p.set("vendor_id", vendorId);
    const s = p.toString();
    return panggil(`/api/products${s ? `?${s}` : ""}`);
  },
  satuProduk: (id) => panggil(`/api/products/${id}`),
  toko: (id) => panggil(`/api/vendors/${id}`),
  ulasan: ({ vendorId, productId }) =>
    panggil(`/api/reviews?${vendorId ? `vendor_id=${vendorId}` : `product_id=${productId}`}`),
  kirimUlasan: (body) => panggil("/api/reviews", { method: "POST", body }),

  beliKupon: (email, paketId) =>
    panggil("/api/coupons/purchase", { method: "POST", body: { email, paket_id: paketId } }),
  cekKupon: (kode) => panggil(`/api/coupons/${kode}`),
  pesan: (body) => panggil("/api/orders", { method: "POST", body }),
  voucher: (kode) => panggil(`/api/orders/${kode}`),

  daftar: (body) => panggil("/api/auth/register", { method: "POST", body }),
  masuk: (body) => panggil("/api/auth/login", { method: "POST", body }),

  vendor: {
    profil: () => panggil("/api/vendor/profile", { auth: true }),
    ubahProfil: (body) => panggil("/api/vendor/profile", { method: "PATCH", body, auth: true }),
    produk: () => panggil("/api/vendor/products", { auth: true }),
    tambahProduk: (body) => panggil("/api/vendor/products", { method: "POST", body, auth: true }),
    ubahProduk: (id, body) => panggil(`/api/vendor/products/${id}`, { method: "PATCH", body, auth: true }),
    hapusProduk: (id) => panggil(`/api/vendor/products/${id}`, { method: "DELETE", auth: true }),
    statistik: () => panggil("/api/vendor/stats", { auth: true }),
    transaksi: () => panggil("/api/vendor/orders", { auth: true }),
    tukar: (kode) => panggil(`/api/vendor/orders/${kode}/redeem`, { method: "POST", auth: true }),
    saranHarga: (id) => panggil(`/api/vendor/products/${id}/pricing`, { auth: true }),
    unggahFoto: (body) => panggil("/api/vendor/photos", { method: "POST", body, auth: true }),
    layananFoto: () => panggil("/api/vendor/photos/sehat", { auth: true }),
    laporan: () => panggil("/api/vendor/reports", { auth: true }),
  },
  sebabLapor: () => panggil("/api/reports/sebab"),
  lapor: (body) => panggil("/api/reports", { method: "POST", body }),
  rantai: (kode) => panggil(`/api/rantai/${kode}`),
  periksaRantai: () => panggil("/api/rantai/verifikasi"),
};

export const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);

/** "3 jam 20 menit lagi" dari sisa menit, atau "lewat batas" kalau negatif. */
export function sisaWaktu(menit) {
  if (menit == null) return "-";
  if (menit <= 0) return "lewat batas";
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  if (jam >= 24) return `${Math.floor(jam / 24)} hari lagi`;
  if (jam === 0) return `${sisa} menit lagi`;
  return sisa === 0 ? `${jam} jam lagi` : `${jam} jam ${sisa} menit lagi`;
}

export const GAYA_STATUS = {
  layak: { label: "Layak", kelas: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  segera: { label: "Segera habiskan", kelas: "bg-amber-50 text-amber-700 border-amber-200" },
  tolak: { label: "Tidak layak", kelas: "bg-red-50 text-red-700 border-red-200" },
};
