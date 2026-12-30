"""Latih kepala segar/busuk di atas fitur DINOv2, dan laporkan akurasi yang jujur.

DINOv2 dibekukan, yang dilatih cuma regresi logistik 384 masukan. Dengan 1.600
foto itu pilihan yang benar: menyetel ulang seluruh jaringan di data sekecil ini
cuma akan menghafal.

Jebakan yang dijaga di sini: dataset foto hasil kumpulan sering memuat foto yang
nyaris kembar (hasil crop, resize, atau unggahan ulang). Kalau satu foto masuk
data latih dan kembarannya masuk data uji, akurasinya terlihat tinggi padahal
modelnya cuma mengenali foto yang sudah pernah dilihat. Jadi foto yang mirip
dikelompokkan dulu, dan satu kelompok selalu jatuh ke sisi yang sama.

Jalankan dari folder ml/:  python -I latih_foto.py
"""

import io
import json
import time
from datetime import datetime, timezone
from pathlib import Path

# torch HARUS diimpor sebelum pandas: di mesin Windows ini pandas memuat runtime
# yang bentrok, dan torch gagal dengan WinError 1114 kalau kebagian belakangan.
import torch  # isort: skip
import numpy as np
import pandas as pd
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from transformers import AutoImageProcessor, AutoModel

AKAR = Path(__file__).resolve().parent
DATA = AKAR / "data" / "raw" / "buah_segar_busuk"
KELUARAN = AKAR / "models" / "model-foto.json"

TULANG_PUNGGUNG = "facebook/dinov2-small"
MIRIP = 0.95  # kemiripan kosinus yang dianggap foto yang sama
UKURAN_BATCH = 8

SUMBER_DATA = (
    "Project-AgML/fresh_rotten_fruit_classification (Hugging Face, CC-BY-4.0), bagian raw: "
    "1.600 foto, 4 jenis buah (apel, pisang, anggur, jambu biji), masing-masing 200 segar dan 200 busuk."
)


def muat_foto() -> pd.DataFrame:
    bagian = []
    for berkas in sorted(DATA.glob("shard*.parquet")):
        try:
            bagian.append(pd.read_parquet(berkas))
        except Exception as e:  # shard yang belum selesai diunduh
            print(f"  lewati {berkas.name}: {type(e).__name__}")
    if not bagian:
        raise SystemExit(f"Tidak ada parquet yang bisa dibaca di {DATA}. Lihat README.")
    d = pd.concat(bagian, ignore_index=True)

    # Hanya jenis buah yang punya contoh segar DAN busuk. Kalau sebuah jenis cuma
    # ada di satu kelas, model bisa lulus ujian hanya dengan mengenali buahnya.
    per_jenis = d.groupby("fruit_type")["label"].nunique()
    seimbang = set(per_jenis[per_jenis == 2].index)
    dibuang = set(d["fruit_type"]) - seimbang
    if dibuang:
        print(f"  buang jenis yang cuma punya satu kelas: {sorted(dibuang)}")
    return d[d["fruit_type"].isin(seimbang)].reset_index(drop=True)


def fitur(d: pd.DataFrame) -> np.ndarray:
    proc = AutoImageProcessor.from_pretrained(TULANG_PUNGGUNG)
    model = AutoModel.from_pretrained(TULANG_PUNGGUNG).eval()
    torch.set_num_threads(4)

    keluar, t0 = [], time.time()
    with torch.no_grad():
        for i in range(0, len(d), UKURAN_BATCH):
            potongan = d["image"].iloc[i : i + UKURAN_BATCH]
            img = [Image.open(io.BytesIO(r["bytes"])).convert("RGB") for r in potongan]
            x = proc(images=img, return_tensors="pt")
            keluar.append(model(**x).last_hidden_state[:, 0].numpy())
            if i % 400 == 0 and i:
                laju = i / (time.time() - t0)
                print(f"    {i}/{len(d)} foto ({laju:.1f}/detik, sisa ~{(len(d)-i)/laju/60:.1f} menit)")
    return np.vstack(keluar)


def kelompok_kembar(X: np.ndarray) -> np.ndarray:
    """Union-find atas kemiripan kosinus: foto nyaris kembar jadi satu kelompok."""
    Z = X / np.linalg.norm(X, axis=1, keepdims=True)
    induk = list(range(len(Z)))

    def akar(i):
        while induk[i] != i:
            induk[i] = induk[induk[i]]
            i = induk[i]
        return i

    for i in range(0, len(Z), 256):
        blok = Z[i : i + 256] @ Z.T
        for baris, j in zip(*np.where(blok > MIRIP)):
            a, b = akar(i + baris), akar(j)
            if a != b:
                induk[a] = b

    return np.array([akar(i) for i in range(len(Z))])


