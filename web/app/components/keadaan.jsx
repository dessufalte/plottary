"use client";

import { Icon } from "@iconify/react";

export function Memuat({ pesan = "Memuat..." }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-gray-500">
      <Icon icon="mdi:loading" width={22} className="animate-spin" />
      {pesan}
    </div>
  );
}

/** Kegagalan ditampilkan apa adanya, lengkap dengan tombol coba lagi. */
export function Gagal({ pesan, onCoba }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 text-center">
      <Icon icon="mdi:alert-circle-outline" width={32} className="mx-auto mb-2 text-red-500" />
      <p className="text-sm text-red-800">{pesan}</p>
      {onCoba && (
        <button
          onClick={onCoba}
          className="mt-4 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
        >
          Coba lagi
        </button>
      )}
    </div>
  );
}

export function Kosong({ pesan, ikon = "mdi:package-variant-remove" }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center text-gray-500">
      <Icon icon={ikon} width={36} className="mx-auto mb-2 text-gray-300" />
      {pesan}
    </div>
  );
}
