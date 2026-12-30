"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { Memuat, Gagal } from "../../../components/keadaan";
import { api, rupiah, sisaWaktu } from "@/lib/api";

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export default function DashboardVendor() {
  const [stat, setStat] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      setStat(await api.vendor.statistik());
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  if (galat) return <div className="p-8"><Gagal pesan={galat} onCoba={ambil} /></div>;
  if (!stat) return <Memuat />;

  const puncak = Math.max(1, ...stat.tren_7_hari.map((t) => t.terjual));

  return (
    <div className="p-8">
      <div className="mb-6 rounded-2xl bg-linear-to-r from-emerald-700 to-emerald-500 p-6 text-white">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm opacity-80">Total Pemasukan</p>
            <h3 className="mt-1 text-3xl font-semibold">{rupiah(stat.total_pemasukan)}</h3>
          </div>
          <Icon icon="mdi:cash-multiple" width={26} />
        </div>

        <div className="mt-4 rounded-xl bg-white/15 p-3">
          <p className="text-sm">Makanan Diselamatkan</p>
          <p className="text-2xl font-semibold">{stat.makanan_diselamatkan_kg} kg</p>
          <p className="mt-1 text-xs text-emerald-50">Dihitung dari berat porsi yang terjual lewat Makmur</p>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { icon: "mdi:package-variant", label: "Produk Aktif", val: stat.produk_aktif },
          { icon: "mdi:cart-check", label: "Produk Terjual", val: stat.produk_terjual },
          { icon: "mdi:cube-outline", label: "Sisa Stok", val: stat.sisa_stok },
          { icon: "mdi:account-outline", label: "Total Pembeli", val: stat.total_pembeli },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border bg-white p-4 text-center shadow-sm">
            <div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <Icon icon={s.icon} width={20} />
            </div>
            <h3 className="text-lg font-semibold text-black">{s.val}</h3>
            <p className="text-sm text-gray-600">{s.label}</p>
          </div>
        ))}
      </div>

      {stat.perlu_perhatian.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-amber-900">
            <Icon icon="mdi:alert-outline" width={20} />
            Perlu Perhatian ({stat.perlu_perhatian.length})
          </h3>
          <ul className="space-y-2">
            {stat.perlu_perhatian.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-xl bg-white p-3 text-sm">
                <div>
                  <span className="font-medium text-gray-800">{p.nama}</span>
                  <span className="ml-2 text-gray-500">{sisaWaktu(p.sisa_menit)}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.status === "tolak" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {p.status === "tolak" ? "Tidak layak" : "Segera habiskan"}
                  </span>
                  <Link href={`/vendor/products/${p.id}/edit`} className="text-emerald-700 underline">
                    Atur
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-6 rounded-2xl border bg-white p-5 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 font-semibold text-gray-800">
          <Icon icon="mdi:chart-line" width={20} className="text-emerald-600" />
          Tren Penjualan 7 Hari Terakhir
        </h3>
        {stat.tren_7_hari.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada penjualan minggu ini.</p>
        ) : (
          <div className="space-y-2">
            {stat.tren_7_hari.map((d) => (
              <div key={d.tanggal} className="flex items-center justify-between text-sm text-gray-500">
                <span className="w-10">{HARI[new Date(d.tanggal).getDay()]}</span>
                <div className="mx-2 h-2 flex-1 rounded-full bg-gray-100">
                  <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${(d.terjual / puncak) * 100}%` }} />
                </div>
                <span className="w-8 text-right text-gray-600">{d.terjual}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-4 font-semibold text-gray-800">Aksi Cepat</h3>
        <div className="grid grid-cols-2 gap-4">
          <Link
            href="/vendor/products/add"
            className="rounded-2xl border bg-white p-4 text-center shadow-sm transition hover:bg-gray-50"
          >
            <div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <Icon icon="mdi:package-variant-closed" width={20} />
            </div>
            <h4 className="font-medium text-gray-800">Tambah Produk</h4>
            <p className="text-sm text-gray-500">Daftarkan surplus hari ini</p>
          </Link>

          <Link
            href="/vendor/transactions"
            className="rounded-2xl border bg-white p-4 text-center shadow-sm transition hover:bg-gray-50"
          >
            <div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <Icon icon="mdi:ticket-confirmation-outline" width={20} />
            </div>
            <h4 className="font-medium text-gray-800">Validasi Voucher</h4>
            <p className="text-sm text-gray-500">Tukar kode pelanggan</p>
          </Link>
        </div>
      </div>
    </div>
  );
}
