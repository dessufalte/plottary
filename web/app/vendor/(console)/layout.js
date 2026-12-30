"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import { sesi } from "@/lib/api";

const MENU = [
  { href: "/vendor/dashboard", label: "Dashboard", icon: "mdi:view-dashboard-outline", judul: "Dashboard", desc: "Ringkasan penjualan dan performa toko" },
  { href: "/vendor/products", label: "Produk", icon: "mdi:package-variant-closed", judul: "Produk Saya", desc: "Kelola produk yang Anda jual" },
  { href: "/vendor/transactions", label: "Transaksi", icon: "mdi:cash-register", judul: "Transaksi", desc: "Validasi kode voucher pelanggan" },
  { href: "/vendor/reviews", label: "Ulasan", icon: "mdi:comment-text-outline", judul: "Ulasan", desc: "Lihat penilaian pelanggan" },
  { href: "/vendor/profile", label: "Profil Toko", icon: "mdi:store-outline", judul: "Profil Toko", desc: "Kelola informasi toko Anda" },
  { href: "/vendor/notifications", label: "Notifikasi", icon: "mdi:bell-outline", judul: "Notifikasi", desc: "Hal yang perlu ditindaklanjuti" },
];

export default function VendorLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [vendor, setVendor] = useState(null);

  // Penjaga sesi di sisi klien. Ini kenyamanan, bukan keamanan: yang benar-benar
  // menolak akses adalah API, yang memeriksa token di tiap permintaan.
  useEffect(() => {
    const v = sesi.vendor();
    if (!v) router.replace("/auth/login");
    else setVendor(v);
  }, [router]);

  const keluar = () => {
    sesi.keluar();
    router.replace("/auth/login");
  };

  const meta = MENU.find((m) => pathname?.startsWith(m.href)) ?? { judul: "Makmur Vendor", desc: "" };

  if (!vendor) {
    return (
      <div className="grid min-h-screen place-items-center text-gray-500">
        <Icon icon="mdi:loading" width={28} className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <aside className="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col overflow-y-auto border-r bg-white">
        <div className="flex items-center gap-2 px-6 pb-3 pt-5">
          <Image src="/images/logo.svg" alt="Makmur" width={28} height={28} priority />
          <div>
            <h1 className="font-semibold leading-tight text-emerald-700">Makmur</h1>
            <p className="text-xs text-gray-500">Vendor Portal</p>
          </div>
        </div>

        <div className="flex items-center gap-3 px-6 pb-4">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 font-medium text-emerald-700">
            {vendor.nama?.[0] ?? "?"}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-800">{vendor.nama}</p>
            <p className="truncate text-xs text-gray-500">{vendor.email}</p>
          </div>
        </div>

        <nav className="grow px-3 pb-2">
          {MENU.map((item) => {
            const aktif = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  aktif ? "bg-emerald-100 text-emerald-700" : "text-gray-600 hover:bg-gray-100 hover:text-emerald-700"
                }`}
              >
                <Icon icon={item.icon} width={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t bg-white px-6 py-4">
          <button
            onClick={keluar}
            className="flex w-full items-center gap-2 text-sm font-medium text-red-600 hover:text-red-700"
          >
            <Icon icon="mdi:logout" width={18} />
            Keluar
          </button>
          <p className="mt-2 text-xs text-gray-400">Makmur v1.0.0</p>
        </div>
      </aside>

      <main className="ml-64 flex min-h-screen flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 w-full items-center justify-between px-6">
            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-semibold text-gray-800">{meta.judul}</h2>
              {meta.desc && <p className="truncate text-sm text-gray-500">{meta.desc}</p>}
            </div>
            <Link
              href="/vendor/notifications"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100"
              aria-label="Notifikasi"
            >
              <Icon icon="mdi:bell-outline" width={20} />
            </Link>
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </main>
    </div>
  );
}
