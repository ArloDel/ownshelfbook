# Cari Seri di Koleksi — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find a whole series fast: a "Cari seri" filter on the Koleksi page, and series results in the top search box that open Koleksi filtered to that series.

**Architecture:** Two pure functions in `src/domain/search.ts` decide matching. `uiStore` holds `collectionQuery` so the top search box (any page) can fill the Koleksi filter. `CollectionPage` filters its groups with it; `SearchBox` lists series options above volume options.

**Tech Stack:** React 19, TypeScript, Zustand, Vitest + Testing Library, shadcn/ui `Input`.

**Spec:** `docs/superpowers/specs/2026-12-01-series-search-design.md`

## Global Constraints

- UI text in Indonesian. Labels exactly: input `aria-label="Cari seri"`, placeholder `Cari seri, judul, penulis…`, empty text `Tidak ada seri yang cocok.`, series option text `Seri: {nama} · {n} buku`.
- Group key is `seriesKey(b)` = `series ?? title` (`src/domain/covers.ts`).
- Matching is case-insensitive substring, whitespace trimmed and collapsed (same as `searchBooks`).
- Max 5 series results in the top box.
- CLAUDE.md: tiny commits, Conventional Commits, `npm test` + `npm run build` green on every non-`test:` commit, no Claude attribution.

## Review Focus

1. **Query with a trailing volume number** (`naruto 34` + Enter) must still open volume 34, not the series → `searchSeries` returns `[]` when the query ends in a number. Test in Task 1 and Task 4.
2. **Pilih semua / bulk delete while filtered** must only count books still shown → Task 3 test.
3. **Query stays after leaving Koleksi**, and the Koleksi input shows text set from the top box → Task 3 test via `useUiStore.setState`.
4. **Books with no series** don't appear as "Seri:" options (they already show as volumes) → Task 1 test.
5. **Whitespace-only query** shows all groups, no empty-state text → Task 3 test.

---

### Task 1: Domain matching

**Files:**
- Modify: `src/domain/search.ts`
- Test: `tests/domain/search.test.ts`

**Interfaces:**
- Produces:
  - `matchesGroup(name: string, books: Book[], query: string): boolean` — true when query is blank, or name / any book's title / author contains it.
  - `searchSeries(books: Book[], query: string, limit = 5): { name: string; count: number }[]` — only books with `series`; grouped by `series`; name contains query; `[]` if query is blank or ends in `\s\d+`; sorted `localeCompare(…, 'id')`.

