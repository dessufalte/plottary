"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Icon } from "@iconify/react";

import RoleTabs from "./RoleTabs";
import { api, sesi } from "@/lib/api";

export default function AuthForm({ mode = "login", defaultRole = "buyer" }) {
  const router = useRouter();
  const isSignup = mode === "signup";

  const [peran, setPeran] = useState(defaultRole);
  const [form, setForm] = useState({ nama: "", email: "", sandi: "" });
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const ubah = (e) => setForm((s) => ({ ...s, [e.target.name]: e.target.value }));

  // Pembeli tidak punya akun: kupon diikat ke alamat email saat membeli kupon.
  const masukPembeli = (e) => {
    e.preventDefault();
    router.replace("/home");
  };

  const kirimVendor = async (e) => {
    e.preventDefault();
    setGalat("");
    setSibuk(true);
    try {
      const hasil = isSignup
        ? await api.daftar({ nama: form.nama, email: form.email, sandi: form.sandi })
        : await api.masuk({ email: form.email, sandi: form.sandi });
      sesi.masuk(hasil.token, hasil.vendor);
      router.replace("/vendor/dashboard");
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  const kelasInput =
    "w-full rounded-xl border bg-gray-50 px-3 py-3 text-black placeholder-gray-500 outline-none focus:border-emerald-400 focus:bg-white";

  return (
    <div>
      <div className="mb-6 text-center">
        <Image src="/images/logo.svg" width={48} height={48} alt="Logo Makmur" className="mx-auto mb-3" />
        <h1 className="text-2xl font-semibold text-black">Makmur</h1>
        <p className="text-sm text-gray-600">Selamatkan makanan, hemat pengeluaran</p>
      </div>

      <div className="mb-5">
        <RoleTabs value={peran} onChange={setPeran} />
      </div>

      {peran === "buyer" ? (
        <form onSubmit={masukPembeli} className="space-y-4">
          <p className="rounded-xl bg-gray-50 p-3 text-center text-sm text-gray-600">
            Pembeli tidak perlu akun. Kupon dikirim ke email saat Anda membelinya.
          </p>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2E8B57] px-4 py-3 font-medium text-white hover:opacity-95"
          >
            Lanjut sebagai Pembeli
          </button>
        </form>
      ) : (
        <form onSubmit={kirimVendor} className="space-y-4">
          {isSignup && (
            <div className="space-y-1">
              <label htmlFor="nama" className="text-sm text-gray-700">
                Nama Vendor
              </label>
              <input
                id="nama"
                name="nama"
                value={form.nama}
                onChange={ubah}
                className={kelasInput}
                placeholder="Contoh: Warung Makmur"
                required
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="email" className="text-sm text-gray-700">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={ubah}
              className={kelasInput}
              placeholder="vendor@email.com"
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sandi" className="text-sm text-gray-700">
              Password
            </label>
            <input
              id="sandi"
              name="sandi"
              type="password"
              value={form.sandi}
              onChange={ubah}
              className={kelasInput}
              placeholder="minimal 8 karakter"
              minLength={8}
              required
            />
          </div>

          {galat && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <Icon icon="mdi:alert-circle-outline" width={18} className="mt-0.5 shrink-0" />
              {galat}
            </p>
          )}

          <button
            type="submit"
            disabled={sibuk}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2E8B57] px-4 py-3 font-medium text-white hover:opacity-95 disabled:opacity-60"
          >
            {sibuk && <Icon icon="mdi:loading" width={18} className="animate-spin" />}
            {isSignup ? "Daftar sebagai Vendor" : "Masuk sebagai Vendor"}
          </button>

          <div className="pt-2 text-center text-sm text-gray-600">
            {isSignup ? (
              <>
                Sudah punya akun?
                <a href="/auth/login" className="ml-1 font-medium text-[#2E8B57] hover:underline">
                  Masuk
                </a>
              </>
            ) : (
              <>
                Belum punya akun?
                <a href="/auth/signup" className="ml-1 font-medium text-[#2E8B57] hover:underline">
                  Daftar sekarang
                </a>
              </>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
