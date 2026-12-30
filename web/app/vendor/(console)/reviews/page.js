"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";

import { Memuat, Gagal, Kosong } from "../../../components/keadaan";
import { api, sesi } from "@/lib/api";

function Bintang({ nilai }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Icon key={i} icon={i < Math.round(nilai) ? "mdi:star" : "mdi:star-outline"} width={18} className="text-amber-400" />
      ))}
    </div>
  );
}

export default function ReviewsPage() {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState("");

  const ambil = useCallback(async () => {
    setGalat("");
    try {
      const vendor = sesi.vendor();
      setData(await api.ulasan({ vendorId: vendor.id }));
    } catch (err) {
      setGalat(err.message);
    }
  }, []);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const ringkas = useMemo(() => {
    if (!data) return null;
    const sebaran = data.sebaran;
    const total = Object.values(sebaran).reduce((a, b) => a + b, 0);
    const jumlahBintang = [5, 4, 3, 2, 1].reduce((n, b) => n + b * sebaran[b], 0);
    const positif = total ? Math.round(((sebaran[5] + sebaran[4]) / total) * 100) : 0;
    return { sebaran, total, rata: total ? (jumlahBintang / total).toFixed(1) : "0.0", positif };
  }, [data]);

  if (galat) return <div className="p-8"><Gagal pesan={galat} onCoba={ambil} /></div>;
  if (!data) return <Memuat />;

  return (
    <div className="p-8">
      <div className="mb-6 grid gap-6 rounded-2xl border bg-white p-6 shadow-sm lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col items-start lg:items-center">
          <div className="text-5xl font-semibold text-gray-800">{ringkas.rata}</div>
          <div className="mt-2">
            <Bintang nilai={Number(ringkas.rata)} />
          </div>
          <div className="mt-2 text-sm text-gray-500">{ringkas.total} ulasan</div>
        </div>

        <div className="space-y-2">
          {[5, 4, 3, 2, 1].map((b) => {
            const persen = ringkas.total ? (ringkas.sebaran[b] / ringkas.total) * 100 : 0;
            return (
              <div key={b} className="grid grid-cols-[20px_1fr_32px] items-center gap-2">
                <span className="text-sm text-gray-600">{b}</span>
                <div className="h-2 rounded-full bg-gray-200">
                  <div className="h-2 rounded-full bg-amber-500" style={{ width: `${persen}%` }} />
                </div>
                <span className="text-right text-xs text-gray-500">{ringkas.sebaran[b]}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-3">
        {[
          { ikon: "mdi:thumb-up-outline", nilai: `${ringkas.positif}%`, label: "Positif (4-5 bintang)" },
          { ikon: "mdi:message-outline", nilai: ringkas.total, label: "Total Ulasan" },
          { ikon: "mdi:star-outline", nilai: ringkas.rata, label: "Rata-rata Bintang" },
        ].map((k) => (
          <div key={k.label} className="flex flex-col items-center justify-center rounded-2xl border bg-white p-6 text-center shadow-sm">
            <Icon icon={k.ikon} width={28} className="mb-2 text-emerald-600" />
            <div className="text-3xl font-semibold text-gray-800">{k.nilai}</div>
            <div className="mt-1 text-sm text-gray-600">{k.label}</div>
          </div>
        ))}
      </div>

      <div className="mb-3 text-sm font-medium text-gray-800">Ulasan Terbaru</div>

      {data.ulasan.length === 0 ? (
        <Kosong pesan="Belum ada ulasan. Ulasan masuk setelah pembeli menukar voucher." ikon="mdi:comment-outline" />
      ) : (
        <div className="space-y-4">
          {data.ulasan.map((u) => (
            <div key={u.id} className="rounded-2xl border bg-white p-5 shadow-sm">
              <div className="mb-2 flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    {u.nama[0]}
                  </div>
                  <div>
                    <div className="font-medium text-gray-800">{u.nama}</div>
                    <Bintang nilai={u.bintang} />
                  </div>
                </div>
                <div className="text-xs text-gray-500">{new Date(u.dibuat_pada).toLocaleDateString("id-ID")}</div>
              </div>

              {u.isi && <p className="text-sm text-gray-700">{u.isi}</p>}

              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ["Rasa", u.rasa],
                  ["Kebersihan", u.kebersihan],
                  ["Kesegaran", u.kesegaran],
                ]
                  .filter(([, v]) => v != null)
                  .map(([k, v]) => (
                    <span key={k} className="rounded-lg bg-gray-100 px-3 py-1 text-xs text-gray-700">
                      {k}: {v}/5
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
