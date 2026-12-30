"""Melatih model permintaan dan mengekspor kurva respons diskon per kategori.

Apa yang dilatih
----------------
Model memperkirakan jumlah pesanan satu menu pada satu titik penjualan dalam
satu minggu, dari harga, kedalaman diskon, promosi, kategori, jenis masakan dan
ciri titik penjualan. Yang dipakai aplikasi bukan angka pesanannya, melainkan
bentuk responsnya terhadap diskon: berapa kali lipat permintaan naik kalau harga
dipotong sekian persen.

Kenapa hanya bentuknya
----------------------
Data latihnya pesanan katering/pesan-antar luar negeri (lihat SUMBER_DATA),
bukan penjualan pangan surplus di Indonesia. Besaran pesanannya tidak bisa
dipindah begitu saja ke warung di Jakarta, tapi arah dan kelengkungan respons
harga masih informatif. Karena itu yang diekspor hanya pengali relatif, dan
api/src/harga.js mengalikannya dengan laju penjualan vendor itu sendiri.

Jalankan: python latih_penjualan.py
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

AKAR = Path(__file__).resolve().parent
DATA = AKAR / "data" / "raw"
KELUARAN = AKAR / "models" / "model-penjualan.json"

SUMBER_DATA = (
    "Genpact Food Demand Forecasting (train.csv, meal_info.csv, "
    "fulfilment_center_info.csv): 456.548 baris, 145 minggu, 51 menu, 77 titik penjualan."
)

# Minggu terakhir disisihkan untuk uji. Pembagiannya menurut waktu, bukan acak,
# karena model ini dipakai untuk meramal ke depan.
MINGGU_UJI = 15

# Kategori data sumber dipetakan ke kategori Makmur. Satu kategori Makmur bisa
# menampung beberapa kategori sumber; kurvanya dihitung dari gabungan itu.
PETA_KATEGORI = {
    "Beverages": "Minuman",
    "Salad": "Buah & Sayur",
    "Desert": "Roti & Kue",
    "Other Snacks": "Roti & Kue",
    "Rice Bowl": "Siap Santap",
    "Biryani": "Siap Santap",
    "Pizza": "Siap Santap",
    "Pasta": "Siap Santap",
    "Soup": "Siap Santap",
    "Starters": "Siap Santap",
    "Sandwich": "Siap Santap",
    "Fish": "Siap Santap",
    "Seafood": "Siap Santap",
    "Extras": "Lainnya",
}

DISKON_DIUJI = [0.0, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.70]

FITUR_ANGKA = ["checkout_price", "base_price", "diskon", "harga_relatif", "op_area", "minggu_tahun"]
FITUR_KATEGORI = ["category", "cuisine", "center_type"]
FITUR_BENDERA = ["emailer_for_promotion", "homepage_featured"]
FITUR = FITUR_ANGKA + FITUR_KATEGORI + FITUR_BENDERA


def muat() -> pd.DataFrame:
    kurang = [n for n in ("train.csv", "meal_info.csv", "fulfilment_center_info.csv") if not (DATA / n).exists()]
    if kurang:
        raise SystemExit(
            f"Berkas data belum ada di {DATA}: {', '.join(kurang)}.\nLihat ml/README.md untuk cara mengunduhnya."
        )

    d = (
        pd.read_csv(DATA / "train.csv")
        .merge(pd.read_csv(DATA / "meal_info.csv"), on="meal_id")
        .merge(pd.read_csv(DATA / "fulfilment_center_info.csv"), on="center_id")
    )

    # Harga naik di atas harga dasar juga terjadi di data ini; itu kenaikan
    # harga, bukan diskon, dan dibiarkan bernilai negatif supaya model melihat
    # kedua arah.
    d["diskon"] = (d.base_price - d.checkout_price) / d.base_price
    # Harga relatif terhadap harga lazim menu itu sendiri, supaya model bisa
    # membedakan "menu ini memang mahal" dari "menu ini sedang didiskon".
    d["harga_relatif"] = d.checkout_price / d.groupby("meal_id").checkout_price.transform("median")
    d["minggu_tahun"] = d.week % 52
    d["kategori_makmur"] = d.category.map(PETA_KATEGORI).fillna("Lainnya")
    return d


def siapkan(d: pd.DataFrame) -> pd.DataFrame:
    x = d[FITUR].copy()
    for k in FITUR_KATEGORI:
        x[k] = x[k].astype("category")
    return x


def rmsle(y, p) -> float:
    """Akar galat kuadrat rata-rata pada skala log, metrik lomba aslinya."""
    return float(np.sqrt(mean_squared_error(np.log1p(np.maximum(y, 0)), np.log1p(np.maximum(p, 0)))))


def latih(d: pd.DataFrame):
    batas = d.week.max() - MINGGU_UJI
    latih_d = d[d.week <= batas]
    uji_d = d[d.week > batas]

    model = HistGradientBoostingRegressor(
        loss="squared_error",
        max_iter=400,
        learning_rate=0.08,
        max_depth=None,
        min_samples_leaf=40,
        l2_regularization=1.0,
        categorical_features="from_dtype",
        random_state=42,
    )
    # Dilatih pada log pesanan: sebarannya menjulur panjang (13 sampai 24.299),
    # dan galat yang penting bagi vendor itu galat relatif, bukan absolut.
    model.fit(siapkan(latih_d), np.log1p(latih_d.num_orders))

    duga = np.expm1(model.predict(siapkan(uji_d))).clip(0)

    # Pembanding: nilai tengah pesanan tiap pasangan (titik penjualan, menu) dari
    # data latih. Ini yang akan dipakai orang kalau tidak ada model sama sekali.
    tengah = latih_d.groupby(["center_id", "meal_id"]).num_orders.median()
    dasar = (
        uji_d.set_index(["center_id", "meal_id"]).index.map(tengah).to_numpy(dtype="float64")
    )
    dasar = np.nan_to_num(dasar, nan=float(latih_d.num_orders.median()))

    metrik = {
        "model": {
            "rmsle": round(rmsle(uji_d.num_orders, duga), 4),
            "mae": round(float(mean_absolute_error(uji_d.num_orders, duga)), 1),
        },
        "pembanding_nilai_tengah": {
            "rmsle": round(rmsle(uji_d.num_orders, dasar), 4),
            "mae": round(float(mean_absolute_error(uji_d.num_orders, dasar)), 1),
        },
    }
    return model, latih_d, uji_d, metrik


def kurva_diskon(model, d: pd.DataFrame) -> dict:
    """Respons permintaan terhadap diskon, per kategori Makmur.

    Untuk tiap kategori diambil contoh barisnya, lalu diskonnya diganti ke tiap
    nilai yang diuji sementara ciri lain dibiarkan apa adanya, dan harga ikut
    disesuaikan agar tetap konsisten dengan diskonnya. Rata-rata ramalan pada
    tiap tingkat diskon dibagi ramalan pada diskon nol, jadi hasilnya pengali.
    """
    hasil = {}
    acak = np.random.default_rng(42)

    for kategori, bagian in d.groupby("kategori_makmur"):
        contoh = bagian.sample(min(len(bagian), 20_000), random_state=acak.integers(1 << 31))
        rerata = []
        for diskon in DISKON_DIUJI:
            c = contoh.copy()
            c["diskon"] = diskon
            c["checkout_price"] = c.base_price * (1 - diskon)
            c["harga_relatif"] = c.checkout_price / c.groupby("meal_id").checkout_price.transform("median")
            rerata.append(float(np.expm1(model.predict(siapkan(c))).clip(0).mean()))

        acuan = rerata[0]
        titik = [
            {"diskon": dk, "pengali": round(nilai / acuan, 4)}
            for dk, nilai in zip(DISKON_DIUJI, rerata)
        ]
        # Pengali harus naik seiring diskon. Kalau model menghasilkan turunan
        # kecil karena noise di ujung kurva, diratakan agar saran harga tidak
        # melompat-lompat.
        for i in range(1, len(titik)):
            titik[i]["pengali"] = max(titik[i]["pengali"], titik[i - 1]["pengali"])

        hasil[kategori] = {
            "diskon_acuan": 0.0,
            "pengali_acuan": 1.0,
            "baris_data": int(len(bagian)),
            "kategori_sumber": sorted(bagian.category.unique().tolist()),
            "dukungan_data_sampai_diskon": round(float(bagian.diskon.quantile(0.99)), 3),
            "titik": titik,
        }
    return hasil


def main() -> None:
    d = muat()
    print(f"Data: {len(d):,} baris, minggu 1-{d.week.max()}")

    model, latih_d, uji_d, metrik = latih(d)
    print(f"Latih {len(latih_d):,} baris, uji {len(uji_d):,} baris")
    print(f"  model      RMSLE {metrik['model']['rmsle']}  MAE {metrik['model']['mae']}")
    print(f"  pembanding RMSLE {metrik['pembanding_nilai_tengah']['rmsle']}  MAE {metrik['pembanding_nilai_tengah']['mae']}")

    kurva = kurva_diskon(model, d)
    for nama, k in sorted(kurva.items()):
        ujung = k["titik"][-1]
        print(f"  {nama:<14} diskon {int(ujung['diskon'] * 100)}% -> permintaan {ujung['pengali']}x"
              f" (data sampai {int(k['dukungan_data_sampai_diskon'] * 100)}%)")

    KELUARAN.parent.mkdir(parents=True, exist_ok=True)
    KELUARAN.write_text(
        json.dumps(
            {
                "meta": {
                    "dilatih_pada": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "sumber_data": SUMBER_DATA,
                    "model": "HistGradientBoostingRegressor pada log1p(num_orders)",
                    "pembagian": f"minggu 1-{int(d.week.max() - MINGGU_UJI)} latih, "
                                 f"{int(d.week.max() - MINGGU_UJI + 1)}-{int(d.week.max())} uji",
                    "baris_latih": int(len(latih_d)),
                    "baris_uji": int(len(uji_d)),
                    "metrik_uji": metrik,
                    "diskon_diuji": DISKON_DIUJI,
                    "peta_kategori": PETA_KATEGORI,
                    "peringatan": (
                        "Kurva ini bentuk respons harga, bukan ramalan jumlah porsi. Data sumbernya "
                        "pesan-antar luar negeri, bukan pangan surplus Indonesia. Diskon di atas "
                        "dukungan_data_sampai_diskon adalah perpanjangan di luar jangkauan data dan "
                        "harus dianggap perkiraan kasar."
                    ),
                },
                "kurva": kurva,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Tersimpan: {KELUARAN.relative_to(AKAR.parent)}")


if __name__ == "__main__":
    main()
