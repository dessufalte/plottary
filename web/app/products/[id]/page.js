"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import { LencanaKelayakan } from "../../components/kartuProduk";
import { Memuat, Gagal } from "../../components/keadaan";
import { api, rupiah, sisaWaktu } from "@/lib/api";

export default function ProductDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [produk, setProduk] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      setProduk(await api.satuProduk(id));
    } catch (err) {
      setGalat(err.message);
    }
  }, [id]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-50">
      <header className="fixed left-0 top-0 z-10 w-full bg-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center px-4 py-4">
          <button onClick={() => router.back()} className="flex cursor-pointer items-center gap-4 text-gray-700 hover:text-gray-900">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Detail Produk</h1>
          </button>
        </div>
      </header>

      <main className="w-full max-w-4xl flex-1 px-4 pb-10 pt-20">
        {galat ? (
          <Gagal pesan={galat} onCoba={ambil} />
        ) : !produk ? (
          <Memuat />
        ) : (
          <div className="overflow-hidden rounded-lg bg-white shadow-xl">
            <div className="relative h-72 bg-gray-100">
              {produk.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto vendor dari URL bebas
                <img src={produk.foto_url} alt={produk.nama} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center text-gray-300">
                  <Icon icon="mdi:food-outline" width={64} />
                </div>
              )}
              <span className="absolute right-4 top-4 rounded-lg bg-primary px-2 py-1 text-sm font-bold text-white">
                -{produk.diskon_persen}%
              </span>
            </div>

            <div className="space-y-6 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-medium text-gray-900">{produk.nama}</h2>
                  <div className="mt-1 flex items-center gap-2 text-sm text-gray-500">
                    <Icon icon="mynaui:location" width={18} className="text-[#2E8B57]" />
                    <span>{produk.vendor_nama}</span>
                    {produk.vendor_rating && (
                      <>
                        <span>•</span>
                        <span className="flex items-center text-yellow-500">★ {produk.vendor_rating}</span>
                      </>
                    )}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-2 rounded-full bg-[#2E8B57] px-3 py-1 text-xs font-semibold text-white">
                  <Icon icon="mdi:ticket" width={16} />
                  {produk.kupon} Kupon
                </span>
              </div>

              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold text-[#2E8B57]">{rupiah(produk.harga_hemat)}</span>
                <span className="text-lg text-gray-400 line-through">{rupiah(produk.harga_normal)}</span>
              </div>

              <Link
                href={`/storeDetail/${produk.vendor_id}`}
                className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-linear-to-b from-[#2E8B57] to-[#A3D9B8] font-bold text-white">
                    {produk.vendor_nama?.[0]}
                  </div>
                  <div className="text-left">
                    <h3 className="font-medium text-gray-800">{produk.vendor_nama}</h3>
                    <span className="text-sm text-gray-500">Lihat detail toko</span>
                  </div>
                </div>
                <Icon icon="material-symbols:chevron-right-rounded" width={24} className="text-gray-400" />
              </Link>

              <div className="rounded-md border border-yellow-500 bg-yellow-100 p-3 text-sm font-medium text-yellow-800">
                Hemat {rupiah(produk.harga_normal - produk.harga_hemat)} dengan kupon ini
              </div>

              {/* Kelayakan: inti produk ini, jadi ditampilkan lengkap dengan dasarnya. */}
              <section className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-gray-800">Kelayakan Konsumsi</h3>
                  <LencanaKelayakan kelayakan={produk.kelayakan} />
                </div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-gray-500">Batas konsumsi</dt>
                    <dd className="font-medium text-gray-800">
                      {new Date(produk.kelayakan.batasKonsumsi).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Sisa waktu</dt>
                    <dd className="font-medium text-gray-800">{sisaWaktu(produk.kelayakan.sisaMenit)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Cara simpan</dt>
                    <dd className="font-medium capitalize text-gray-800">
                      {produk.mode_simpan}
                      {produk.suhu_c != null && ` (${produk.suhu_c} °C)`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Dimasak</dt>
                    <dd className="font-medium text-gray-800">
                      {new Date(produk.dimasak_pada).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                    </dd>
                  </div>
                </dl>
                {produk.kelayakan.peringatan.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-amber-700">
                    {produk.kelayakan.peringatan.map((p) => (
                      <li key={p.kode}>• {p.pesan}</li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="grid grid-cols-2 gap-4 rounded-lg bg-gray-100 p-4 text-sm text-gray-700">
                <div className="flex items-center gap-3">
                  <Icon icon="tabler:clock" width={22} />
                  <div>
                    <p className="font-medium">Jam Pickup</p>
                    <p>{produk.vendor_jam_buka || "Hubungi toko"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Icon icon="mynaui:location" width={22} className="text-[#2E8B57]" />
                  <div>
                    <p className="font-medium">Lokasi Pickup</p>
                    <p>{produk.vendor_alamat || produk.vendor_nama}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 font-semibold text-gray-800">Deskripsi</h3>
                <p className="mb-4 text-gray-600">{produk.deskripsi || "Vendor belum menulis deskripsi."}</p>
                <div className="rounded-md border border-yellow-500 bg-yellow-100 p-3 text-sm font-medium text-yellow-800">
                  Tersisa {produk.stok} porsi
                </div>
              </div>

              {produk.kelayakan.status === "tolak" ? (
                <p className="rounded-xl bg-red-50 p-4 text-center text-sm font-medium text-red-700">
                  Produk ini sudah lewat batas konsumsi dan tidak bisa dibeli.
                </p>
              ) : (
                <Link
                  href={`/checkout?productId=${produk.id}`}
                  className="block w-full rounded-xl bg-[#2E8B57] py-3 text-center text-lg font-bold text-white shadow-lg transition hover:bg-emerald-700"
                >
                  Beli dengan Kupon
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
