# T1 — Ringkasan seri untuk kisi katalog — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fungsi murni `seriesCards` yang mengubah daftar buku menjadi satu kartu per seri/judul, siap dipakai kisi Komik | Buku (T3).

**Architecture:** Satu fungsi di `src/domain/series.ts`, memakai `seriesKey` (`covers.ts`) dan `missingVolumes` yang sudah ada. Tidak ada UI, store, atau penyimpanan yang berubah.

**Tech Stack:** TypeScript, Vitest.

**Spec:** [2026-12-02-collection-catalog.md](2026-12-02-collection-catalog.md) — bagian "Usulan keputusan" dan "T1".

## Global Constraints
- Commit kecil, Conventional Commits; commit `test:` boleh berisi tes gagal, commit lain harus lolos `npm test` dan `npm run build`.
- Tanpa trailer co-author Claude dan tanpa teks "Generated with Claude Code".
- Urutan nama seri sama dengan `groupBooks`: `localeCompare(b, 'id')`.

## Review Focus
1. Seri campur jenis (mis. 2 komik + 1 buku) → muncul **sekali**, di jenis terbanyak; seri seimbang → `'komik'`.
2. Volume 1 tanpa sampul tapi volume 3 punya → kartu pakai sampul volume 3, bukan kosong.
3. Buku tunggal (tanpa `series`) → kartu sendiri dengan nama = judul, `missing = 0`.
4. "Terbit s/d" lebih besar dari volume dimiliki → ikut menghitung `missing` (sama dengan `SeriesProgress`).
5. Buku tanpa nomor volume di dalam seri bernomor → tidak membuat `missing` palsu.

---

### Task 1: `seriesCards`

**Files:**
- Modify: `src/domain/series.ts`
- Test: `tests/domain/series.test.ts`

**Interfaces:**
- Consumes: `seriesKey(b)` dari `src/domain/covers.ts`; `missingVolumes(volumes, lastPublished?)` di file yang sama; `Book`, `BookType` dari `src/domain/types.ts`.
- Produces (dipakai T3/T4):
  ```ts
  export interface SeriesCard {
    /** seriesKey: nama seri, atau judul buku tunggal. */
    name: string;
    count: number;
    /** Jenis terbanyak di seri; seimbang → 'komik'. */
    type: BookType;
    /** Buku pertama (urut volume, lalu judul) yang punya sampul depan. */
    coverBookId?: string;
    /** Warna buku pertama, untuk kartu tanpa sampul. */
    color: string;
    /** Jumlah volume yang belum dimiliki, dihitung dengan missingVolumes. */
    missing: number;
  }
  export function seriesCards(
    books: Book[],
    fronts: Record<string, string>,
    lastPublished: Record<string, number>,
  ): SeriesCard[];
  ```
  Semua jenis dikembalikan; UI menyaring dengan `cards.filter((c) => c.type === tab)`.

- [ ] **Step 1: Tulis tes yang gagal** di `tests/domain/series.test.ts` (fixture dari `createBook` / `createSeriesBooks` di `src/domain/books.ts`):

```ts
// tambah ke import: seriesCards dari '../../src/domain/series'; createBook, createSeriesBooks dari '../../src/domain/books'
test('one card per series, sorted by name, with count and first color', () => {
  const naruto = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const bleach = createSeriesBooks({ series: 'Bleach', type: 'komik', from: 1, to: 2 });
  const cards = seriesCards([...naruto, ...bleach], {}, {});
  expect(cards.map((c) => [c.name, c.count])).toEqual([['Bleach', 2], ['Naruto', 3]]);
  expect(cards[1].color).toBe(naruto[0].color);
  expect(cards[1].coverBookId).toBeUndefined();
});

test('a mixed series sits once, under its most common type; a tie is komik', () => {
  const [a, b] = createSeriesBooks({ series: 'X', type: 'komik', from: 1, to: 2 });
  const c = { ...createBook({ title: 'X 3', type: 'buku' }), series: 'X', volume: 3 };
  expect(seriesCards([a, b, c], {}, {}).map((k) => [k.name, k.type])).toEqual([['X', 'komik']]);
  const d = { ...createBook({ title: 'Y 1', type: 'buku' }), series: 'Y', volume: 1 };
  const e = { ...createBook({ title: 'Y 2', type: 'komik' }), series: 'Y', volume: 2 };
  expect(seriesCards([d, e], {}, {})[0].type).toBe('komik');
});

test('the cover is the lowest volume that has a front image', () => {
  const vols = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const fronts = { [vols[2].id]: 'data:3', [vols[1].id]: 'data:2' };
  expect(seriesCards(vols, fronts, {})[0].coverBookId).toBe(vols[1].id);
});

test('a single book is its own card, named by title, nothing missing', () => {
  const book = createBook({ title: 'Laskar Pelangi', type: 'buku' });
  expect(seriesCards([book], {}, {})).toEqual([
    { name: 'Laskar Pelangi', count: 1, type: 'buku', coverBookId: undefined, color: book.color, missing: 0 },
  ]);
});

test('missing counts gaps and volumes up to the last published, not unnumbered books', () => {
  const vols = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 4 }).filter((b) => b.volume !== 2);
  const extra = { ...createBook({ title: 'Naruto Artbook', type: 'komik' }), series: 'Naruto' };
  expect(seriesCards([...vols, extra], {}, {})[0].missing).toBe(1);
  expect(seriesCards([...vols, extra], {}, { Naruto: 6 })[0].missing).toBe(3);
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npx vitest run tests/domain/series.test.ts`
Expected: FAIL — `seriesCards` tidak diekspor.

- [ ] **Step 3: Commit tes**

```bash
git add tests/domain/series.test.ts
git commit -m "test: a series card per series with type, cover and missing count"
```

- [ ] **Step 4: Buat `SeriesCard` + `seriesCards` di `src/domain/series.ts`** sesuai Interfaces. Kelompokkan dengan `seriesKey`; urutkan tiap kelompok seperti `groupBooks` (`(a.volume ?? 0) - (b.volume ?? 0) || a.title.localeCompare(b.title)`), lalu ambil `color` dari buku pertama dan `coverBookId` dari buku pertama yang ada di `fronts`. `missing = missingVolumes(volumes, lastPublished[name]).length`.

- [ ] **Step 5: Jalankan tes + build**

Run: `npx vitest run tests/domain/series.test.ts` → PASS
Run: `npm test` dan `npm run build` → keduanya lolos.

- [ ] **Step 6: Commit**

```bash
git add src/domain/series.ts
git commit -m "feat: seriesCards sums up each series for the catalog grid"
```

## Ditunda (bukan T1)
- Memindah `groupBooks` dari `CollectionPage.tsx` ke `domain/` — dikerjakan di T5 bila masih dipakai.
