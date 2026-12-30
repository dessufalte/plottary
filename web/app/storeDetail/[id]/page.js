"use client";

import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";

import KartuProduk from "../../components/kartuProduk";
import { Memuat, Gagal, Kosong } from "../../components/keadaan";
import { api } from "@/lib/api";

function KartuStat({ ikon, judul, nilai, warna = "text-gray-600" }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-gray-100 bg-white p-4 shadow-lg">
      <div className={`mb-2 flex items-center gap-2 text-sm font-semibold ${warna}`}>
        <Icon icon={ikon} width={20} />
        <span>{judul}</span>
      </div>
      <p className="text-3xl font-bold text-gray-800">{nilai}</p>
    </div>
  );
}

export default function StoreDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [toko, setToko] = useState(null);
  const [ulasan, setUlasan] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      const [t, u] = await Promise.all([api.toko(id), api.ulasan({ vendorId: id })]);
      setToko(t);
      setUlasan(u);
    } catch (err) {
      setGalat(err.message);
    }
  }, [id]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const info = toko
    ? [
        { ikon: "mdi:map-marker-outline", label: "Alamat", nilai: toko.alamat || "Belum diisi" },
        { ikon: "mdi:clock-time-four-outline", label: "Jam Operasional", nilai: toko.jam_buka || "Belum diisi" },
        { ikon: "mdi:phone-outline", label: "Kontak", nilai: toko.telepon || "Belum diisi" },
      ]
    : [];

  return (
    <div className="min-h-screen bg-gray-50 antialiased">
      <header className="fixed left-0 top-0 z-10 w-full border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center px-4 py-4">
          <button onClick={() => router.back()} className="flex cursor-pointer items-center gap-3 text-gray-600 hover:text-gray-800">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Detail Toko</h1>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-12 pt-20">
        {galat ? (
          <Gagal pesan={galat} onCoba={ambil} />
        ) : !toko ? (
          <Memuat />
        ) : (
          <>
            <section className="mb-8 rounded-xl border border-gray-100 bg-white p-6 shadow-lg">
              <div className="mb-4 flex items-start gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-linear-to-b from-primary to-secondary text-3xl font-bold text-white">
                  {toko.nama[0]}
                </div>
                <div className="flex-1">
                  <h2 className="text-2xl font-bold text-gray-800">{toko.nama}</h2>
                  <span className="mt-1 inline-block rounded-full bg-primary px-2 py-0.5 text-sm font-medium text-white">
                    {toko.kategori}
                  </span>
                  <div className="mt-2 flex items-center gap-1 text-sm text-gray-600">
                    <Icon icon="mdi:star" width={16} className="text-yellow-400" />
                    <span>{toko.rating ?? "Belum ada"}</span>
                    {toko.jumlah_ulasan > 0 && <span className="text-gray-400">({toko.jumlah_ulasan} ulasan)</span>}
                  </div>
                </div>
              </div>
              <p className="leading-relaxed text-gray-600">{toko.deskripsi || "Toko ini belum menulis deskripsi."}</p>
            </section>

            <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <KartuStat ikon="mdi:package-variant" judul="Produk Aktif" nilai={toko.produk.length} />
              <KartuStat ikon="mdi:cart-check" judul="Terjual Hari Ini" nilai={toko.terjual_hari_ini} warna="text-primary" />
              <KartuStat ikon="mdi:star-outline" judul="Ulasan" nilai={toko.jumlah_ulasan} warna="text-yellow-500" />
            </section>

            <section className="mb-8 rounded-xl border border-gray-100 bg-white p-6 shadow-lg">
              <h2 className="mb-4 text-xl font-medium text-gray-800">Informasi Toko</h2>
              <div className="space-y-4">
                {info.map((i) => (
                  <div key={i.label} className="flex items-start gap-3">
                    <Icon icon={i.ikon} width={20} className="mt-1 shrink-0 text-emerald-600" />
                    <div>
                      <p className="text-sm text-gray-500">{i.label}</p>
                      <p className="font-medium text-gray-800">{i.nilai}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="mb-8">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-800">Produk dari {toko.nama}</h2>
                <span className="text-sm text-gray-500">{toko.produk.length} produk</span>
              </div>
              {toko.produk.length === 0 ? (
                <Kosong pesan="Toko ini sedang tidak menjual produk surplus." />
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {toko.produk.map((p) => (
                    <KartuProduk key={p.id} produk={{ ...p, vendor_nama: toko.nama, vendor_rating: toko.rating }} />
                  ))}
                </div>
              )}
            </section>

            {ulasan?.ulasan.length > 0 && (
              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">Ulasan Pembeli</h2>
                <div className="space-y-4">
                  {ulasan.ulasan.map((u) => (
                    <div key={u.id} className="rounded-2xl border bg-white p-5 shadow-sm">
                      <div className="mb-2 flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 font-medium text-emerald-700">
                            {u.nama[0]}
                          </div>
                          <div>
                            <div className="font-medium text-gray-800">{u.nama}</div>
                            <div className="flex gap-0.5">
                              {Array.from({ length: 5 }, (_, i) => (
                                <Icon
                                  key={i}
                                  icon={i < u.bintang ? "mdi:star" : "mdi:star-outline"}
                                  width={16}
                                  className="text-amber-400"
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-gray-500">
                          {new Date(u.dibuat_pada).toLocaleDateString("id-ID")}
                        </span>
                      </div>
                      {u.isi && <p className="text-sm text-gray-700">{u.isi}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
