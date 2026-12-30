"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import Sidebar from "../components/sideBar";
import SearchBar from "../components/searchBar";
import KartuProduk from "../components/kartuProduk";
import { Memuat, Gagal, Kosong } from "../components/keadaan";
import { api, rupiah } from "@/lib/api";

const KATEGORI = ["Semua", "Siap Santap", "Roti & Kue", "Minuman", "Buah & Sayur", "Lainnya"];

export default function HomePage() {
  const [kategori, setKategori] = useState("Semua");
  const [cari, setCari] = useState("");
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    setData(null);
    try {
      setData(await api.produk({ kategori, cari }));
    } catch (err) {
      setGalat(err.message);
    }
  }, [kategori, cari]);

  // Pencarian ditunda sebentar supaya tiap ketikan tidak jadi satu permintaan.
  useEffect(() => {
    const t = setTimeout(ambil, cari ? 350 : 0);
    return () => clearTimeout(t);
  }, [ambil, cari]);

  const hemat = data?.produk.reduce((n, p) => n + (p.harga_normal - p.harga_hemat), 0) ?? 0;

  return (
    <div className="bg-gray-50 md:ml-64">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-6 md:p-8">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-gray-800">Home</h2>
            <p className="text-sm text-gray-500">Temukan makanan hemat di sekitar Anda</p>
          </div>
        </header>

        <div className="mb-6">
          <SearchBar value={cari} onChange={setCari} />
        </div>

        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl bg-[#2E8B57] p-4 text-white shadow-lg lg:p-6">
          <div className="flex items-center gap-4">
            <div className="rounded-full bg-white/30 p-3">
              <Icon icon="lucide:ticket" width={24} />
            </div>
            <div>
              <h3 className="text-lg font-semibold">Beli Kupon Makmur</h3>
              <p className="text-sm opacity-90">Dapatkan kupon untuk membeli makanan hemat</p>
            </div>
          </div>
          <Link
            href="/buyCoupon"
            className="flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 font-semibold text-[#2E8B57] shadow-md transition hover:scale-105"
          >
            <Icon icon="ic:round-plus" width={20} />
            Beli Kupon
          </Link>
        </div>

        <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl bg-linear-to-t from-primary to-secondary p-6 pb-10 lg:col-span-2">
            <h3 className="mb-2 text-xl font-semibold text-black">Selamatkan Makanan Hari Ini</h3>
            <p className="text-sm text-gray-700">
              Setiap porsi yang Anda beli di sini adalah porsi yang tidak jadi terbuang.
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-2xl border border-gray-100 bg-white p-6 shadow-lg">
            <div className="mb-1 flex items-center gap-3 text-gray-500">
              <Icon icon="iconamoon:trend-up-light" width={24} className="text-emerald-500" />
              <span className="text-sm">Total Penghematan Tersedia</span>
            </div>
            <h4 className="text-3xl font-bold text-gray-800">{rupiah(hemat)}</h4>
            <p className="mt-2 text-xs text-[#2E8B57]">dari {data?.jumlah ?? 0} produk yang tayang sekarang</p>
          </div>
        </div>

        <div className="mb-6 flex space-x-3 overflow-x-auto pb-4">
          {KATEGORI.map((k) => (
            <button
              key={k}
              onClick={() => setKategori(k)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                kategori === k ? "bg-[#2E8B57] text-white shadow-md" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <h3 className="mb-4 text-xl font-semibold text-gray-800">
          Makanan Tersedia
          {data && <span className="ml-3 text-sm font-normal text-gray-500">{data.jumlah} produk ditemukan</span>}
        </h3>

        {galat ? (
          <Gagal pesan={galat} onCoba={ambil} />
        ) : !data ? (
          <Memuat />
        ) : data.produk.length === 0 ? (
          <Kosong pesan="Belum ada makanan yang cocok. Coba ubah kategori atau kata pencarian." />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.produk.map((p) => (
              <KartuProduk key={p.id} produk={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