- [ ] **Step 1: Write failing tests** (reuse the file's `books` fixture)

```ts
test('matchesGroup: blank query matches everything', () => {
  expect(matchesGroup('Naruto', [], '  ')).toBe(true);
});
test('matchesGroup: by group name, title or author', () => {
  const op = books.filter((b) => b.series === 'One Piece');
  expect(matchesGroup('One Piece', op, 'piece')).toBe(true);
  expect(matchesGroup('One Piece', op, 'ODA')).toBe(true);
  expect(matchesGroup('One Piece', op, 'naruto')).toBe(false);
});
test('searchSeries returns series with counts', () => {
  expect(searchSeries(books, 'o')).toEqual([{ name: 'Naruto', count: 72 }, { name: 'One Piece', count: 3 }]);
});
test('searchSeries skips books without a series', () => {
  expect(searchSeries(books, 'laskar')).toEqual([]);
});
test('searchSeries is empty for a volume query', () => {
  expect(searchSeries(books, 'naruto 34')).toEqual([]);
});
test('searchSeries caps at the limit', () => {
  expect(searchSeries(books, 'o', 1)).toHaveLength(1);
});
```

- [ ] **Step 2:** `npx vitest run tests/domain/search.test.ts` → FAIL (not exported).
- [ ] **Step 3: Commit** `test: matching a whole series by name, title or author`
- [ ] **Step 4:** Implement both functions; share one `normalize(query)` helper with `searchBooks`.
- [ ] **Step 5:** Same command → PASS. `npm test`, `npm run build` green.
- [ ] **Step 6: Commit** `feat: match a whole series by name, title or author`

### Task 2: `collectionQuery` in uiStore

**Files:**
- Modify: `src/store/uiStore.ts`, `tests/ui/helpers.ts` (reset `collectionQuery: ''`)
- Test: `tests/store/uiStore.test.ts`

**Interfaces:**
- Produces: `collectionQuery: string` (default `''`), `setCollectionQuery(text: string): void`.

- [ ] **Step 1:** Test: `setCollectionQuery('Naruto')` then `setPage('room')` → `collectionQuery === 'Naruto'`.
- [ ] **Step 2:** Run → FAIL. **Commit** `test: the collection query lives in the ui store`
- [ ] **Step 3:** Add field + setter; add reset line in `resetAll`.
- [ ] **Step 4:** Run → PASS; full test + build. **Commit** `feat: keep the collection query in the ui store`

### Task 3: "Cari seri" on the Koleksi page

**Files:**
- Modify: `src/ui/collection/CollectionPage.tsx`, `src/styles.css` (only if toolbar needs width)
- Test: `tests/ui/collection.test.tsx`

**Interfaces:**
- Consumes: `matchesGroup` (Task 1), `collectionQuery`/`setCollectionQuery` (Task 2).

- [ ] **Step 1: Failing tests** (seed via `useDataStore.getState().addSeries` for Naruto 1–3 and One Piece 1–2, then `render(<CollectionPage />)`):
  - typing `piece` into `getByRole('searchbox', { name: 'Cari seri' })` → region `One Piece` present, region `Naruto` absent.
  - `useUiStore.setState({ collectionQuery: 'naruto' })` before render → input value `naruto`, only `Naruto` region.
  - query `zzz` → text `Tidak ada seri yang cocok.`
  - query `   ` → both regions, no empty text.
  - query `piece`, click `Pilih semua One Piece` → bulk bar shows `2 dipilih`, button `Hapus 2 buku`.
- [ ] **Step 2:** Run → FAIL. **Commit** `test: the collection page filters to a whole series`
- [ ] **Step 3:** Add `Input type="search"` in toolbar after the Status select, bound to `collectionQuery`. In the `groups` memo, keep `[name, list]` where `matchesGroup(name, list, collectionQuery)` (after type/status filters). Show the empty text when `books.length > 0 && groups.length === 0`.
- [ ] **Step 4:** Run → PASS; full test + build. **Commit** `feat: search a whole series on the collection page`

### Task 4: Series results in the top search box

**Files:**
- Modify: `src/ui/SearchBox.tsx`
- Test: `tests/ui/search.test.tsx`

**Interfaces:**
- Consumes: `searchSeries` (Task 1), `setCollectionQuery` (Task 2).

- [ ] **Step 1: Failing tests:**
  - Naruto 1–3; type `naruto`; click option `/Seri: Naruto · 3 buku/` → `page === 'collection'`, `collectionQuery === 'Naruto'`, combobox value `''`.
  - type `naruto 2`, press Enter → `page === 'room'`, `highlightBookId` = volume 2 (series option not first).
  - type `naruto`, press Enter → first option is the series → `page === 'collection'`.
- [ ] **Step 2:** Run → FAIL. **Commit** `test: the top search box offers whole series`
- [ ] **Step 3:** Build one option list: `[...series.map(kind 'series'), ...results.map(kind 'book')]`; arrows/Enter/`aria-activedescendant` index into it. Series option: no swatch; text `Seri: {name} · {count} buku`; small `Koleksi`. Choosing: `setPage('collection')`, `setCollectionQuery(name)`, close, clear. "Tidak ditemukan." only when both lists empty.
- [ ] **Step 4:** Run → PASS; full test + build. **Commit** `feat: the top search box opens a whole series in the collection`

### Task 5: Check in the browser

- [ ] `npm run dev` via preview; add a few series; check Koleksi filter, then top box → Koleksi. Screenshot.
