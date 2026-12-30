"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { LencanaKelayakan } from "../components/kartuProduk";
import { Memuat, Gagal } from "../components/keadaan";
import { api, rupiah, sisaWaktu, sesi } from "@/lib/api";

function Berhasil({ voucher, produk }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="p-6 text-center">
          <Icon icon="mdi:check-circle" width={48} className="mx-auto mb-4 text-[#2E8B57]" />
          <h2 className="mb-2 text-2xl font-bold text-gray-800">Pembelian Berhasil</h2>
          <p className="mb-6 text-sm text-gray-600">
            Kupon Anda sudah dipakai untuk membeli {produk.nama}.
          </p>

          <div className="mb-6 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
            <p className="text-xs text-gray-500">Kode Voucher</p>
            <p className="font-mono text-xl font-bold tracking-wider text-[#2E8B57]">{voucher.kode}</p>
            <p className="mt-1 text-xs text-gray-500">Tunjukkan kode ini ke vendor saat mengambil makanan.</p>
          </div>

          <div className="mb-6 rounded-lg border border-green-300 bg-green-100 p-4 text-left">
            <h3 className="mb-2 flex items-center gap-2 font-bold text-[#2E8B57]">
              <Icon icon="mdi:check-circle" width={20} />
              Langkah Selanjutnya
            </h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
              <li>Datang ke {produk.vendor_nama}{produk.vendor_alamat ? ` (${produk.vendor_alamat})` : ""}.</li>
              <li>Tunjukkan kode voucher di atas.</li>
              <li>Ambil makanan Anda dan nikmati.</li>
            </ol>
          </div>

          <div className="mb-6 rounded-lg border border-yellow-300 bg-yellow-100 p-4 text-left">
            <h3 className="mb-1 flex items-center gap-2 font-bold text-yellow-800">
              <Icon icon="tabler:clock" width={20} />
              Ambil sebelum{" "}
              {new Date(voucher.batas_pengambilan).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
            </h3>
            <p className="text-sm text-gray-700">
              Lewat batas itu makanan sudah tidak layak dikonsumsi dan voucher tidak bisa ditukar.
            </p>
          </div>

          <Link
            href={`/voucher/${voucher.kode}`}
            className="mb-2 block w-full rounded-xl bg-[#2E8B57] py-3 text-lg font-bold text-white shadow-lg transition hover:bg-emerald-700"
          >
            Lihat Voucher
          </Link>
          <Link href="/home" className="block w-full py-2 text-sm font-medium text-gray-600 hover:text-gray-800">
            Kembali ke Home
          </Link>
        </div>
      </div>
    </div>
  );
}

