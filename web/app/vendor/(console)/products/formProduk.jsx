"use client";

// Satu form dipakai untuk tambah dan ubah produk. Dua halaman itu dulunya dua
// berkas yang hampir sama persis, dan hanya salah satunya yang pernah diperbaiki.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import { api, rupiah } from "@/lib/api";
import KameraProduk from "./kameraProduk";

const KATEGORI = ["Siap Santap", "Roti & Kue", "Minuman", "Buah & Sayur", "Lainnya"];

const MODE = [
  { nilai: "panas", label: "Panas (wadah pemanas)", bantuan: "Wajib di atas 60 °C", suhu: 65 },
  { nilai: "dingin", label: "Dingin (lemari pendingin)", bantuan: "Wajib 5 °C atau kurang", suhu: 4 },
  { nilai: "beku", label: "Beku (freezer)", bantuan: "Wajib -18 °C atau kurang", suhu: -18 },
  { nilai: "ruang", label: "Suhu ruang", bantuan: "Hanya boleh 4 jam sejak matang", suhu: 28 },
];

/** Waktu lokal dalam bentuk yang dipakai <input type="datetime-local">. */
function untukInput(iso) {
  const d = iso ? new Date(iso) : new Date();
  const offset = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export default function FormProduk({ awal, produkId }) {
  const router = useRouter();
  const ubahan = Boolean(produkId);

  const [form, setForm] = useState({
    nama: awal?.nama ?? "",
    kategori: awal?.kategori ?? "",
    deskripsi: awal?.deskripsi ?? "",
    harga_normal: awal?.harga_normal ? String(awal.harga_normal) : "",
    harga_hemat: awal?.harga_hemat ? String(awal.harga_hemat) : "",
    kupon: String(awal?.kupon ?? 1),
    stok: awal?.stok != null ? String(awal.stok) : "",
    berat_gram: awal?.berat_gram ? String(awal.berat_gram) : "",
    dimasak_pada: untukInput(awal?.dimasak_pada),
    mode_simpan: awal?.mode_simpan ?? "",
    suhu_c: awal?.suhu_c != null ? String(awal.suhu_c) : "",
    berkuah: Boolean(awal?.berkuah),
  });
  const [galat, setGalat] = useState("");
  const [rincian, setRincian] = useState([]);
  const [sibuk, setSibuk] = useState(false);
  const [saran, setSaran] = useState(null);
  const [foto, setFoto] = useState(null);

  const ubah = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((s) => {
      const baru = { ...s, [name]: type === "checkbox" ? checked : value };
      // Mengisi suhu khas saat cara simpan dipilih, supaya vendor tidak perlu
      // menebak dan tetap bisa menimpanya dengan hasil ukuran sendiri.
      if (name === "mode_simpan" && !s.suhu_c) {
        baru.suhu_c = String(MODE.find((m) => m.nilai === value)?.suhu ?? "");
      }
      return baru;
    });
  };

  const diskon = useMemo(() => {
    const n = Number(form.harga_normal);
    const h = Number(form.harga_hemat);
    if (!n || !h || h >= n) return null;
    return { persen: Math.round((1 - h / n) * 100), hemat: n - h };
  }, [form.harga_normal, form.harga_hemat]);

  const modeTerpilih = MODE.find((m) => m.nilai === form.mode_simpan);

  const kirim = async (e) => {
    e.preventDefault();
    setGalat("");
    setRincian([]);
    setSibuk(true);

    const muatan = {
      nama: form.nama,
      foto_id: foto?.foto_id,
      kategori: form.kategori,
      harga_normal: Number(form.harga_normal),
      harga_hemat: Number(form.harga_hemat),
      kupon: Number(form.kupon) || 1,
      stok: Number(form.stok),
      berat_gram: Number(form.berat_gram) || 0,
      dimasak_pada: new Date(form.dimasak_pada).toISOString(),
      mode_simpan: form.mode_simpan,
      suhu_c: form.suhu_c === "" ? null : Number(form.suhu_c),
      berkuah: form.berkuah,
    };

    try {
      const hasil = ubahan
        ? await api.vendor.ubahProduk(produkId, muatan)
        : await api.vendor.tambahProduk(muatan);
      if (hasil.kelayakan?.status === "tolak") {
        // Tersimpan, tapi pembeli tidak akan melihatnya. Vendor harus tahu kenapa.
        setGalat(
          "Produk tersimpan tapi dinilai tidak layak, jadi belum tayang: " +
            hasil.kelayakan.alasan.map((a) => a.pesan).join(" "),
        );
        setSibuk(false);
        return;
      }
      router.push("/vendor/products");
    } catch (err) {
      setGalat(err.message);
      setRincian(err.rincian ?? []);
      setSibuk(false);
    }
  };

  const mintaSaran = async () => {
    setSaran({ memuat: true });
    try {
      setSaran(await api.vendor.saranHarga(produkId));
    } catch (err) {
      setSaran({ galat: err.message });
    }
  };

  const kelasInput =
    "w-full rounded-xl border bg-gray-50 px-4 py-2.5 text-sm text-black outline-none ring-emerald-200 focus:bg-white focus:ring";

  return (
    <form onSubmit={kirim} className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-800">Informasi Produk</h3>

          <label htmlFor="kategori" className="mb-2 block text-sm font-medium text-gray-700">Kategori *</label>
          <select id="kategori" name="kategori" value={form.kategori} onChange={ubah} className={`mb-4 ${kelasInput}`} required>
            <option value="">Pilih kategori</option>
            {KATEGORI.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>

          {/* Nama tidak diketik vendor. Sistem mengusulkan dari foto, vendor
              memilih. Kalau tidak ada yang cocok, fotonya yang harus diulang --
              itulah yang membuat nama selalu menggambarkan produk aslinya. */}
          <fieldset className="mt-4">
            <legend className="mb-2 block text-sm font-medium text-gray-700">Nama Produk *</legend>
            {ubahan ? (
              <p className="rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-700">{form.nama}</p>
            ) : !foto ? (
              <p className="text-sm text-gray-500">Potret produknya dulu, nanti nama usulannya muncul di sini.</p>
            ) : (
              <div className="space-y-2">
                {(foto.kandidat_nama ?? []).map((k) => (
                  <label
                    key={k.nama}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
                      form.nama === k.nama ? "border-emerald-400 bg-emerald-50" : "bg-gray-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-gray-800">
                      <input
                        type="radio"
                        name="nama"
                        value={k.nama}
                        checked={form.nama === k.nama}
                        onChange={ubah}
                        className="h-4 w-4 text-emerald-600"
                        required
                      />
                      {k.nama}
                      <span className="text-xs text-gray-400">{k.kategori}</span>
                    </span>
                    <span className="text-xs text-gray-500">{Math.round(k.keyakinan * 100)}%</span>
                  </label>
                ))}
                <p className="text-xs text-gray-500">
                  Tidak ada yang cocok? Foto ulang dengan sudut atau pencahayaan lain.
                </p>
              </div>
            )}
          </fieldset>

          <p className="mt-4 text-xs text-gray-500">
            Deskripsi produk ditulis sistem dari waktu matang, suhu simpan dan hasil pemeriksaan foto, jadi tidak bisa
            diketik sendiri.
          </p>
        </section>

        {/* Bagian inilah yang menentukan apakah produk boleh tayang. */}
        <section className="rounded-2xl border-2 border-emerald-200 bg-white p-5 shadow-sm">
          <h3 className="mb-1 flex items-center gap-2 font-semibold text-gray-800">
            <Icon icon="mdi:thermometer-check" width={20} className="text-emerald-600" />
            Keamanan Pangan
          </h3>
          <p className="mb-4 text-xs text-gray-500">
            Dipakai menghitung batas konsumsi menurut Permenkes 2/2023 dan FDA Food Code 2022. Produk yang lewat batas
            otomatis berhenti tayang.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="dimasak_pada" className="mb-2 block text-sm font-medium text-gray-700">Waktu Matang *</label>
              <input id="dimasak_pada" type="datetime-local" name="dimasak_pada" value={form.dimasak_pada} onChange={ubah} className={kelasInput} required />
            </div>

            <div>
              <label htmlFor="mode_simpan" className="mb-2 block text-sm font-medium text-gray-700">Cara Simpan *</label>
              <select id="mode_simpan" name="mode_simpan" value={form.mode_simpan} onChange={ubah} className={kelasInput} required>
                <option value="">Pilih cara simpan</option>
                {MODE.map((m) => (
                  <option key={m.nilai} value={m.nilai}>{m.label}</option>
                ))}
              </select>
              {modeTerpilih && <p className="mt-1 text-xs text-emerald-700">{modeTerpilih.bantuan}</p>}
            </div>

            <div>
              <label htmlFor="suhu_c" className="mb-2 block text-sm font-medium text-gray-700">Suhu Terukur (°C)</label>
              <input id="suhu_c" type="number" step="0.1" name="suhu_c" value={form.suhu_c} onChange={ubah} className={kelasInput} placeholder="ukur dengan termometer" />
              <p className="mt-1 text-xs text-gray-500">Kosongkan kalau belum diukur. Produk tetap tayang dengan peringatan.</p>
            </div>

            <div className="flex items-center pt-7">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" name="berkuah" checked={form.berkuah} onChange={ubah} className="h-4 w-4 rounded border-gray-300 text-emerald-600" />
                Pangan berkuah
              </label>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-800">Harga & Stok</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="harga_normal" className="mb-2 block text-sm font-medium text-gray-700">Harga Normal *</label>
              <input id="harga_normal" type="number" min="1" name="harga_normal" value={form.harga_normal} onChange={ubah} className={kelasInput} placeholder="35000" required />
            </div>
            <div>
              <label htmlFor="harga_hemat" className="mb-2 block text-sm font-medium text-gray-700">Harga Hemat *</label>
              <input id="harga_hemat" type="number" min="1" name="harga_hemat" value={form.harga_hemat} onChange={ubah} className={kelasInput} placeholder="15000" required />
            </div>
            <div>
              <label htmlFor="stok" className="mb-2 block text-sm font-medium text-gray-700">Stok Tersedia *</label>
              <input id="stok" type="number" min="0" step="1" name="stok" value={form.stok} onChange={ubah} className={kelasInput} placeholder="8" required />
            </div>
            <div>
              <label htmlFor="kupon" className="mb-2 block text-sm font-medium text-gray-700">Kupon per Porsi *</label>
              <input id="kupon" type="number" min="1" max="10" step="1" name="kupon" value={form.kupon} onChange={ubah} className={kelasInput} required />
            </div>
            <div>
              <label htmlFor="berat_gram" className="mb-2 block text-sm font-medium text-gray-700">Berat per Porsi (gram)</label>
              <input id="berat_gram" type="number" min="0" step="1" name="berat_gram" value={form.berat_gram} onChange={ubah} className={kelasInput} placeholder="350" />
              <p className="mt-1 text-xs text-gray-500">Dipakai menghitung makanan yang diselamatkan.</p>
            </div>
          </div>

          {diskon && (
            <div className="mt-4 rounded-xl bg-gray-100 px-4 py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Hemat</span>
                <span className="font-medium text-emerald-700">{rupiah(diskon.hemat)}</span>
              </div>
              <div className="text-xs text-gray-500">Diskon {diskon.persen}%</div>
            </div>
          )}
        </section>

        {galat && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-medium">{galat}</p>
            {rincian.length > 1 && (
              <ul className="mt-2 list-disc pl-5">
                {rincian.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <aside className="space-y-6">
        {!ubahan && (
          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <h3 className="mb-1 font-semibold text-gray-800">Foto Produk *</h3>
            <p className="mb-3 text-xs text-gray-500">
              Pilih kategori dulu, lalu potret produknya. Nama produk diambil dari foto ini.
            </p>
            <KameraProduk
              kategori={form.kategori}
              hasil={foto}
              onFoto={(h) => {
                setFoto(h);
                // Nama dikosongkan: kandidatnya berubah mengikuti foto baru.
                setForm((f) => ({ ...f, nama: "" }));
              }}
              onBatal={() => {
                setFoto(null);
                setForm((f) => ({ ...f, nama: "" }));
              }}
            />
          </section>
        )}

        {ubahan && (
          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <h3 className="mb-1 flex items-center gap-2 font-semibold text-gray-800">
              <Icon icon="mdi:tag-search-outline" width={20} className="text-emerald-600" />
              Saran Harga
            </h3>
            <p className="mb-3 text-xs text-gray-500">Dari model permintaan di ml/, menimbang sisa waktu dan stok.</p>

            {!saran && (
              <button type="button" onClick={mintaSaran} className="w-full rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50">
                Hitung saran harga
              </button>
            )}
            {saran?.memuat && <p className="text-sm text-gray-500">Menghitung...</p>}
            {saran?.galat && <p className="text-sm text-red-600">{saran.galat}</p>}

            {saran?.saran && (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-xs text-emerald-700">Harga yang disarankan</p>
                  <p className="text-xl font-bold text-emerald-800">{rupiah(saran.saran.harga_hemat)}</p>
                  <p className="text-xs text-emerald-700">
                    diskon {saran.saran.diskon_persen}% • perkiraan {saran.saran.perkiraan_terjual} porsi terjual
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((s) => ({ ...s, harga_hemat: String(saran.saran.harga_hemat) }))}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Pakai harga ini
                </button>
                <p className="text-xs text-gray-500">{saran.catatan}</p>
              </div>
            )}
          </section>
        )}

        <section className="rounded-2xl border bg-yellow-50 p-5 text-sm text-yellow-800">
          <div className="mb-2 flex items-center gap-2">
            <Icon icon="mdi:lightbulb-on-outline" width={18} />
            <span className="font-semibold">Catatan Penting</span>
          </div>
          <ul className="ml-5 list-disc space-y-1">
            <li>Isi waktu matang sejujurnya; itu dasar batas konsumsi</li>
            <li>Ukur suhu penyimpanan dengan termometer</li>
            <li>Pangan berkuah wajib di atas 60 °C</li>
            <li>Buah potong dan salad wajib di lemari pendingin</li>
          </ul>
        </section>

        <div className="space-y-2">
          <button
            type="submit"
            disabled={sibuk}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {sibuk && <Icon icon="mdi:loading" width={16} className="animate-spin" />}
            {ubahan ? "Simpan Perubahan" : "Publish Produk"}
          </button>
          <Link
            href="/vendor/products"
            className="block w-full rounded-xl border bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Batal
          </Link>
        </div>
      </aside>
    </form>
  );
}
