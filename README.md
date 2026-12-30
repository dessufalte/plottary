# Makmur

Pasar makanan surplus: vendor mendaftarkan porsi berlebih yang masih layak, pembeli menebusnya
dengan kupon. Yang membedakan dari katalog diskon biasa, tiap produk dinilai kelayakan
konsumsinya dari waktu matang dan suhu simpan, dan berhenti tayang sendiri saat lewat batas.

```
web/      Next.js 16 (App Router) — tampilan pembeli dan konsol vendor
api/      Express 5 + SQLite (node:sqlite) — API dan mesin kelayakan
ml/       Python — model respons harga untuk saran diskon
shared/   aturan-pangan.json — satu sumber angka keamanan pangan untuk api/ dan ml/
```

## Jalankan

Butuh Node.js 22.5 ke atas (`node:sqlite` bawaan) dan Python 3.10+ untuk bagian `ml/`.

```bash
# 1. API
cd api
npm install
cp .env.example .env        # isi JWT_SECRET dan COUPON_SECRET dengan nilai acak
npm run seed                # 3 vendor contoh, 6 produk, 1 kupon contoh
npm start                   # http://localhost:3001

# 2. Frontend (terminal lain)
cd web
npm install
cp .env.local.example .env.local
npm run dev                 # http://localhost:3000
```

Login vendor contoh: `owner@warungberkah.com` / `rahasia123` (juga `owner@rotisegar.com`,
`owner@kafehijau.com`). Pembeli tidak perlu akun — cukup email dan kode kupon.
Kupon contoh: `MAKMUR-A1B2C3D4` atas nama `pembeli@contoh.com`.

```bash
cd api && npm test          # 41 tes: mesin kelayakan, alur beli-tukar-ulas, saran harga
```

## Dua "model" yang berbeda

| | Kelayakan konsumsi | Saran harga |
|---|---|---|
| Letak | `api/src/kelayakan.js` | `ml/latih_penjualan.py` → `api/src/harga.js` |
| Jenis | mesin aturan, bukan model statistik | gradient boosting pada data nyata |
| Dasar | Permenkes 2/2023 + FDA Food Code 2022 | 456.548 baris permintaan makanan |
| Keluaran | `layak` / `segera` / `tolak` + alasan berdasar pasal | kurva respons diskon per kategori |

Kelayakan sengaja **bukan** model yang dilatih: hasilnya harus bisa dipertanggungjawabkan ke
regulasi, bukan ke data latih. Tiap penolakan menyebut aturannya. Angkanya ada di
`shared/aturan-pangan.json`, lengkap dengan kutipan sumbernya, dan dibaca `api/` maupun `ml/`.

Saran harga sebaliknya memang dilatih — lihat [`ml/README.md`](ml/README.md), termasuk batasan
datanya.

## Alur pembelian

1. Pembeli beli paket kupon → dapat ID kupon yang terikat ke emailnya (HMAC, bukan tebakan).
2. Pilih produk → tukar kupon di `/checkout` → dapat kode voucher.
3. Tunjukkan kode voucher ke vendor → vendor validasi di konsol → stok turun.
4. Setelah ditukar, pembeli bisa menilai lewat `/voucher/<kode>`.

Produk yang dinilai `tolak` tidak muncul di katalog, tidak bisa dibeli, dan voucher yang sudah
telanjur dibeli tidak bisa ditukar setelah lewat batas. Produk yang "dihapus" vendor hanya
dinonaktifkan, supaya voucher yang sudah dibeli tetap sah.

## Yang belum tersambung

- **Pembayaran.** `/api/coupons/purchase` menerbitkan kupon tanpa transaksi sungguhan. Sebelum
  dipakai nyata, kupon harus diterbitkan dari notifikasi penyedia pembayaran, bukan dari
  permintaan pembeli. Tandanya ada di respons API (`simulasi_pembayaran`) dan di halaman kupon.
- **Email.** ID kupon hanya ditampilkan di layar, belum dikirim ke email.
- **Foto produk.** Vendor memasukkan URL; belum ada unggahan berkas.

## Riwayat

Kode awalnya dua repositori terpisah (`plottary` untuk frontend, `makmur-backend`). Backend
lamanya tidak bisa jalan: entrypoint-nya hanya "Hello from Express!", semua handler mengimpor
berkas Firebase yang namanya tidak ada, dan `api/transaction/create-transaction.js` adalah
contoh kode Midtrans yang dieksekusi saat diimpor. Frontend lamanya seluruhnya data contoh
tanpa satu pun panggilan API. Keduanya digabung ke sini dan ditulis ulang.
