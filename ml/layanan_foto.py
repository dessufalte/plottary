"""Layanan analisis foto produk. Dipanggil api/ lewat HTTP di localhost.

Kenapa proses terpisah: modelnya PyTorch, API-nya Node. Menjalankan Python baru
tiap unggahan berarti menunggu ±25 detik memuat model setiap kali, jadi modelnya
dimuat sekali di sini dan tinggal dipakai.

Memakai http.server dari pustaka standar, bukan FastAPI: layanan ini cuma punya
dua rute dan hanya mendengar di localhost, jadi menambah dependensi tidak ada
untungnya.

Yang dijawab layanan ini:
  1. Ini foto makanan atau bukan            (CLIP zero-shot)
  2. Kalau makanan, kemungkinan namanya apa  (CLIP zero-shot, tiga teratas)
  3. Kategorinya cocok dengan klaim vendor?  (dari nama yang cocok)
  4. Ada tanda kerusakan terlihat?           (DINOv2 + kepala terlatih)
  5. Foto ini mirip foto yang sudah pernah?  (jarak kosinus fitur DINOv2)

Yang TIDAK dijawab: apakah makanannya aman dimakan. Tidak ada foto yang bisa
menjawab itu; bakteri berbahaya tidak mengubah tampilan makanan. Pemeriksaan di
sini hanya boleh menolak, tidak pernah meluluskan.

Jalankan dari folder ml/:  python -I layanan_foto.py
"""

import io
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModel, CLIPModel, CLIPProcessor

AKAR = Path(__file__).resolve().parent
MODEL_FOTO = AKAR / "models" / "model-foto.json"
DAFTAR_NAMA = AKAR.parent / "shared" / "nama-makanan.json"

PORT = 5005
MIRIP_SAMA = 0.95  # di atas ini dianggap foto yang sama, bukan foto baru
# Dua syarat sekaligus. Peluang gabungan saja tidak cukup: dengan 49 kelas
# makanan melawan 8 kelas bukan-makanan, derau acak pun mengumpulkan sekitar 58%
# hanya karena kelas makanannya banyak. Syarat kedua menuntut ada satu nama yang
# benar-benar menonjol -- pada derau, kandidat teratas cuma 11%.
MIN_YAKIN_MAKANAN = 0.40
MIN_YAKIN_KANDIDAT = 0.20

torch.set_num_threads(4)


def _tensor(keluaran):
    """transformers 5 mengembalikan objek keluaran, bukan tensor telanjang."""
    if isinstance(keluaran, torch.Tensor):
        return keluaran
    return keluaran.pooler_output


