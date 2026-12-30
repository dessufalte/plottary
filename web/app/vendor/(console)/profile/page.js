"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import { Memuat, Gagal } from "../../../components/keadaan";
import { api, sesi } from "@/lib/api";

const KOLOM = [
  { kunci: "alamat", label: "Alamat", ikon: "mdi:map-marker-outline", bantuan: "Alamat lengkap termasuk jalan, nomor dan kota", baris: 3 },
  { kunci: "jam_buka", label: "Jam Operasional", ikon: "mdi:clock-time-four-outline", bantuan: "Contoh: 08:00 - 20:00" },
  { kunci: "telepon", label: "Kontak", ikon: "mdi:phone-outline", bantuan: "Nomor yang bisa dihubungi pelanggan" },
];

// Didefinisikan di luar komponen halaman. Versi lama membuat komponen Modal
// di dalam render, yang membuat React membongkar-pasang isinya tiap ketikan
// (dan ditolak aturan react-hooks/static-components saat build).
function Modal({ judul, bantuan, baris, nilai, onUbah, onSimpan, onTutup, sibuk }) {
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onTutup} aria-hidden />
      <div className="absolute inset-0 grid place-items-center p-4">
        <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-800">{judul}</h3>
            <button onClick={onTutup} className="rounded-md p-2 text-gray-500 hover:bg-gray-100" aria-label="Tutup">
              <Icon icon="mdi:close" width={18} />
            </button>
          </div>
          <p className="mb-4 text-sm text-gray-500">{bantuan}</p>

          {baris ? (
            <textarea
              rows={baris}
              value={nilai}
              onChange={(e) => onUbah(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-200"
            />
          ) : (
            <input
              value={nilai}
              onChange={(e) => onUbah(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-200"
            />
          )}

          <div className="mt-4 flex items-center justify-between gap-3">
            <button onClick={onTutup} className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Batal
            </button>
            <button
              onClick={onSimpan}
              disabled={sibuk}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {sibuk && <Icon icon="mdi:loading" width={16} className="animate-spin" />}
              Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VendorProfilePage() {
  const router = useRouter();
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState("");
  const [sedangUbah, setSedangUbah] = useState(null); // kunci kolom
  const [draf, setDraf] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      setProfil(await api.vendor.profil());
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const buka = (kunci) => {
    setDraf(profil[kunci] ?? "");
    setSedangUbah(kunci);
  };

  const simpan = async () => {
    setSibuk(true);
    try {
      await api.vendor.ubahProfil({ [sedangUbah]: draf.trim() });
      setProfil((p) => ({ ...p, [sedangUbah]: draf.trim() }));
      setSedangUbah(null);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  const keluar = () => {
    sesi.keluar();
    router.replace("/auth/login");
  };

  if (galat && !profil) return <div className="p-8"><Gagal pesan={galat} onCoba={ambil} /></div>;
  if (!profil) return <Memuat />;

  const kolomAktif = KOLOM.find((k) => k.kunci === sedangUbah);

  return (
    <div className="p-8">
      <div className="mb-6 overflow-hidden rounded-3xl bg-linear-to-r from-emerald-700 to-emerald-400 p-8 text-white">
        <div className="flex items-center gap-6">
          <div className="grid h-24 w-24 place-items-center rounded-full bg-white/20 text-3xl font-semibold">
            {profil.nama[0]}
          </div>
          <div>
            <div className="text-lg font-semibold">{profil.nama}</div>
            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs">
              <Icon icon="mdi:store-outline" width={16} />
              {profil.kategori}
            </div>
            <div className="mt-2 text-sm opacity-90">{profil.email}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-semibold text-gray-800">Deskripsi Toko</div>
            <button onClick={() => buka("deskripsi")} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" title="Edit deskripsi">
              <Icon icon="mdi:pencil-outline" width={18} />
            </button>
          </div>
          <p className="text-sm text-gray-700">{profil.deskripsi || "Belum ada deskripsi."}</p>
        </div>

        <div className="rounded-2xl border bg-white p-3 shadow-sm">
          <div className="px-2 pb-2 pt-1 font-semibold text-gray-800">Informasi Toko</div>
          <div className="divide-y">
            {KOLOM.map((k) => (
              <button
                key={k.kunci}
                onClick={() => buka(k.kunci)}
                className="flex w-full items-center justify-between gap-4 px-3 py-4 text-left hover:bg-gray-50"
              >
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon icon={k.ikon} width={18} />
                  </span>
                  <div>
                    <div className="text-sm font-medium text-gray-800">{k.label}</div>
                    <div className="text-sm text-gray-600">{profil[k.kunci] || "Belum diisi"}</div>
                  </div>
                </div>
                <Icon icon="mdi:chevron-right" width={20} className="text-gray-400" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {galat && <p className="mt-4 text-sm text-red-600">{galat}</p>}

      <div className="mt-12">
        <button
          onClick={keluar}
          className="mx-auto block w-full max-w-3xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 hover:bg-red-100"
        >
          Keluar dari Akun Vendor
        </button>
      </div>

      {sedangUbah && (
        <Modal
          judul={sedangUbah === "deskripsi" ? "Edit Deskripsi Toko" : `Edit ${kolomAktif.label}`}
          bantuan={sedangUbah === "deskripsi" ? "Ceritakan toko Anda dalam satu dua kalimat" : kolomAktif.bantuan}
          baris={sedangUbah === "deskripsi" ? 4 : kolomAktif.baris}
          nilai={draf}
          onUbah={setDraf}
          onSimpan={simpan}
          onTutup={() => setSedangUbah(null)}
          sibuk={sibuk}
        />
      )}
    </div>
  );
}
