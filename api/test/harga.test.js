import test from "node:test";
import assert from "node:assert/strict";

import { sarankanHarga, modelSiap } from "../src/harga.js";

// Model dilatih di ml/ dan tidak ikut repo kalau belum dijalankan.
const ada = modelSiap();

function produk(ubah = {}) {
  return {
    kategori: "Siap Santap",
    harga_normal: 30_000,
    harga_hemat: 15_000,
    stok: 6,
    kelayakan: { sisaMenit: 180 },
    ...ubah,
  };
}

test("tanpa model, pesan galatnya memberi tahu cara melatih", { skip: ada }, () => {
  assert.throws(() => sarankanHarga(produk()), /latih_penjualan/);
});

test("saran selalu salah satu dari pilihan yang diuji", { skip: !ada }, () => {
  const h = sarankanHarga(produk());
  assert.ok(h.pilihan.length > 1);
  assert.ok(h.pilihan.some((p) => p.harga_hemat === h.saran.harga_hemat));
});

test("perkiraan terjual tidak pernah melebihi stok", { skip: !ada }, () => {
  const h = sarankanHarga(produk({ stok: 3 }), 100);
  for (const p of h.pilihan) assert.ok(p.perkiraan_terjual <= 3 + 1e-9, `terjual ${p.perkiraan_terjual} > stok 3`);
});

test("diskon lebih dalam tidak pernah menurunkan perkiraan terjual", { skip: !ada }, () => {
  const h = sarankanHarga(produk());
  for (let i = 1; i < h.pilihan.length; i++) {
    assert.ok(
      h.pilihan[i].perkiraan_terjual >= h.pilihan[i - 1].perkiraan_terjual - 1e-9,
      `diskon ${h.pilihan[i].diskon_persen}% terjual lebih sedikit dari ${h.pilihan[i - 1].diskon_persen}%`,
    );
  }
});

test("kalau laju tinggi, harga penuh sudah menghabiskan stok", { skip: !ada }, () => {
  // Laju 10 porsi/jam selama 3 jam jauh di atas stok 6, jadi tidak perlu diskon.
  const h = sarankanHarga(produk(), 10);
  assert.equal(h.saran.diskon_persen, 0);
  assert.match(h.alasan, /paling kecil/);
});

test("lewat batas konsumsi tidak menghasilkan saran harga", { skip: !ada }, () => {
  const h = sarankanHarga(produk({ kelayakan: { sisaMenit: 0 } }));
  assert.deepEqual(h.pilihan, []);
  assert.match(h.pesan, /lewat batas/i);
});

test("kategori yang tidak ada di model jatuh ke kurva cadangan", { skip: !ada }, () => {
  const h = sarankanHarga(produk({ kategori: "Kategori Antah Berantah" }));
  assert.ok(h.pilihan.length > 1);
});

test("sisa waktu berpengaruh pada perkiraan terjual", { skip: !ada }, () => {
  // Pernah keliru: laju dugaan dibagi sisa waktu, jadi sisa waktunya saling
  // meniadakan dan 6 jam lagi sama saja dengan 2 jam lagi.
  const lama = sarankanHarga(produk({ kelayakan: { sisaMenit: 360 } }));
  const mepet = sarankanHarga(produk({ kelayakan: { sisaMenit: 120 } }));
  assert.ok(
    lama.pilihan[0].perkiraan_terjual > mepet.pilihan[0].perkiraan_terjual,
    `waktu lebih panjang harus terjual lebih banyak (${lama.pilihan[0].perkiraan_terjual} vs ${mepet.pilihan[0].perkiraan_terjual})`,
  );
});
