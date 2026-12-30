"use client";

// Satu-satunya tempat pembeli bisa menilai. API hanya menerima ulasan dari
// voucher yang sudah ditukar, jadi form-nya baru muncul setelah makanan diambil.

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { Memuat, Gagal } from "../../components/keadaan";
import { api, rupiah } from "@/lib/api";
import { FormLapor, RantaiVoucher } from "./lapor";

const ASPEK = [
  ["rasa", "Rasa"],
  ["kebersihan", "Kebersihan"],
  ["kesegaran", "Kesegaran"],
];

function PilihBintang({ nilai, onUbah, label }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-700">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => onUbah(b)}
            aria-label={`${label} ${b} dari 5`}
            className="p-0.5"
          >
            <Icon icon={b <= nilai ? "mdi:star" : "mdi:star-outline"} width={24} className="text-amber-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function VoucherPage({ params }) {
  const { kode } = use(params);

  const [voucher, setVoucher] = useState(null);
  const [galat, setGalat] = useState("");
  const [form, setForm] = useState({ nama: "", bintang: 5, rasa: 0, kebersihan: 0, kesegaran: 0, isi: "" });
  const [kirimGalat, setKirimGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [terkirim, setTerkirim] = useState(false);

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      setVoucher(await api.voucher(kode));
    } catch (err) {
      setGalat(err.message);
    }
  }, [kode]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const kirim = async (e) => {
    e.preventDefault();
    setKirimGalat("");
    setSibuk(true);
    try {
      await api.kirimUlasan({
        order_kode: kode,
        nama: form.nama.trim() || "Pembeli",
        bintang: form.bintang,
        rasa: form.rasa || null,
        kebersihan: form.kebersihan || null,
        kesegaran: form.kesegaran || null,
        isi: form.isi.trim(),
      });
      setTerkirim(true);
    } catch (err) {
      setKirimGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-4">
          <Link href="/home" className="flex items-center gap-4 text-gray-700 hover:text-gray-900">
            <Icon icon="mdi:arrow-left" width={24} />
            <h1 className="text-lg font-medium">Voucher Saya</h1>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 p-4 md:p-8">
        {galat ? (
          <Gagal pesan={galat} onCoba={ambil} />
        ) : !voucher ? (
          <Memuat />
        ) : (
          <>
            <section className="rounded-2xl border bg-white p-6 shadow-sm">
              <div className="mb-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4 text-center">
                <p className="text-xs text-gray-500">Kode Voucher</p>
                <p className="font-mono text-2xl font-bold tracking-wider text-[#2E8B57]">{voucher.kode}</p>
              </div>

              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-gray-500">Produk</dt>
                  <dd className="font-medium text-gray-800">{voucher.produk}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Toko</dt>
                  <dd className="font-medium text-gray-800">{voucher.vendor_nama}</dd>
                </div>
                {voucher.vendor_alamat && (
                  <div className="flex justify-between gap-6">
                    <dt className="shrink-0 text-gray-500">Alamat</dt>
                    <dd className="text-right text-gray-700">{voucher.vendor_alamat}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-gray-500">Nilai</dt>
                  <dd className="font-medium text-gray-800">{rupiah(voucher.harga_hemat)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Status</dt>
                  <dd>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        voucher.status === "ditukar"
                          ? "bg-emerald-100 text-emerald-700"
                          : voucher.status === "kedaluwarsa"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {voucher.status === "ditukar"
                        ? "Sudah diambil"
                        : voucher.status === "kedaluwarsa"
                          ? "Kedaluwarsa"
                          : "Belum diambil"}
                    </span>
                  </dd>
                </div>
              </dl>
            </section>

            {voucher.status === "aktif" && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Tunjukkan kode ini ke {voucher.vendor_nama} untuk mengambil makanan Anda. Ulasan bisa ditulis setelah
                makanan diambil.
              </p>
            )}

            {voucher.status === "ditukar" && (voucher.sudah_diulas || terkirim) && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                Terima kasih, ulasan Anda untuk voucher ini sudah tercatat.
              </p>
            )}

            {voucher.status === "ditukar" && !voucher.sudah_diulas && !terkirim && (
              <form onSubmit={kirim} className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
                <h2 className="font-semibold text-gray-800">Beri Ulasan</h2>

                <div>
                  <label htmlFor="nama" className="mb-1 block text-sm font-medium text-gray-700">
                    Nama Tampilan
                  </label>
                  <input
                    id="nama"
                    value={form.nama}
                    onChange={(e) => setForm((s) => ({ ...s, nama: e.target.value }))}
                    placeholder="Pembeli"
                    className="w-full rounded-lg border border-gray-300 p-2 text-sm text-black"
                  />
                </div>

                <div className="space-y-2 rounded-xl bg-gray-50 p-4">
                  <PilihBintang label="Penilaian keseluruhan" nilai={form.bintang} onUbah={(v) => setForm((s) => ({ ...s, bintang: v }))} />
                  {ASPEK.map(([kunci, label]) => (
                    <PilihBintang
                      key={kunci}
                      label={label}
                      nilai={form[kunci]}
                      onUbah={(v) => setForm((s) => ({ ...s, [kunci]: v }))}
                    />
                  ))}
                  <p className="pt-1 text-xs text-gray-500">Rasa, kebersihan dan kesegaran boleh dilewati.</p>
                </div>

                <div>
                  <label htmlFor="isi" className="mb-1 block text-sm font-medium text-gray-700">
                    Catatan
                  </label>
                  <textarea
                    id="isi"
                    rows={3}
                    value={form.isi}
                    onChange={(e) => setForm((s) => ({ ...s, isi: e.target.value }))}
                    placeholder="Bagaimana kondisi makanannya saat diambil?"
                    className="w-full rounded-lg border border-gray-300 p-2 text-sm text-black"
                  />
                </div>

                {kirimGalat && <p className="text-sm text-red-600">{kirimGalat}</p>}

                <button
                  type="submit"
                  disabled={sibuk}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2E8B57] py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {sibuk && <Icon icon="mdi:loading" width={18} className="animate-spin" />}
                  Kirim Ulasan
                </button>
              </form>
            )}
            <RantaiVoucher rantai={voucher.rantai} />

            {voucher.status !== "aktif" && (
              <FormLapor
                kode={kode}
                email={voucher.email}
                sudahDilaporkan={voucher.sudah_dilaporkan}
                onSelesai={ambil}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
