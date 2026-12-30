"use client";

// Ambil foto produk langsung dari kamera, lalu tampilkan hasil pemeriksaannya.
//
// Tidak ada jalur unggah dari galeri di sini, dan itu memang disengaja. Tapi
// jangan salah paham: ini penghalang, bukan bukti. Kamera virtual atau memotret
// layar yang menampilkan foto lama tetap akan lolos, di web mana pun. Yang
// benar-benar menjaga adalah gabungan cap waktu server, penolakan foto yang
// pernah dipakai, dan laporan pembeli.

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";

import { api } from "@/lib/api";

export default function KameraProduk({ kategori, onFoto, hasil, onBatal }) {
  const videoRef = useRef(null);
  const aliranRef = useRef(null);
  const [siap, setSiap] = useState(false);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const tutupKamera = useCallback(() => {
    aliranRef.current?.getTracks().forEach((t) => t.stop());
    aliranRef.current = null;
    setSiap(false);
  }, []);

  const bukaKamera = useCallback(async () => {
    setGalat("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setGalat("Peramban ini tidak mendukung kamera. Buka Makmur lewat ponsel.");
      return;
    }
    try {
      // facingMode "environment" = kamera belakang di ponsel. Di laptop
      // permintaan ini diabaikan dan kamera depan yang dipakai; itu tidak apa.
      const aliran = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 } },
        audio: false,
      });
      aliranRef.current = aliran;
      if (videoRef.current) {
        videoRef.current.srcObject = aliran;
        await videoRef.current.play();
      }
      setSiap(true);
    } catch (err) {
      setGalat(
        err.name === "NotAllowedError"
          ? "Izin kamera ditolak. Produk hanya bisa didaftarkan dengan foto langsung, jadi izinkan dulu kameranya."
          : err.name === "NotFoundError"
            ? "Tidak ada kamera di perangkat ini. Daftarkan produk lewat ponsel."
            : `Kamera gagal dibuka: ${err.message}`,
      );
    }
  }, []);

  useEffect(() => tutupKamera, [tutupKamera]);

  const potret = async () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    setSibuk(true);
    setGalat("");

    const kanvas = document.createElement("canvas");
    kanvas.width = v.videoWidth;
    kanvas.height = v.videoHeight;
    kanvas.getContext("2d").drawImage(v, 0, 0);
    const base64 = kanvas.toDataURL("image/jpeg", 0.9);

    try {
      const jawab = await api.vendor.unggahFoto({ foto_base64: base64, kategori });
      tutupKamera();
      onFoto(jawab);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setSibuk(false);
    }
  };

  // ------------------------------------------------- sudah ada hasil potretan
  if (hasil) {
    const tolak = [];
    if (!hasil.makanan) tolak.push("Foto ini tidak terlihat seperti makanan.");
    if (hasil.foto_daur_ulang) tolak.push("Foto ini sama dengan foto yang pernah Anda unggah.");
    if (hasil.kerusakan?.diperiksa && hasil.kerusakan.rusak) {
      tolak.push(
        `Terlihat tanda kerusakan (keyakinan ${Math.round(hasil.kerusakan.peluang_rusak * 100)}%). Produk ini tidak bisa dijual.`,
      );
    }

    return (
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-xl border bg-gray-100">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto dari API kami sendiri, ukurannya tidak diketahui di muka */}
          <img src={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"}${hasil.url}`} alt="Foto produk yang baru diambil" className="w-full" />
          <span className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-xs text-white">
            Dicap server {new Date(hasil.diterima_pada).toLocaleTimeString("id-ID")}
          </span>
        </div>

        {tolak.length > 0 ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {tolak.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        ) : (
          <p className="text-xs text-emerald-700">
            {hasil.kerusakan?.diperiksa
              ? "Tidak ada tanda kerusakan terlihat pada foto."
              : "Pemeriksaan kerusakan hanya berlaku untuk buah utuh, jadi dilewati."}{" "}
            Pemeriksaan foto tidak bisa memastikan makanan aman dimakan, hanya menolak yang jelas bermasalah.
          </p>
        )}

        {hasil.kategori_cocok === false && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Foto ini lebih mirip kategori {hasil.kategori_terlihat}, bukan {kategori}.
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            onBatal();
            bukaKamera();
          }}
          className="text-sm font-medium text-emerald-700 hover:underline"
        >
          Foto ulang
        </button>
      </div>
    );
  }

  // ----------------------------------------------------------- belum memotret
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border bg-gray-900">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
        {!siap && (
          <div className="absolute inset-0 grid place-items-center p-4 text-center">
            <button
              type="button"
              onClick={bukaKamera}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-gray-800"
            >
              <Icon icon="mdi:camera" width={18} />
              Nyalakan kamera
            </button>
          </div>
        )}
      </div>

      {siap && (
        <button
          type="button"
          onClick={potret}
          disabled={sibuk}
          className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {sibuk ? "Memeriksa foto..." : "Potret produk"}
        </button>
      )}

      {galat && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{galat}</p>}

      <p className="text-xs text-gray-500">
        Foto harus diambil langsung di sini, tidak bisa dipilih dari galeri, dan berlaku {15} menit sejak diambil.
      </p>
    </div>
  );
}
