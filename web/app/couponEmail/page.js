"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { api, rupiah, sesi } from "@/lib/api";

function Isi() {
  const router = useRouter();
  const paketId = Number(useSearchParams().get("paket")) || 2;

  const [email, setEmail] = useState(sesi.email());
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState(null);

  const bayar = async () => {
    setGalat("");
    setSibuk(true);
    try {
      const kupon = await api.beliKupon(email.trim(), paketId);
      sesi.simpanEmail(email.trim());
      setHasil(kupon);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  if (hasil) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-xl border border-green-300 bg-white p-6 text-center shadow-sm">
          <Icon icon="mdi:check-circle" width={48} className="mx-auto mb-3 text-[#2E8B57]" />
          <h2 className="mb-2 text-2xl font-bold text-gray-800">Kupon Berhasil Dibeli</h2>
          <p className="mb-6 text-sm text-gray-600">
            {hasil.jumlah} kupon atas nama {email}. Simpan ID kupon ini untuk membeli makanan.
          </p>

          <div className="mb-6 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
            <p className="text-xs text-gray-500">ID Kupon</p>
            <p className="font-mono text-xl font-bold tracking-wider text-[#2E8B57]">{hasil.kode}</p>
            <button
              onClick={() => navigator.clipboard?.writeText(hasil.kode)}
              className="mt-2 text-xs text-gray-500 underline hover:text-gray-700"
            >
              Salin
            </button>
          </div>

          {hasil.simulasi_pembayaran && (
            <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-left text-xs text-amber-800">
              <strong>Catatan:</strong> pembayaran belum tersambung ke penyedia mana pun, jadi kupon ini terbit tanpa
              transaksi sungguhan. Untuk dipakai sungguhan, kupon harus diterbitkan dari notifikasi penyedia pembayaran.
            </p>
          )}

          <Link
            href="/home"
            className="block w-full rounded-xl bg-[#2E8B57] py-3 font-bold text-white transition hover:bg-emerald-700"
          >
            Mulai Belanja
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 p-6 md:p-8">
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-green-300 bg-linear-to-r from-secondary to-white p-4 text-black">
          <Icon icon="material-symbols:mail-outline" width={24} className="shrink-0 text-[#2E8B57]" />
          <div>
            <p className="mb-1 text-base font-semibold">Penting</p>
            <p className="text-sm">
              ID kupon diikat ke alamat email ini dan hanya bisa dipakai dari email yang sama. Pastikan alamatnya benar.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <label htmlFor="email" className="mb-2 block text-sm font-medium text-gray-700">
            Alamat Email <span className="text-red-500">*</span>
          </label>
          <input
            id="email"
            type="email"
            placeholder="contoh@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 transition focus:border-[#2E8B57] focus:ring-[#2E8B57]"
            required
          />
          {galat && <p className="mt-2 text-sm text-red-600">{galat}</p>}
        </div>
      </main>

      <footer className="sticky bottom-0 w-full border-t border-gray-200 bg-white p-4 shadow-2xl">
        <button
          onClick={bayar}
          disabled={!email.trim() || sibuk}
          className="mx-auto flex w-full max-w-2xl items-center justify-center gap-2 rounded-xl bg-[#2E8B57] py-3 text-lg font-bold text-white transition hover:bg-emerald-700 disabled:bg-gray-400"
        >
          {sibuk && <Icon icon="mdi:loading" width={20} className="animate-spin" />}
          Bayar Sekarang
        </button>
      </footer>
    </>
  );
}

export default function CouponEmailPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="w-full border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-4">
          <Link href="/buyCoupon" className="flex items-center gap-4 text-gray-700 hover:text-gray-900">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Konfirmasi Email</h1>
          </Link>
        </div>
      </header>
      {/* useSearchParams butuh Suspense saat halaman dirender di server. */}
      <Suspense fallback={<div className="p-8 text-center text-gray-500">Memuat...</div>}>
        <Isi />
      </Suspense>
    </div>
  );
}
