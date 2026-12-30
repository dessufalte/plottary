"use client";

import { useCallback, useEffect, useState } from "react";

import Sidebar from "../components/sideBar";
import SearchBar from "../components/searchBar";
import KartuProduk from "../components/kartuProduk";
import { Memuat, Gagal, Kosong } from "../components/keadaan";
import { api } from "@/lib/api";

const KATEGORI = ["Semua", "Siap Santap", "Roti & Kue", "Minuman", "Buah & Sayur", "Lainnya"];

export default function SearchPage() {
  const [cari, setCari] = useState("");
  const [kategori, setKategori] = useState("Semua");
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

  useEffect(() => {
    const t = setTimeout(ambil, cari ? 350 : 0);
    return () => clearTimeout(t);
  }, [ambil, cari]);

  return (
    <div className="bg-gray-50 md:ml-64">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-6 md:p-8">
        <header className="mb-8">
          <h2 className="text-2xl font-semibold text-gray-800">Cari Produk</h2>
          <p className="text-sm text-gray-500">Cari makanan atau toko favorit Anda</p>
        </header>

        <div className="mb-4">
          <SearchBar value={cari} onChange={setCari} />
        </div>

        <div className="mb-8 flex flex-wrap gap-2">
          {KATEGORI.map((k) => (
            <button
              key={k}
              onClick={() => setKategori(k)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                kategori === k ? "bg-[#2E8B57] text-white shadow-md" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <h3 className="mb-4 text-xl font-semibold text-gray-800">
          Hasil Pencarian
          {data && <span className="ml-3 text-sm font-normal text-gray-500">{data.jumlah} produk ditemukan</span>}
        </h3>

        {galat ? (
          <Gagal pesan={galat} onCoba={ambil} />
        ) : !data ? (
          <Memuat />
        ) : data.produk.length === 0 ? (
          <Kosong pesan={cari ? `Tidak ada hasil untuk "${cari}".` : "Belum ada produk pada kategori ini."} />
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