def main() -> None:
    print("Memuat foto...")
    d = muat_foto()
    print(f"  {len(d)} foto, {d['label'].value_counts().to_dict()} (0=segar, 1=busuk)")

    print(f"Mengambil fitur {TULANG_PUNGGUNG} (dibekukan)...")
    X = fitur(d)
    y = d["label"].to_numpy()

    kelompok = kelompok_kembar(X)
    n_kembar = len(y) - len(set(kelompok))
    print(f"  {len(set(kelompok))} kelompok dari {len(y)} foto ({n_kembar} foto nyaris kembar)")

    # Pembagian sadar-kelompok: kembaran tidak pernah terbelah latih/uji.
    pembagi = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    i_latih, i_uji = next(pembagi.split(X, y, kelompok))

    kepala = LogisticRegression(max_iter=2000, C=1.0, class_weight="balanced")
    kepala.fit(X[i_latih], y[i_latih])

    duga = kepala.predict(X[i_uji])
    peluang = kepala.predict_proba(X[i_uji])[:, 1]
    akurasi = float((duga == y[i_uji]).mean())
    auc = float(roc_auc_score(y[i_uji], peluang))
    cm = confusion_matrix(y[i_uji], duga)

    print(f"\nUji pada {len(i_uji)} foto yang kelompoknya tidak pernah dilatih:")
    print(f"  akurasi {akurasi:.3f}   AUC {auc:.3f}")
    print(f"  segar benar {cm[0][0]}, segar disangka busuk {cm[0][1]}")
    print(f"  busuk disangka segar {cm[1][0]}, busuk benar {cm[1][1]}")

    # Yang paling berbahaya adalah busuk yang disangka segar. Ambangnya digeser
    # supaya kesalahan itu ditekan, dengan ongkos: lebih banyak makanan segar
    # yang kena tolak. Untuk pangan, itu pertukaran yang benar arahnya.
    urut = np.argsort(peluang)
    ambang = 0.35
    lolos_busuk = int(((peluang < ambang) & (y[i_uji] == 1)).sum())
    kena_segar = int(((peluang >= ambang) & (y[i_uji] == 0)).sum())
    print(f"  pada ambang {ambang}: busuk lolos {lolos_busuk}, segar kena tolak {kena_segar}")
    assert urut is not None

    per_jenis = {}
    uji_d = d.iloc[i_uji]
    for jenis in sorted(set(uji_d["fruit_type"])):
        m = (uji_d["fruit_type"] == jenis).to_numpy()
        per_jenis[jenis] = round(float((duga[m] == y[i_uji][m]).mean()), 3)
    print(f"  per jenis buah: {per_jenis}")

    KELUARAN.parent.mkdir(parents=True, exist_ok=True)
    KELUARAN.write_text(
        json.dumps(
            {
                "meta": {
                    "dilatih_pada": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "tulang_punggung": TULANG_PUNGGUNG,
                    "sumber_data": SUMBER_DATA,
                    "foto_latih": int(len(i_latih)),
                    "foto_uji": int(len(i_uji)),
                    "kelompok_kembar": int(n_kembar),
                    "akurasi_uji": round(akurasi, 4),
                    "auc_uji": round(auc, 4),
                    "akurasi_per_jenis": per_jenis,
                    "ambang_tolak": ambang,
                    "jenis_dilatih": sorted(set(d["fruit_type"])),
                    "peringatan": (
                        "Dilatih hanya pada foto buah utuh. Tidak berlaku untuk masakan matang, "
                        "nasi, roti, atau makanan berkuah: tampilannya tidak pernah dilihat model ini. "
                        "Pemeriksaan ini hanya boleh MENOLAK, tidak pernah meluluskan -- bakteri "
                        "berbahaya tidak mengubah tampilan makanan."
                    ),
                },
                "kepala": {
                    "koefisien": kepala.coef_[0].tolist(),
                    "intersep": float(kepala.intercept_[0]),
                },
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"\nTersimpan: {KELUARAN.relative_to(AKAR.parent)}")


if __name__ == "__main__":
    main()
