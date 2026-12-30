"use client";

// Form laporan pembeli, dan tampilan rantai voucher.
//
// Hanya pembeli yang benar-benar menukar voucher ini yang bisa melapor, satu
// laporan per voucher. Vendor melihat isi laporannya tapi tidak melihat email
// pelapor, supaya pembeli tidak sungkan melapor.

import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";

import { api } from "@/lib/api";

export function FormLapor({ kode, email, sudahDilaporkan, onSelesai }) {
  const [buka, setBuka] = useState(false);
  const [sebabTersedia, setSebabTersedia] = useState([]);
  const [sebab, setSebab] = useState("");
  const [isi, setIsi] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    if (!buka || sebabTersedia.length) return;
    api
      .sebabLapor()
      .then((j) => setSebabTersedia(j.sebab ?? []))
      .catch((err) => setGalat(err.message));
  }, [buka, sebabTersedia.length]);

  if (sudahDilaporkan) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <p className="font-medium">Laporan Anda sudah masuk.</p>
        <p className="mt-1 text-xs">
          Produk berhenti tayang kalau ada beberapa pembeli berbeda yang melaporkannya, atau satu laporan tanda
          kerusakan. Vendor diberi tahu tanpa melihat email Anda.
        </p>
      </section>
    );
  }

  if (!buka) {
    return (
      <button
        type="button"
        onClick={() => setBuka(true)}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white py-3 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        <Icon icon="mdi:flag-outline" width={18} />
        Laporkan produk ini
      </button>
    );
  }

  const kirim = async (e) => {
    e.preventDefault();
    setGalat("");
    setSibuk(true);
    try {
      await api.lapor({ order_kode: kode, email, sebab, isi: isi.trim() });
      onSelesai();
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <form onSubmit={kirim} className="space-y-3 rounded-2xl border bg-white p-5 shadow-sm">
      <h3 className="font-semibold text-gray-800">Laporkan produk</h3>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm text-gray-700">Apa masalahnya?</legend>
        {sebabTersedia.map((s) => (
          <label key={s.kode} className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
            <input
              type="radio"
              name="sebab"
              value={s.kode}
              checked={sebab === s.kode}
              onChange={(e) => setSebab(e.target.value)}
              required
              className="mt-0.5 h-4 w-4 text-red-600"
            />
            <span>{s.label}</span>
          </label>
        ))}
      </fieldset>

      <textarea
        rows={3}
        value={isi}
        onChange={(e) => setIsi(e.target.value)}
        placeholder="Ceritakan apa yang Anda temukan."
        className="w-full rounded-lg border border-gray-300 p-2 text-sm text-black"
      />

      {galat && <p className="text-sm text-red-600">{galat}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={sibuk || !sebab}
          className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {sibuk ? "Mengirim..." : "Kirim laporan"}
        </button>
        <button type="button" onClick={() => setBuka(false)} className="rounded-xl border px-4 text-sm text-gray-600">
          Batal
        </button>
      </div>
    </form>
  );
}

/**
 * Riwayat voucher sebagai rantai hash. Bukan blockchain: tidak ada jaringan,
 * konsensus, atau biaya gas. Yang dijamin cuma satu hal, dan itu memang yang
 * dibutuhkan tiket -- tidak ada baris yang bisa diubah atau dihapus diam-diam
 * tanpa merusak seluruh hash sesudahnya.
 */
export function RantaiVoucher({ rantai }) {
  const [periksa, setPeriksa] = useState(null);
  if (!rantai?.length) return null;

  const JENIS = {
    terbit: { label: "Voucher terbit", ikon: "mdi:ticket-confirmation-outline" },
    ditukar: { label: "Ditukar di toko", ikon: "mdi:check-decagram-outline" },
    kedaluwarsa: { label: "Kedaluwarsa", ikon: "mdi:clock-alert-outline" },
  };

  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <h3 className="mb-1 font-semibold text-gray-800">Riwayat tiket</h3>
      <p className="mb-4 text-xs text-gray-500">
        Tiap langkah dikunci oleh hash langkah sebelumnya, jadi tidak ada yang bisa diubah belakangan tanpa ketahuan.
      </p>

      <ol className="space-y-3">
        {rantai.map((m) => (
          <li key={m.hash} className="flex gap-3">
            <Icon icon={JENIS[m.jenis]?.ikon ?? "mdi:circle-small"} width={20} className="mt-0.5 text-emerald-600" />
            <div className="min-w-0">
              <p className="text-sm text-gray-800">{JENIS[m.jenis]?.label ?? m.jenis}</p>
              <p className="text-xs text-gray-500">{new Date(m.waktu).toLocaleString("id-ID")}</p>
              <p className="truncate font-mono text-[10px] text-gray-400" title={m.hash}>
                {m.hash}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={async () => {
          setPeriksa({ memuat: true });
          try {
            setPeriksa(await api.periksaRantai());
          } catch (err) {
            setPeriksa({ galat: err.message });
          }
        }}
        className="mt-4 text-sm font-medium text-emerald-700 hover:underline"
      >
        Periksa keutuhan rantai
      </button>

      {periksa?.memuat && <p className="mt-2 text-xs text-gray-500">Memeriksa...</p>}
      {periksa?.galat && <p className="mt-2 text-xs text-red-600">{periksa.galat}</p>}
      {periksa?.sah === true && (
        <p className="mt-2 text-xs text-emerald-700">
          Utuh: {periksa.diperiksa} langkah diperiksa ulang dan semuanya cocok.
        </p>
      )}
      {periksa?.sah === false && (
        <p className="mt-2 text-xs text-red-600">
          Rantai rusak di langkah {periksa.rusak_di}: {periksa.sebab}
        </p>
      )}
    </section>
  );
}
