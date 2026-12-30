"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { api, rupiah } from "@/lib/api";

function KartuLangkah({ nomor, judul, deskripsi, gambar }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-gray-100 bg-white shadow-lg">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- ilustrasi statis di folder public */}
        <img src={gambar} alt="" className="h-48 w-full rounded-t-lg object-cover" />
        <div className="absolute left-2 top-2 grid h-12 w-12 place-items-center rounded-full bg-primary text-lg font-bold text-white">
          {nomor}
        </div>
      </div>
      <div className="p-4">
        <h3 className="text-lg font-semibold text-gray-800">{judul}</h3>
        <p className="mt-2 text-sm text-gray-600">{deskripsi}</p>
      </div>
    </div>
  );
}

function Keuntungan({ ikon, judul, deskripsi }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <Icon icon={ikon} width={40} className="shrink-0" />
      <div>
        <h4 className="font-semibold text-white">{judul}</h4>
        <p className="text-sm text-white/80">{deskripsi}</p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  // Angka di halaman ini diambil dari katalog yang sedang tayang, bukan dikarang.
  const [ringkas, setRingkas] = useState(null);

  useEffect(() => {
    api
      .produk()
      .then(({ produk, jumlah }) =>
        setRingkas({
          jumlah,
          hemat: produk.reduce((n, p) => n + (p.harga_normal - p.harga_hemat), 0),
          diskonTertinggi: produk.reduce((n, p) => Math.max(n, p.diskon_persen), 0),
          toko: new Set(produk.map((p) => p.vendor_nama)).size,
        }),
      )
      .catch(() => setRingkas(null));
  }, []);

  return (
    <div className="min-h-screen bg-[#F3F4F6] pb-16">
      <section className="container mx-auto px-4 py-12 md:py-16">
        <div className="flex flex-col items-center gap-8 md:flex-row">
          <div className="md:w-1/2">
            <div className="mb-8 flex w-fit items-center gap-3 rounded-full bg-[#A9F0C54D] px-6 py-3">
              <Icon icon="mdi:leaf" width={20} className="text-[#2E8B57]" />
              <p className="text-sm font-semibold text-[#2E8B57]">Selamat Datang di Makmur</p>
            </div>
            <h1 className="mb-4 text-4xl font-bold text-gray-900 md:text-5xl">Makanan layak, harga hemat</h1>
            <p className="mb-8 text-lg text-gray-600">
              Makmur menghubungkan Anda dengan surplus harian dari toko dan warung sekitar: masih layak konsumsi, dijual
              jauh lebih murah, dan <span className="text-primary">tidak jadi terbuang</span>.
            </p>
            <Link
              href="/home"
              className="flex w-72 items-center gap-2 rounded-lg bg-primary px-6 py-4 font-semibold text-white shadow-md transition hover:bg-green-700"
            >
              Mulai Belanja Sekarang
              <Icon icon="mdi:arrow-right" width={18} />
            </Link>
          </div>

          <div className="relative h-96 w-full overflow-hidden rounded-xl shadow-2xl md:w-1/2">
            {/* eslint-disable-next-line @next/next/no-img-element -- ilustrasi statis di folder public */}
            <img src="/images/heroImage.png" alt="Penjual melayani pelanggan" className="h-full w-full object-cover" />
            {ringkas?.diskonTertinggi > 0 && (
              <div className="absolute bottom-4 left-4 rounded-lg border border-gray-200 bg-white px-6 py-5 font-bold text-gray-700 shadow-xl">
                Hemat hingga
                <br />
                <span className="text-4xl text-primary">{ringkas.diskonTertinggi}%</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            { ikon: "mdi:food-outline", nilai: ringkas ? ringkas.jumlah : "–", label: "Produk tayang sekarang" },
            { ikon: "mdi:storefront-outline", nilai: ringkas ? ringkas.toko : "–", label: "Toko menawarkan surplus" },
            { ikon: "mdi:cash-multiple", nilai: ringkas ? rupiah(ringkas.hemat) : "–", label: "Total penghematan tersedia" },
          ].map((s) => (
            <div key={s.label} className="flex flex-col items-center justify-center rounded-xl border border-gray-100 bg-white/70 p-6 shadow-lg">
              <div className="mb-4 rounded-full bg-primary p-4 text-white">
                <Icon icon={s.ikon} width={32} />
              </div>
              <p className="mb-2 text-2xl font-bold text-primary">{s.nilai}</p>
              <p className="text-center text-sm text-gray-600">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container mx-auto px-4 py-12">
        <h2 className="mb-10 text-center text-3xl font-bold text-gray-900">Cara Kerja Makmur</h2>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <KartuLangkah
            nomor={1}
            judul="Pilih Produk"
            deskripsi="Telusuri surplus dari restoran, kafe dan toko roti. Tiap produk mencantumkan batas konsumsi dan cara simpannya."
            gambar="/images/pilihProduk.png"
          />
          <KartuLangkah
            nomor={2}
            judul="Beli Kupon"
            deskripsi="Beli paket kupon sekali, lalu belanjakan ke produk mana pun. ID kupon diikat ke email Anda."
            gambar="/images/beliKupon.png"
          />
          <KartuLangkah
            nomor={3}
            judul="Ambil & Nikmati"
            deskripsi="Tunjukkan kode voucher ke vendor sebelum batas waktunya, ambil makanan Anda, dan nikmati."
            gambar="/images/ambilNikmati.png"
          />
        </div>
      </section>

      <section className="mx-6 rounded-3xl bg-linear-to-l from-primary to-[#1A6D42] py-16 text-white md:mx-16 lg:mx-36">
        <div className="container mx-auto px-4">
          <h2 className="mb-10 text-center text-3xl font-medium">Mengapa Memilih Makmur?</h2>
          <div className="grid grid-cols-1 gap-x-12 md:grid-cols-2">
            <div>
              <Keuntungan
                ikon="tdeselect:money-filled"
                judul="Harga jauh lebih murah"
                deskripsi="Surplus dijual di bawah harga normal karena waktunya tinggal sedikit, bukan karena mutunya turun."
              />
              <Keuntungan
                ikon="ion:flash-sharp"
                judul="Cepat dan sederhana"
                deskripsi="Beli kupon, masukkan kode, tunjukkan voucher. Tidak perlu akun untuk pembeli."
              />
            </div>
            <div>
              <Keuntungan
                ikon="mingcute:earth-2-fill"
                judul="Mengurangi makanan terbuang"
                deskripsi="Setiap porsi yang terbeli di sini adalah porsi yang tidak berakhir di tempat sampah."
              />
              <Keuntungan
                ikon="mdi:shield-check-outline"
                judul="Kelayakan dinilai, bukan diklaim"
                deskripsi="Tiap produk dinilai dari waktu matang dan suhu simpan menurut Permenkes 2/2023 dan FDA Food Code, dan berhenti tayang sendiri saat lewat batas."
              />
            </div>
          </div>
        </div>
      </section>

      <section className="container mx-auto mt-16 rounded-2xl border-4 bg-white px-4 py-12 text-center md:py-20">
        <h2 className="mb-3 text-2xl font-bold text-gray-800">Siap Mulai Berbelanja?</h2>
        <p className="mb-6 text-lg text-gray-600">Lihat apa yang tersedia di sekitar Anda sekarang.</p>
        <Link
          href="/home"
          className="mx-auto flex w-72 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-4 font-semibold text-white shadow-md transition hover:bg-green-700"
        >
          Lihat Produk Tersedia
          <Icon icon="mdi:arrow-right" width={18} />
        </Link>
      </section>
    </div>
  );
}
