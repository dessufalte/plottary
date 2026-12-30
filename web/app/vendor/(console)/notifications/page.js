"use client";

// Notifikasi disusun dari keadaan toko yang sebenarnya, bukan daftar contoh.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";

import { Memuat, Gagal, Kosong } from "../../../components/keadaan";
import { api, sisaWaktu } from "@/lib/api";

function susun(stat, transaksi, laporan) {
  const keluar = [];

  // Laporan pembeli paling atas: ini satu-satunya kabar yang datang dari orang
  // yang benar-benar menerima makanannya, bukan dari hitungan kami.
  for (const l of laporan) {
    keluar.push({
      id: `lapor-${l.id}`,
      tingkat: "penting",
      judul: `Laporan pembeli: ${l.sebab_teks}`,
      isi: `"${l.produk}" dilaporkan pembeli. ${l.isi || "Tanpa catatan tambahan."}${
        l.aktif ? "" : " Produk ini sudah berhenti tayang."
      }`,
      aksi: { label: "Lihat Produk", href: `/vendor/products/${l.product_id}/edit` },
    });
  }

  for (const p of stat.perlu_perhatian) {
    keluar.push({
      id: `produk-${p.id}`,
      tingkat: p.status === "tolak" ? "penting" : "sedang",
      judul: p.status === "tolak" ? "Produk tidak layak dikonsumsi" : "Produk mendekati batas konsumsi",
      isi:
        p.status === "tolak"
          ? `"${p.nama}" sudah berhenti tayang. Tarik dari penjualan atau perbarui kondisi penyimpanannya.`
          : `"${p.nama}" ${sisaWaktu(p.sisa_menit)}. Pertimbangkan menurunkan harga agar habis tepat waktu.`,
      aksi: { label: "Atur Produk", href: `/vendor/products/${p.id}/edit` },
    });
  }

  const menunggu = transaksi.filter((t) => t.status === "aktif");
  if (menunggu.length > 0) {
    keluar.push({
      id: "voucher-menunggu",
      tingkat: "sedang",
      judul: `${menunggu.length} voucher belum diambil`,
      isi: "Pembeli sudah membayar dengan kupon tapi belum mengambil makanannya.",
      aksi: { label: "Lihat Transaksi", href: "/vendor/transactions" },
    });
  }

  if (stat.sisa_stok === 0 && stat.produk_aktif > 0) {
    keluar.push({
      id: "stok-habis",
      tingkat: "penting",
      judul: "Semua stok habis",
      isi: "Tidak ada porsi tersisa di produk aktif Anda. Perbarui stok atau tambahkan produk baru.",
      aksi: { label: "Kelola Produk", href: "/vendor/products" },
    });
  }

  if (stat.produk_aktif === 0) {
    keluar.push({
      id: "belum-ada-produk",
      tingkat: "info",
      judul: "Belum ada produk aktif",
      isi: "Daftarkan surplus hari ini supaya pembeli bisa menemukannya.",
      aksi: { label: "Tambah Produk", href: "/vendor/products/add" },
    });
  }

  return keluar;
}

const GAYA = {
  penting: { kartu: "border-red-200 bg-red-50/40", pil: "bg-red-100 text-red-700 ring-1 ring-red-200", label: "Penting" },
  sedang: { kartu: "border-amber-200 bg-amber-50/40", pil: "bg-amber-100 text-amber-700 ring-1 ring-amber-200", label: "Sedang" },
  info: { kartu: "border-gray-200 bg-white", pil: "bg-gray-100 text-gray-700 ring-1 ring-gray-200", label: "Info" },
};

export default function NotificationsPage() {
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      const [stat, { transaksi }, { laporan }] = await Promise.all([
        api.vendor.statistik(),
        api.vendor.transaksi(),
        api.vendor.laporan(),
      ]);
      setDaftar(susun(stat, transaksi, laporan ?? []));
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  if (galat) return <div className="p-6"><Gagal pesan={galat} onCoba={ambil} /></div>;
  if (!daftar) return <Memuat />;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-gray-600">
          <span className="font-medium text-gray-800">{daftar.length}</span> hal perlu ditindaklanjuti
        </div>
        <button
          onClick={ambil}
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          <Icon icon="mdi:refresh" width={18} />
          Perbarui
        </button>
      </div>

      {daftar.length === 0 ? (
        <Kosong pesan="Semua beres. Tidak ada yang perlu ditindaklanjuti." ikon="mdi:check-circle-outline" />
      ) : (
        <div className="space-y-3">
          {daftar.map((n) => {
            const gaya = GAYA[n.tingkat];
            return (
              <div key={n.id} className={`rounded-2xl border p-4 shadow-sm ${gaya.kartu}`}>
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="text-sm font-semibold text-gray-800">{n.judul}</div>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${gaya.pil}`}>{gaya.label}</span>
                  </div>
                </div>
                <p className="text-sm text-gray-700">{n.isi}</p>
                {n.aksi && (
                  <div className="mt-3 flex justify-end">
                    <Link
                      href={n.aksi.href}
                      className="inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                    >
                      {n.aksi.label}
                      <Icon icon="mdi:arrow-right" width={16} />
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
