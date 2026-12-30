"""Periksa bentuk model-penjualan.json: itu yang dibaca API, jadi harus sahih.

Jalankan: python -I uji_model.py   (dari folder ml/)
"""

import json
import sys
from pathlib import Path

BERKAS = Path(__file__).resolve().parent / "models" / "model-penjualan.json"


def main() -> int:
    if not BERKAS.exists():
        print(f"GAGAL: {BERKAS} belum ada. Jalankan latih_penjualan.py dulu.")
        return 1

    m = json.loads(BERKAS.read_text(encoding="utf-8"))
    galat: list[str] = []

    meta, kurva = m.get("meta", {}), m.get("kurva", {})
    for kunci in ("sumber_data", "metrik_uji", "diskon_diuji", "peringatan"):
        if kunci not in meta:
            galat.append(f"meta.{kunci} hilang")

    if not kurva:
        galat.append("tidak ada kurva sama sekali")

    for nama, k in kurva.items():
        titik = k.get("titik", [])
        if not titik:
            galat.append(f"{nama}: tidak punya titik")
            continue

        # Titik pertama harus diskon 0 dengan pengali tepat 1: seluruh perhitungan
        # harga di API relatif terhadap titik itu.
        if titik[0]["diskon"] != 0:
            galat.append(f"{nama}: titik pertama bukan diskon 0 ({titik[0]['diskon']})")
        if abs(titik[0]["pengali"] - 1.0) > 1e-9:
            galat.append(f"{nama}: pengali di diskon 0 bukan 1 ({titik[0]['pengali']})")

        diskon = [t["diskon"] for t in titik]
        if diskon != sorted(diskon):
            galat.append(f"{nama}: diskon tidak urut naik")

        pengali = [t["pengali"] for t in titik]
        if any(b < a - 1e-9 for a, b in zip(pengali, pengali[1:])):
            galat.append(f"{nama}: permintaan turun saat diskon naik -> {pengali}")

        if max(pengali) > 10:
            galat.append(f"{nama}: pengali tidak masuk akal ({max(pengali)}x)")

        if "dukungan_data_sampai_diskon" not in k:
            galat.append(f"{nama}: dukungan_data_sampai_diskon hilang")

    metrik = meta.get("metrik_uji", {})
    model_rmsle = metrik.get("model", {}).get("rmsle")
    banding_rmsle = metrik.get("pembanding_nilai_tengah", {}).get("rmsle")
    if model_rmsle is None or banding_rmsle is None:
        galat.append("metrik RMSLE tidak lengkap")
    elif model_rmsle >= banding_rmsle:
        galat.append(f"model tidak mengalahkan pembanding ({model_rmsle} >= {banding_rmsle})")

    if galat:
        print(f"GAGAL ({len(galat)}):")
        for g in galat:
            print("  -", g)
        return 1

    print(f"LULUS: {len(kurva)} kurva sahih, RMSLE {model_rmsle} < pembanding {banding_rmsle}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