class Otak:
    def __init__(self):
        daftar = json.loads(DAFTAR_NAMA.read_text(encoding="utf-8"))
        self.kelas = daftar["kelas"]
        self.bukan_makanan = daftar["bukan_makanan"]

        print("Memuat CLIP...", flush=True)
        self.clip_proc = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
        self.clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()

        # Prompt bahasa Inggris, bukan Indonesia: CLIP dilatih dengan teks Inggris
        # dan pada uji kami prompt Indonesia menurunkan top-1 dari 58% ke 25%.
        self.teks = [f"a photo of {k['inggris']}" for k in self.kelas] + [
            f"a photo of {b}" for b in self.bukan_makanan
        ]
        with torch.no_grad():
            x = self.clip_proc(text=self.teks, return_tensors="pt", padding=True)
            t = _tensor(self.clip.get_text_features(**x))
            self.teks_vek = (t / t.norm(dim=-1, keepdim=True)).numpy()

        print("Memuat DINOv2...", flush=True)
        self.dino_proc = AutoImageProcessor.from_pretrained("facebook/dinov2-small")
        self.dino = AutoModel.from_pretrained("facebook/dinov2-small").eval()

        self.kepala = None
        if MODEL_FOTO.exists():
            m = json.loads(MODEL_FOTO.read_text(encoding="utf-8"))
            self.kepala = {
                "w": np.array(m["kepala"]["koefisien"]),
                "b": m["kepala"]["intersep"],
                "meta": m["meta"],
            }
            print(f"Kepala kerusakan siap (akurasi uji {m['meta']['akurasi_uji']}).", flush=True)
        else:
            print("Kepala kerusakan BELUM ada; jalankan latih_foto.py.", flush=True)

    def fitur_dino(self, img: Image.Image) -> np.ndarray:
        """Fitur MENTAH, tanpa normalisasi: kepala kerusakan dilatih begitu.

        Pernah keliru di sini -- fitur dinormalisasi dulu sebelum masuk kepala,
        dan hasilnya buah segar dan busuk nyaris tak terbedakan walau akurasi
        latihnya 98%. Normalisasi hanya untuk menghitung kemiripan antarfoto.
        """
        with torch.no_grad():
            x = self.dino_proc(images=[img], return_tensors="pt")
            return self.dino(**x).last_hidden_state[:, 0].numpy()[0]

    def analisa(self, img: Image.Image, kategori_klaim=None, fitur_lama=None):
        with torch.no_grad():
            x = self.clip_proc(images=[img], return_tensors="pt")
            v = _tensor(self.clip.get_image_features(**x))
            v = (v / v.norm(dim=-1, keepdim=True)).numpy()[0]

        # Softmax atas seluruh kelas, makanan dan bukan-makanan sekaligus, supaya
        # "ini bukan makanan" bersaing langsung dengan nama-nama makanan.
        skor = self.teks_vek @ v * 100.0
        p = np.exp(skor - skor.max())
        p = p / p.sum()

        n = len(self.kelas)
        p_makanan = float(p[:n].sum())
        urut = np.argsort(-p[:n])[:3]
        kandidat = [
            {
                "nama": self.kelas[i]["nama"],
                "kategori": self.kelas[i]["kategori"],
                "keyakinan": round(float(p[i]), 4),
            }
            for i in urut
        ]

        hasil = {
            "makanan": p_makanan >= MIN_YAKIN_MAKANAN and kandidat[0]["keyakinan"] >= MIN_YAKIN_KANDIDAT,
            "keyakinan_makanan": round(p_makanan, 4),
            "kandidat_nama": kandidat,
            "tebakan_bukan_makanan": self.bukan_makanan[int(np.argmax(p[n:]))],
        }

        if kategori_klaim and hasil["makanan"]:
            cocok = [k for k in kandidat if k["kategori"] == kategori_klaim]
            hasil["kategori_cocok"] = bool(cocok)
            hasil["kategori_terlihat"] = kandidat[0]["kategori"]

        f = self.fitur_dino(img)
        f_arah = f / np.linalg.norm(f)
        hasil["sidik_fitur"] = [round(float(z), 5) for z in f_arah]

        if fitur_lama:
            sama = [float(np.dot(f_arah, np.array(g))) for g in fitur_lama]
            tertinggi = max(sama) if sama else 0.0
            hasil["kemiripan_tertinggi"] = round(tertinggi, 4)
            hasil["foto_daur_ulang"] = tertinggi >= MIRIP_SAMA

        # Pemeriksaan kerusakan hanya untuk apa yang pernah dilihat model: buah
        # utuh. Untuk masakan matang hasilnya akan karangan, jadi tidak dijawab.
        if self.kepala and hasil["makanan"] and kandidat[0]["kategori"] == "Buah & Sayur":
            z = float(np.dot(self.kepala["w"], f) + self.kepala["b"])
            peluang = 1 / (1 + np.exp(-z))
            ambang = self.kepala["meta"]["ambang_tolak"]
            hasil["kerusakan"] = {
                "diperiksa": True,
                "peluang_rusak": round(float(peluang), 4),
                "rusak": bool(peluang >= ambang),
                "ambang": ambang,
                "dasar": self.kepala["meta"]["sumber_data"],
            }
        else:
            hasil["kerusakan"] = {
                "diperiksa": False,
                "sebab": "Model kerusakan hanya dilatih pada foto buah utuh, bukan masakan matang."
                if self.kepala
                else "Model kerusakan belum dilatih.",
            }

        return hasil


class Penangan(BaseHTTPRequestHandler):
    otak: Otak = None

    def _balas(self, kode, isi):
        data = json.dumps(isi, ensure_ascii=False).encode("utf-8")
        self.send_response(kode)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/sehat":
            self._balas(200, {"ok": True, "kepala_kerusakan": self.otak.kepala is not None})
        else:
            self._balas(404, {"error": "rute tidak ada"})

    def do_POST(self):
        if self.path != "/analisa":
            return self._balas(404, {"error": "rute tidak ada"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            badan = json.loads(self.rfile.read(n))
            img = Image.open(io.BytesIO(bytes.fromhex(badan["foto_hex"]))).convert("RGB")
            self._balas(
                200,
                self.otak.analisa(
                    img,
                    kategori_klaim=badan.get("kategori"),
                    fitur_lama=badan.get("fitur_lama"),
                ),
            )
        except Exception as e:  # jangan sampai layanan mati gara-gara satu foto rusak
            self._balas(400, {"error": f"{type(e).__name__}: {e}"})

    def log_message(self, *a):  # senyapkan log per permintaan
        pass


def main():
    Penangan.otak = Otak()
    srv = HTTPServer(("127.0.0.1", PORT), Penangan)
    print(f"Layanan foto siap di http://127.0.0.1:{PORT}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("berhenti")
        sys.exit(0)


if __name__ == "__main__":
    main()
