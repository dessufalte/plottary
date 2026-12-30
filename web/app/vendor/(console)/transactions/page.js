"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@iconify/react";

import { Memuat, Gagal, Kosong } from "../../../components/keadaan";
import { api, rupiah } from "@/lib/api";

export default function TransactionsPage() {
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState("");
  const [kode, setKode] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState(null); // {ok, pesan, data}

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      const { transaksi } = await api.vendor.transaksi();
      setDaftar(transaksi);
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const validasi = async (e) => {
    e.preventDefault();
    if (!kode.trim()) return;
    setSibuk(true);
    setHasil(null);
    try {
      const data = await api.vendor.tukar(kode.trim().toUpperCase());
      setHasil({ ok: true, data });
      setKode("");
      await ambil();
    } catch (err) {
      setHasil({ ok: false, pesan: err.message });
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="p-8">
      <div className="mb-6 rounded-2xl bg-linear-to-r from-emerald-700 to-emerald-400 p-6 text-white">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
            <Icon icon="mdi:ticket-confirmation-outline" width={22} />
          </span>
          <div>
            <div className="font-semibold">Validasi Voucher</div>
            <div className="text-sm opacity-90">Masukkan kode voucher yang ditunjukkan pembeli</div>
          </div>
        </div>
      </div>

      <form onSubmit={validasi} className="mb-6 flex items-center gap-3">
        <label htmlFor="kode" className="sr-only">
          Kode voucher
        </label>
        <input
          id="kode"
          value={kode}
          onChange={(e) => setKode(e.target.value.toUpperCase())}
          placeholder="MKM-XXXXXXXX"
          className="h-11 w-full rounded-xl border bg-gray-50 px-4 font-mono text-sm uppercase text-black placeholder-gray-400 outline-none ring-emerald-200 focus:bg-white focus:ring"
        />
        <button
          type="submit"
          disabled={sibuk || !kode.trim()}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {sibuk ? <Icon icon="mdi:loading" width={18} className="animate-spin" /> : <Icon icon="mdi:check" width={18} />}
          Validasi
        </button>
      </form>

      {hasil && (
        <div
          className={`mb-6 rounded-2xl border p-5 ${
            hasil.ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"
          }`}
        >
          {hasil.ok ? (
            <>
              <div className="mb-2 flex items-center gap-2 font-semibold text-emerald-800">
                <Icon icon="mdi:check-circle" width={22} />
                Voucher Valid
              </div>
              <p className="text-sm text-gray-700">
                <strong>{hasil.data.produk}</strong> • kode {hasil.data.kode} • nilai {rupiah(hasil.data.nilai)}
              </p>
              <p className="mt-1 text-sm text-emerald-700">Serahkan makanan ke pembeli.</p>
            </>
          ) : (
            <>
              <div className="mb-2 flex items-center gap-2 font-semibold text-red-800">
                <Icon icon="mdi:close-circle" width={22} />
                Voucher Tidak Bisa Ditukar
              </div>
              <p className="text-sm text-gray-700">{hasil.pesan}</p>
            </>
          )}
        </div>
      )}

      <div className="mb-3 text-sm font-medium text-gray-800">Transaksi Terakhir</div>

      {galat ? (
        <Gagal pesan={galat} onCoba={ambil} />
      ) : !daftar ? (
        <Memuat />
      ) : daftar.length === 0 ? (
        <Kosong pesan="Belum ada transaksi." ikon="mdi:receipt-text-outline" />
      ) : (
        <div className="space-y-3">
          {daftar.map((t) => (
            <div key={t.kode} className="flex items-center justify-between rounded-2xl border bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <div className="truncate font-medium text-gray-800">{t.produk}</div>
                <div className="text-xs text-gray-500">{t.email}</div>
                <div className="font-mono text-xs text-gray-500">{t.kode}</div>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span className="font-medium text-gray-700">{rupiah(t.harga_hemat)}</span>
                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${
                    t.status === "ditukar" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {t.status === "ditukar" ? "Sudah diambil" : "Menunggu diambil"}
                </span>
                <span className="w-28 text-right text-xs text-gray-500">
                  {new Date(t.dibuat_pada).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
