"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { LencanaKelayakan } from "../../../components/kartuProduk";
import { Memuat, Gagal, Kosong } from "../../../components/keadaan";
import { api, rupiah, sisaWaktu } from "@/lib/api";

export default function ProductsPage() {
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState("");
  const [akanHapus, setAkanHapus] = useState(null);
  const [sibuk, setSibuk] = useState(false);

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      const { produk } = await api.vendor.produk();
      setDaftar(produk);
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const hapus = async () => {
    setSibuk(true);
    try {
      await api.vendor.hapusProduk(akanHapus.id);
      setAkanHapus(null);
      await ambil();
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  const aktif = daftar?.filter((p) => p.aktif) ?? [];

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <p className="text-sm text-gray-500">{daftar ? `${aktif.length} produk aktif` : " "}</p>
        <Link
          href="/vendor/products/add"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
        >
          <Icon icon="mdi:plus" width={18} />
          Tambah Produk
        </Link>
      </div>

      {galat ? (
        <Gagal pesan={galat} onCoba={ambil} />
      ) : !daftar ? (
        <Memuat />
      ) : aktif.length === 0 ? (
        <Kosong pesan="Belum ada produk. Tambahkan surplus hari ini supaya tidak terbuang." />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {aktif.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-md">
              <div className="flex gap-4 p-5">
                <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                  {p.foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto vendor dari URL bebas
                    <img src={p.foto_url} alt={p.nama} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-gray-300">
                      <Icon icon="mdi:food-outline" width={28} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate font-semibold text-gray-800">{p.nama}</h3>
                    <LencanaKelayakan kelayakan={p.kelayakan} kecil />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{p.kategori}</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-700">{rupiah(p.harga_hemat)}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                    <span>Stok: {p.stok}</span>
                    <span className="flex items-center gap-1">
                      <Icon icon="mdi:clock-outline" width={14} />
                      {sisaWaktu(p.kelayakan.sisaMenit)}
                    </span>
                    <span className="flex items-center gap-1 capitalize">
                      <Icon icon="mdi:thermometer" width={14} />
                      {p.mode_simpan}
                      {p.suhu_c != null && ` ${p.suhu_c}°`}
                    </span>
                  </div>
                </div>
              </div>

              {p.kelayakan.status === "tolak" && (
                <div className="border-t border-red-100 bg-red-50 px-5 py-2 text-xs text-red-700">
                  Tidak tayang: {p.kelayakan.alasan.map((a) => a.pesan).join(" ")}
                </div>
              )}

              <div className="flex items-center gap-2 border-t bg-gray-50 px-5 py-3">
                <Link
                  href={`/vendor/products/${p.id}/edit`}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
                >
                  <Icon icon="mdi:pencil-outline" width={16} />
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setAkanHapus(p)}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <Icon icon="mdi:trash-can-outline" width={16} />
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {akanHapus && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAkanHapus(null)} />
          <div className="absolute left-1/2 top-1/2 w-[min(560px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-2xl">
            <div className="px-6 pt-6">
              <div className="mb-3 flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-red-100 text-red-600">
                  <Icon icon="mdi:alert-circle-outline" width={18} />
                </span>
                <h3 className="text-lg font-semibold text-gray-800">Hapus produk ini?</h3>
              </div>

              <div className="mt-4 rounded-xl border bg-gray-50 p-3">
                <p className="truncate text-sm font-medium text-gray-800">{akanHapus.nama}</p>
                <p className="text-xs text-gray-500">
                  {akanHapus.kategori} • {rupiah(akanHapus.harga_hemat)} • stok {akanHapus.stok}
                </p>
              </div>

              <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                <p className="mb-1 font-semibold">Yang terjadi:</p>
                <ul className="ml-5 list-disc space-y-1">
                  <li>Produk berhenti tayang di katalog</li>
                  <li>Riwayat penjualan tetap tersimpan</li>
                  <li>Voucher yang sudah dibeli tetap bisa ditukar</li>
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4">
              <button
                onClick={() => setAkanHapus(null)}
                className="rounded-xl border bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={hapus}
                disabled={sibuk}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {sibuk && <Icon icon="mdi:loading" width={16} className="animate-spin" />}
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
