"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import FormProduk from "../../formProduk";
import { Memuat, Gagal } from "../../../../../components/keadaan";
import { api } from "@/lib/api";

export default function EditProductPage({ params }) {
  const { id } = use(params);
  const [produk, setProduk] = useState(null);
  const [galat, setGalat] = useState("");

  // Produk diambil dari daftar milik vendor, bukan dari katalog umum, supaya
  // produk yang sedang tidak layak pun tetap bisa diperbaiki.
  useEffect(() => {
    api.vendor
      .produk()
      .then(({ produk: daftar }) => {
        const p = daftar.find((x) => x.id === id);
        if (!p) setGalat("Produk tidak ditemukan di toko Anda.");
        else setProduk(p);
      })
      .catch((e) => setGalat(e.message));
  }, [id]);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="mb-6">
        <Link href="/vendor/products" className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-800">
          <Icon icon="mdi:arrow-left" width={18} />
          Kembali ke Daftar Produk
        </Link>
      </div>

      <h2 className="mb-1 text-xl font-semibold text-gray-800">Edit Produk</h2>
      <p className="mb-6 text-sm text-gray-500">Perbarui harga, stok dan kondisi penyimpanan</p>

      {galat ? <Gagal pesan={galat} /> : !produk ? <Memuat /> : <FormProduk awal={produk} produkId={id} />}
    </div>
  );
}