function Isi() {
  const router = useRouter();
  const productId = useSearchParams().get("productId");

  const [produk, setProduk] = useState(null);
  const [muatGalat, setMuatGalat] = useState("");
  const [email, setEmail] = useState(sesi.email());
  const [kodeKupon, setKodeKupon] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [voucher, setVoucher] = useState(null);

  useEffect(() => {
    if (!productId) {
      setMuatGalat("Tidak ada produk yang dipilih.");
      return;
    }
    api.satuProduk(productId).then(setProduk, (e) => setMuatGalat(e.message));
  }, [productId]);

  const bayar = async () => {
    setGalat("");
    setSibuk(true);
    try {
      const hasil = await api.pesan({
        product_id: productId,
        coupon_kode: kodeKupon.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
      });
      sesi.simpanEmail(email.trim().toLowerCase());
      setVoucher(hasil);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  if (muatGalat) return <Gagal pesan={muatGalat} onCoba={() => router.push("/home")} />;
  if (!produk) return <Memuat />;

  const hemat = produk.harga_normal - produk.harga_hemat;

  return (
    <>
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-4 pb-40">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-800">Ringkasan Pesanan</h2>
          <div className="flex items-center gap-3 border-b pb-4">
            {produk.foto_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto vendor dari URL bebas
              <img src={produk.foto_url} alt={produk.nama} className="h-16 w-16 rounded-lg object-cover" />
            ) : (
              <div className="grid h-16 w-16 place-items-center rounded-lg bg-gray-100 text-gray-300">
                <Icon icon="mdi:food-outline" width={28} />
              </div>
            )}
            <div className="flex-1">
              <p className="font-semibold text-gray-800">{produk.nama}</p>
              <p className="text-sm text-gray-500">{produk.vendor_nama}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#2E8B57] px-2 py-0.5 text-sm font-medium text-white">
                  {produk.kupon} Kupon
                </span>
                <span className="rounded-full border border-primary bg-white px-2 py-0.5 text-sm font-medium text-primary">
                  Hemat {produk.diskon_persen}%
                </span>
                <LencanaKelayakan kelayakan={produk.kelayakan} kecil />
              </div>
            </div>
            <div className="text-right">
              <p className="font-bold text-[#2E8B57]">{rupiah(produk.harga_hemat)}</p>
              <p className="text-sm text-gray-400 line-through">{rupiah(produk.harga_normal)}</p>
            </div>
          </div>
          <p className="pt-3 text-sm text-gray-600">
            Hemat {rupiah(hemat)} • ambil sebelum{" "}
            <strong>{sisaWaktu(produk.kelayakan.sisaMenit)}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-green-300 bg-green-100 p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#2E8B57]">
            <Icon icon="mdi:check-circle" width={20} />
            Cara Kerja Kupon
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
            <li>Masukkan email dan ID kupon yang Anda miliki</li>
            <li>Kupon dipotong sejumlah yang dibutuhkan produk ini</li>
            <li>Kode voucher langsung muncul di layar</li>
            <li>Tunjukkan kode voucher saat pengambilan di toko</li>
          </ul>
        </div>

        <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-gray-300 p-2 text-black placeholder-gray-400 focus:border-[#2E8B57]"
              placeholder="contoh@email.com"
            />
            <p className="mt-1 text-xs text-gray-500">Harus sama dengan email saat Anda membeli kupon</p>
          </div>

          <div>
            <label htmlFor="kupon" className="mb-1 block text-sm font-medium text-gray-700">
              ID Kupon <span className="text-red-500">*</span>
            </label>
            <input
              id="kupon"
              type="text"
              value={kodeKupon}
              onChange={(e) => setKodeKupon(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-gray-300 p-2 font-mono uppercase text-black placeholder-gray-400 focus:border-[#2E8B57]"
              placeholder="MAKMUR-XXXXXXXX"
            />
            <p className="mt-1 text-xs text-gray-500">
              Belum punya?{" "}
              <Link href="/buyCoupon" className="text-[#2E8B57] underline">
                Beli kupon dulu
              </Link>
            </p>
          </div>

          {galat && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <Icon icon="mdi:alert-circle-outline" width={18} className="mt-0.5 shrink-0" />
              {galat}
            </p>
          )}
        </div>
      </main>

      <footer className="fixed bottom-0 w-full border-t border-gray-200 bg-white p-4 shadow-2xl">
        <button
          onClick={bayar}
          disabled={sibuk || !email.trim() || !kodeKupon.trim() || produk.kelayakan.status === "tolak"}
          className="mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-xl bg-[#2E8B57] py-3 text-lg font-bold text-white shadow-lg transition hover:bg-emerald-700 disabled:bg-gray-400"
        >
          {sibuk ? <Icon icon="mdi:loading" width={22} className="animate-spin" /> : <Icon icon="icon-park-outline:tag" width={22} />}
          Beli dengan {produk.kupon} Kupon
        </button>
      </footer>

      {voucher && <Berhasil voucher={voucher} produk={produk} />}
    </>
  );
}

export default function CheckoutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="fixed left-0 top-0 z-10 w-full bg-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center px-4 py-4">
          <Link href="/home" className="flex items-center gap-4 text-gray-700 hover:text-gray-900">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Checkout Produk</h1>
          </Link>
        </div>
      </header>
      <div className="pt-16">
        <Suspense fallback={<Memuat />}>
          <Isi />
        </Suspense>
      </div>
    </div>
  );
}
