# Makmur

Pasar makanan surplus: vendor mendaftarkan porsi berlebih yang masih layak, pembeli menebusnya
dengan kupon. Yang membedakan dari katalog diskon biasa, tiap produk dinilai kelayakan
konsumsinya dari waktu matang dan suhu simpan, dan berhenti tayang sendiri saat lewat batas.

```
web/      Next.js 16 (App Router) — tampilan pembeli dan konsol vendor
api/      Express 5 + SQLite (node:sqlite) — API dan mesin kelayakan
ml/       Python — model respons harga, dan layanan pemeriksaan foto produk
shared/   aturan-pangan.json + nama-makanan.json — angka keamanan pangan dan daftar nama
```

Berjalan sebagai **dua proses**: `api/` (Node) dan `ml/layanan_foto.py` (Python). Modelnya
PyTorch dan butuh ±2 menit untuk dimuat, jadi tidak bisa dijalankan sekali per unggahan.
Tanpa layanan foto hidup, produk baru tidak bisa didaftarkan; sisa aplikasi tetap jalan.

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
cd api && npm test          # 51 tes: kelayakan, alur beli-tukar-ulas, saran harga, aturan foto, rantai

# 3. Layanan foto (wajib untuk mendaftarkan produk baru)
cd ml && python -I layanan_foto.py
```

## Dua "model" yang berbeda

| | Kelayakan konsumsi | Saran harga | Pemeriksaan foto |
|---|---|---|---|
| Letak | `api/src/kelayakan.js` | `ml/latih_penjualan.py` → `api/src/harga.js` | `ml/layanan_foto.py` |
| Jenis | mesin aturan, bukan model statistik | gradient boosting pada data nyata | DINOv2 + kepala terlatih, dan CLIP zero-shot |
| Dasar | Permenkes 2/2023 + FDA Food Code 2022 | 456.548 baris permintaan makanan | 1.600 foto buah segar/busuk (CC-BY-4.0) |
| Keluaran | `layak` / `segera` / `tolak` + alasan berdasar pasal | kurva respons diskon per kategori | tiga kandidat nama, kategori, tanda kerusakan |

Kelayakan sengaja **bukan** model yang dilatih: hasilnya harus bisa dipertanggungjawabkan ke
regulasi, bukan ke data latih. Tiap penolakan menyebut aturannya. Angkanya ada di
`shared/aturan-pangan.json`, lengkap dengan kutipan sumbernya, dan dibaca `api/` maupun `ml/`.

Saran harga sebaliknya memang dilatih — lihat [`ml/README.md`](ml/README.md), termasuk batasan
datanya.

## Foto produk, nama, dan deskripsi

Produk tidak bisa didaftarkan tanpa memotret langsung di halaman tambah produk. Dari foto itu:

- **Nama** dipilih vendor dari tiga kandidat yang diusulkan sistem, tidak diketik sendiri. Kalau
  tidak ada yang cocok, fotonya harus diulang. Pada uji kami top-1 hanya benar 58%, tapi top-3
  benar 100% — itulah kenapa vendor memilih, bukan menerima satu tebakan.
- **Deskripsi** ditulis sistem dari waktu matang, suhu simpan dan hasil pemeriksaan foto. Vendor
  tidak bisa menulis "masih segar banget" di atas makanan yang sudah lewat batas.
- **Tanda kerusakan** diperiksa untuk buah utuh: akurasi 98,5% / AUC 0,999 pada 328 foto yang
  kelompoknya tidak pernah dilatih (foto nyaris kembar dikelompokkan lebih dulu, supaya angkanya
  tidak menipu). Untuk masakan matang pemeriksaan ini **dilewati**, bukan dikarang.

### Yang bisa dan tidak bisa dijamin

| | |
|---|---|
| Bisa | foto sampai ke server pada waktu tertentu (cap waktu server, bukan perangkat vendor) |
| Bisa | foto belum pernah dipakai vendor yang sama (jarak fitur DINOv2) |
| Bisa | isinya makanan, kira-kira makanan apa, cocok atau tidak dengan kategori |
| Bisa | ada tanda kerusakan terlihat (buah utuh saja) |
| **Tidak** | foto benar-benar diambil langsung saat itu juga |
| **Tidak** | makanannya aman dimakan |

Yang kelima tidak bisa dijamin di web mana pun: kamera virtual, atau memotret layar yang
menampilkan foto lama, akan lolos. Antarmuka hanya membuka kamera dan menutup jalur galeri
sebagai penghalang; yang menjaga sebenarnya adalah gabungan cap waktu, penolakan foto daur
ulang, dan laporan pembeli.

Yang keenam tidak bisa dijamin oleh foto apa pun: bakteri berbahaya tidak mengubah tampilan
makanan. Karena itu pemeriksaan foto hanya boleh **menolak**, tidak pernah meluluskan, dan
digabung dengan mesin kelayakan pakai DAN, tidak pernah ATAU.

## Laporan pembeli

Hanya pembeli yang benar-benar menukar voucher yang bisa melapor, satu laporan per voucher.
Produk berhenti tayang sendiri kalau dilaporkan dua pembeli berbeda, atau satu laporan dengan
sebab "tanda kerusakan". Vendor melihat isi laporan di `/vendor/notifications` tapi **tidak**
melihat email pelapor, supaya pembeli tidak sungkan melapor.

## Tiket: rantai hash, bukan blockchain

Tiap langkah voucher (terbit, ditukar, kedaluwarsa) dicatat di tabel `rantai` dengan hash
SHA-256 yang memuat hash langkah sebelumnya. Siapa pun bisa memeriksa tanpa login di
`GET /api/rantai/verifikasi`.

Ini **bukan** blockchain: tidak ada jaringan, konsensus, dompet, atau biaya gas. Yang dijamin
cuma satu, dan itu memang yang dibutuhkan tiket — tidak ada baris yang bisa diubah atau dihapus
diam-diam tanpa merusak seluruh hash sesudahnya. Yang **tidak** dijamin: pemilik server masih
bisa menulis ulang seluruh rantai dari awal. Untuk menutup itu perlu penjangkaran harian ke
luar, dan itu belum ada.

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
- **Penjangkaran rantai.** Rantai hash belum dijangkar ke luar, jadi tahan terhadap perubahan
  satu baris, bukan terhadap penulisan ulang total oleh pemilik server.
- **Kerusakan pada masakan matang.** Model kerusakan hanya dilatih pada foto buah utuh; dataset
  publik untuk makanan matang praktis tidak ada. Untuk kategori lain pemeriksaan ini dilewati.
- **Daftar nama.** 49 nama di `shared/nama-makanan.json`. Menambah nama tidak perlu melatih
  ulang apa pun (pencocokannya zero-shot), tapi makanan di luar daftar belum bisa dinamai.

## Riwayat

Kode awalnya dua repositori terpisah (`plottary` untuk frontend, `makmur-backend`). Backend
lamanya tidak bisa jalan: entrypoint-nya hanya "Hello from Express!", semua handler mengimpor
berkas Firebase yang namanya tidak ada, dan `api/transaction/create-transaction.js` adalah
contoh kode Midtrans yang dieksekusi saat diimpor. Frontend lamanya seluruhnya data contoh
tanpa satu pun panggilan API. Keduanya digabung ke sini dan ditulis ulang.
