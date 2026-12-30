import { test } from "node:test";
import assert from "node:assert/strict";
import { nilaiKelayakan, ATURAN } from "../src/kelayakan.js";

const SEKARANG = new Date("2026-12-30T12:00:00.000Z");
const jamLalu = (j) => new Date(SEKARANG.getTime() - j * 3_600_000).toISOString();

const dasar = {
  kategori: "Siap Santap",
  modeSimpan: "panas",
  suhuC: 65,
  dimasakPada: jamLalu(1),
  sekarang: SEKARANG,
};

test("pangan panas yang suhunya terjaga dinilai layak", () => {
  const h = nilaiKelayakan(dasar);
  assert.equal(h.status, "layak");
  assert.equal(h.aman, true);
  assert.deepEqual(h.alasan, []);
});

test("pangan panas di bawah 60 C ditolak dan menyebut zona bahaya", () => {
  const h = nilaiKelayakan({ ...dasar, suhuC: 45 });
  assert.equal(h.status, "tolak");
  assert.equal(h.aman, false);
  const kode = h.alasan.map((a) => a.kode);
  assert.ok(kode.includes("SUHU_PANAS_KURANG"));
  assert.ok(kode.includes("ZONA_BAHAYA"));
  assert.ok(h.alasan[0].sumber.length > 0, "setiap alasan harus membawa sumber aturan");
});

test("pangan dingin di atas 5 C ditolak", () => {
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "dingin", suhuC: 12 });
  assert.equal(h.status, "tolak");
  assert.ok(h.alasan.some((a) => a.kode === "SUHU_DINGIN_LEBIH"));
});

test("pangan beku di atas -18 C ditolak", () => {
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "beku", suhuC: -5 });
  assert.equal(h.status, "tolak");
  assert.ok(h.alasan.some((a) => a.kode === "SUHU_BEKU_LEBIH"));
});

test("tanpa kendali suhu batasnya 4 jam sejak matang", () => {
  const tiga = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 28, dimasakPada: jamLalu(3) });
  assert.equal(tiga.dasarBatas, "WAKTU_RUANG");
  assert.equal(tiga.status, "segera", "sisa 1 jam dari 4 jam harus memicu segera");
  assert.equal(tiga.sisaMenit, 60);

  const lima = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 28, dimasakPada: jamLalu(5) });
  assert.equal(lima.status, "tolak");
  assert.ok(lima.alasan.some((a) => a.kode === "LEWAT_BATAS"));
  assert.ok(lima.sisaMenit < 0);
});

test("batas 4 jam diambil dari aturan, bukan angka tetap di kode", () => {
  assert.equal(ATURAN.batas_waktu_jam.ruang_dari_suhu_aman, 4);
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 25, dimasakPada: jamLalu(0) });
  assert.equal(h.sisaMenit, ATURAN.batas_waktu_jam.ruang_dari_suhu_aman * 60);
});

test("buah dan sayur wajib dingin, di suhu ruang ditolak", () => {
  const h = nilaiKelayakan({
    ...dasar,
    kategori: "Buah & Sayur",
    modeSimpan: "ruang",
    suhuC: 27,
    dimasakPada: jamLalu(0.5),
  });
  assert.equal(h.status, "tolak");
  assert.ok(h.alasan.some((a) => a.kode === "WAJIB_DINGIN"));
});

test("buah dan sayur di lemari pendingin tetap layak", () => {
  const h = nilaiKelayakan({
    ...dasar,
    kategori: "Buah & Sayur",
    modeSimpan: "dingin",
    suhuC: 4,
    dimasakPada: jamLalu(2),
  });
  assert.equal(h.status, "layak");
});

test("pangan berkuah di suhu ruang ditolak", () => {
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 30, berkuah: true, dimasakPada: jamLalu(1) });
  assert.equal(h.status, "tolak");
  assert.ok(h.alasan.some((a) => a.kode === "SUHU_PANAS_KURANG"));
});

test("suhu belum diukur jadi peringatan, bukan penolakan", () => {
  const h = nilaiKelayakan({ ...dasar, suhuC: null });
  assert.equal(h.aman, true);
  assert.ok(h.peringatan.some((p) => p.kode === "ZONA_BAHAYA"));
});

test("pangan ruang yang melewati batas suam diberi peringatan", () => {
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 32, dimasakPada: jamLalu(1) });
  assert.ok(h.peringatan.some((p) => p.kode === "SUAM_TERLAMPAUI"));
});

test("pangan dingin dibatasi mutu kategori sebelum batas 7 hari regulasi", () => {
  const h = nilaiKelayakan({ ...dasar, modeSimpan: "dingin", suhuC: 3, dimasakPada: jamLalu(1) });
  assert.equal(h.dasarBatas, "BATAS_MUTU");
  assert.equal(h.sisaMenit, 23 * 60);
});

test("skor turun seiring waktu dan tidak pernah negatif", () => {
  const awal = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 28, dimasakPada: jamLalu(0) });
  const tengah = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 28, dimasakPada: jamLalu(2) });
  const lewat = nilaiKelayakan({ ...dasar, modeSimpan: "ruang", suhuC: 28, dimasakPada: jamLalu(9) });
  assert.equal(awal.skor, 1);
  assert.equal(tengah.skor, 0.5);
  assert.equal(lewat.skor, 0);
});

test("masukan yang salah ditolak dengan jelas", () => {
  assert.throws(() => nilaiKelayakan({ ...dasar, modeSimpan: "kulkas" }), /modeSimpan/);
  assert.throws(() => nilaiKelayakan({ ...dasar, dimasakPada: "kemarin" }), /dimasakPada/);
});
