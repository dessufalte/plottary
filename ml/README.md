# ml — model respons harga

Menjawab satu pertanyaan: **kalau harga diturunkan sekian persen, permintaannya naik berapa
kali lipat?** Jawabannya dipakai `api/src/harga.js` untuk menyarankan harga hemat.

## Jalankan

```bash
pip install scikit-learn pandas numpy
cd ml
python -I latih_penjualan.py     # menulis models/model-penjualan.json (~8 menit di CPU lega)
python -I uji_model.py           # memeriksa bentuk berkas itu
```

API membaca `models/model-penjualan.json` dan memuat ulang sendiri kalau berkasnya berubah,
jadi server tidak perlu dinyalakan ulang setelah latihan baru.

## Data

[Genpact Food Demand Forecasting](https://www.kaggle.com/datasets/kannanaikkal/food-demand-forecasting):
456.548 baris, 145 minggu, 51 menu, 77 titik penjualan. Taruh `train.csv`, `meal_info.csv`, dan
`fulfilment_center_info.csv` di `data/raw/`.

Dipilih karena tiap baris punya `base_price` **dan** `checkout_price` sekaligus — jadi diskonnya
terukur, bukan diasumsikan. Separuh baris berdiskon; 12,7% berdiskon di atas 20%.

## Model

`HistGradientBoostingRegressor` pada `log1p(num_orders)`. Fitur: harga checkout, harga dasar,
diskon, harga relatif terhadap rata-rata menu, luas area, minggu dalam setahun, kategori,
masakan, jenis titik penjualan, dan dua penanda promosi.

Pembagian latih/uji berdasar waktu (15 minggu terakhir jadi data uji), bukan acak — pembagian
acak pada data deret waktu akan membocorkan masa depan ke data latih.

| | RMSLE | MAE |
|---|---|---|
| Model | 0,593 | 97,9 |
| Pembanding (nilai tengah per titik-menu) | 0,641 | 94,4 |

MAE-nya sedikit lebih buruk dari pembanding karena targetnya log — modelnya lebih tepat pada
porsi relatif, bukan pada pesanan bervolume besar.

## Dari model ke kurva

Model utuh tidak dipakai di API. Yang diekspor adalah **kurva respons diskon per kategori
Makmur**: untuk tiap kategori, prediksi dihitung ulang pada diskon 0–70% sambil menahan fitur
lain, lalu dibagi prediksi di diskon 0. Hasilnya pengali permintaan, dipaksa tidak menurun saat
diskon naik.

Contoh hasil latihan terakhir, pengali di diskon 70%:

| Kategori | Pengali | Data nyata sampai |
|---|---|---|
| Roti & Kue | 2,55× | diskon 34% |
| Minuman | 1,81× | diskon 60% |
| Buah & Sayur | 1,75× | diskon 41% |
| Siap Santap | 1,55× | diskon 39% |
| Lainnya | 1,33× | diskon 59% |

## Batasannya, terus terang

- **Yang dipindahkan cuma bentuk responsnya, bukan jumlah porsinya.** Data sumbernya pesan-antar
  makanan di luar negeri, bukan pangan surplus Indonesia. Angka absolut dari model ini tidak
  berarti apa-apa untuk warung di sini; yang masih masuk akal adalah arah dan kira-kira kelandaian
  responsnya terhadap harga.
- **Di atas kolom "data nyata sampai", kurvanya ekstrapolasi.** Nilainya tetap dilaporkan supaya
  API bisa menjawab, tapi `dukungan_data_sampai_diskon` ada di berkasnya supaya batas itu
  kelihatan.
- **Permintaannya tidak elastis.** Diskon 70% cuma menaikkan permintaan 1,3–2,5 kali. Artinya
  memaksimalkan pemasukan selalu berujung "jual harga penuh". Karena itu `api/src/harga.js`
  memakai tujuan lain: diskon paling kecil yang diperkirakan masih menghabiskan stok sebelum
  batas konsumsi — porsi yang tidak terjual nilainya nol, bukan tetap.
- **Laju dasar per produk masih tebakan** (10% stok laku tiap jam di harga normal) selama produk belum
  punya riwayat penjualan sendiri. Ini diakui di respons API, dan diganti laju nyata begitu
  `sales_daily` punya cukup riwayat.

## Bukan di sini

Penilaian kelayakan konsumsi **tidak** memakai model apa pun — lihat `api/src/kelayakan.js` dan
`shared/aturan-pangan.json`. Itu mesin aturan dari Permenkes 2/2023 dan FDA Food Code 2022,
supaya tiap penolakan bisa ditunjuk pasalnya.
