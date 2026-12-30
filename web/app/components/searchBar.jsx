"use client";

import { Icon } from "@iconify/react";

export default function SearchBar({ value, onChange, placeholder = "Cari makanan atau toko..." }) {
  return (
    <div className="flex w-full items-center gap-2 rounded-xl bg-white p-3 shadow-sm ring-1 ring-gray-200">
      <Icon icon="material-symbols:search-rounded" width={24} className="text-gray-500" />
      <label htmlFor="cari" className="sr-only">
        {placeholder}
      </label>
      <input
        id="cari"
        type="search"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent text-gray-700 focus:outline-none"
      />
    </div>
  );
}
