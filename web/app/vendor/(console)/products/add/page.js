"use client";

import Link from "next/link";
import { Icon } from "@iconify/react";

import FormProduk from "../formProduk";

export default function AddProductPage() {
  return (
    <div className="p-8">
      <div className="mb-6 flex items-center gap-3">
        <Link
          href="/vendor/products"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-black hover:bg-gray-100"
          title="Kembali"
        >
          <Icon icon="mdi:arrow-left" width={20} />
        </Link>
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Tambah Produk</h2>
          <p className="text-sm text-gray-500">Daftarkan surplus hari ini supaya tidak terbuang</p>
        </div>
      </div>

      <FormProduk />
    </div>
  );
}
