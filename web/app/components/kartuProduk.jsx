"use client";

import Link from "next/link";
import { Icon } from "@iconify/react";
import { rupiah, sisaWaktu, GAYA_STATUS } from "@/lib/api";

/** Lencana kelayakan. Satu-satunya tempat status pangan digambar. */
export function LencanaKelayakan({ kelayakan, kecil = false }) {
  const gaya = GAYA_STATUS[kelayakan?.status] ?? GAYA_STATUS.tolak;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border font-medium ${gaya.kelas} ${
        kecil ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm"
      }`}
      title={kelayakan?.alasan?.map((a) => a.pesan).join(" ") || undefined}
    >
      <Icon icon={kelayakan?.status === "layak" ? "mdi:check-circle-outline" : "mdi:clock-alert-outline"} width={14} />
      {gaya.label}
    </span>
  );
}

export default function KartuProduk({ produk }) {
  const gambar = produk.foto_url || "";

  return (
    <Link
      href={`/products/${produk.id}`}
      className="flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-md transition hover:shadow-lg"
    >
      <div className="relative h-40 bg-gray-100">
        {gambar ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto vendor berasal dari URL bebas, bukan domain tetap
          <img src={gambar} alt={produk.nama} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full w-full place-items-center text-gray-300">
            <Icon icon="mdi:food-outline" width={48} />
          </div>
        )}
        <div className="absolute right-0 top-0 rounded-bl-lg bg-[#2E8B57] px-2 py-1 text-xs font-semibold text-white">
          -{produk.diskon_persen}%
        </div>
        <div className="absolute left-0 top-0 flex items-center gap-1 rounded-br-lg bg-gray-900/60 px-2 py-1 text-xs font-medium text-white">
          <Icon icon="mdi:clock-time-four" width={12} />
          {sisaWaktu(produk.kelayakan?.sisaMenit)}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-center gap-1 text-sm text-gray-500">
          <Icon icon="mynaui:location" width={16} />
          <span className="truncate">{produk.vendor_nama}</span>
          {produk.vendor_rating ? (
            <>
              <Icon icon="mdi:star" width={14} className="ml-1 text-yellow-500" />
              {produk.vendor_rating}
            </>
          ) : null}
        </div>

        <h3 className="mb-2 line-clamp-2 font-semibold text-gray-800">{produk.nama}</h3>

        <div className="mb-2 flex items-baseline gap-2">
          <span className="font-bold text-[#2E8B57]">{rupiah(produk.harga_hemat)}</span>
          <span className="text-sm text-gray-400 line-through">{rupiah(produk.harga_normal)}</span>
        </div>

        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
            <Icon icon="mdi:ticket-percent-outline" width={14} />
            {produk.kupon} kupon
          </span>
          <LencanaKelayakan kelayakan={produk.kelayakan} kecil />
        </div>

        <p className="mt-2 text-xs text-gray-600">Stok: {produk.stok} tersisa</p>
      </div>
    </Link>
  );
}
