"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import { Memuat, Gagal } from "../components/keadaan";
import { api, rupiah } from "@/lib/api";

const CATATAN_PAKET = {
  1: "Coba dulu paket hemat untuk 1 makanan",
  2: "Paket paling populer untuk berbagai pilihan",
  5: "Paket terbaik untuk penghematan maksimal",
};

export default function BuyCouponPage() {
  const router = useRouter();
  const [meta, setMeta] = useState(null);
  const [galat, setGalat] = useState("");
  const [dipilih, setDipilih] = useState(2);

  useEffect(() => {
    api.meta().then(setMeta, (e) => setGalat(e.message));
  }, []);

  const paket = meta?.paket_kupon.find((p) => p.id === dipilih) ?? meta?.paket_kupon[0];

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="fixed left-0 top-0 z-10 w-full bg-white shadow-sm">
        <div className="mx-auto flex max-w-2xl items-center px-4 py-4">
          <button onClick={() => router.back()} className="flex cursor-pointer items-center gap-4 text-gray-700 hover:text-gray-900">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Beli Kupon Makmur</h1>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl grow p-4 pt-20 md:p-8 md:pt-24">
        <p className="mb-6 text-gray-500">Pilih paket kupon untuk mulai hemat</p>

        <div className="mb-6 rounded-lg border border-secondary bg-linear-to-r from-secondary to-white p-4">
          <div className="mb-2 flex items-center gap-2 font-semibold text-[#2E8B57]">
            <Icon icon="mdi:information-outline" width={22} />
            Cara Kerja Kupon
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
            <li>Beli kupon sesuai kebutuhan Anda</li>
            <li>ID kupon ditampilkan dan dikirim ke email</li>
            <li>Gunakan kupon untuk membeli makanan hemat</li>
            <li>Tiap produk mencantumkan berapa kupon yang dibutuhkan</li>
          </ul>
        </div>

        {galat ? (
          <Gagal pesan={galat} onCoba={() => api.meta().then(setMeta, (e) => setGalat(e.message))} />
        ) : !meta ? (
          <Memuat />
        ) : (
          <>
            <h2 className="mb-3 text-lg font-semibold text-gray-800">Pilih Paket Kupon</h2>
            {meta.paket_kupon.map((p) => {
              const aktif = p.id === dipilih;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDipilih(p.id)}
                  aria-pressed={aktif}
                  className={`relative mb-4 w-full rounded-xl border-2 p-4 text-left transition-all ${
                    aktif ? "border-[#2E8B57] bg-[#f0fff4]" : "border-gray-200 hover:border-[#A9F0C5]"
                  }`}
                >
                  {p.id === 2 && (
                    <span className="absolute -top-3 left-4 flex items-center gap-1 rounded-full bg-[#2E8B57] px-3 py-1 text-xs font-bold text-white shadow-lg">
                      <Icon icon="mdi:star" width={14} />
                      Paling Populer
                    </span>
                  )}
                  <div className="mt-2 flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <Icon icon="mdi:ticket" width={24} className="text-[#2E8B57]" />
                      <div>
                        <h3 className="text-lg font-semibold text-gray-800">{p.judul}</h3>
                        <p className="text-sm text-gray-500">{CATATAN_PAKET[p.id] ?? ""}</p>
                      </div>
                    </div>
                    <span className="text-2xl font-bold text-gray-800">{rupiah(p.harga)}</span>
                  </div>
                  <div className="ml-9 mt-3 space-y-1 text-sm text-gray-600">
                    <p className="flex items-center gap-1">
                      <Icon icon="material-symbols:check-rounded" width={18} className="text-[#2E8B57]" />
                      Berlaku 30 hari
                    </p>
                    <p className="flex items-center gap-1">
                      <Icon icon="material-symbols:check-rounded" width={18} className="text-[#2E8B57]" />
                      Bisa dipakai di semua toko Makmur
                    </p>
                  </div>
                </button>
              );
            })}
          </>
        )}
      </main>

      {paket && (
        <footer className="sticky bottom-0 w-full border-t border-gray-200 bg-white p-4 shadow-2xl">
          <div className="mx-auto flex max-w-2xl flex-col">
            <div className="mb-2 flex justify-between text-sm text-gray-600">
              <span>Total Pembayaran</span>
              <span className="text-lg font-bold text-[#2E8B57]">{rupiah(paket.harga)}</span>
            </div>
            <button
              onClick={() => router.push(`/couponEmail?paket=${paket.id}`)}
              className="w-full rounded-xl bg-[#2E8B57] py-3 text-lg font-bold text-white shadow-md transition hover:bg-emerald-700"
            >
              Lanjut Pembayaran
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
