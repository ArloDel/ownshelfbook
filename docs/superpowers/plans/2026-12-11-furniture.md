# Furnitur di Ruang 3D — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pengguna bisa menambah, mengubah ukuran, memutar, memindah, menduplikat, dan menghapus 10 jenis furnitur di mode Tata. Furnitur tersimpan, ikut cadangan, dan ikut sinkron.

**Architecture:** Ada jenis `Furniture` baru dengan logika murni di `src/domain/furniture.ts`. Furnitur disimpan sebagai satu daftar di baris `meta` (`key: 'furniture'`), lalu masuk ke store Zustand lewat `commit`. Cadangan naik ke v4, sehingga sinkron Supabase ikut otomatis lewat `exportData`. Di 3D, `FurnitureMesh` menggambar kotak dari `furnitureParts`. Seret dan pilih di `Scene.tsx` dibuat umum untuk rak dan furnitur.

**Tech Stack:** React, TypeScript, Vite, three.js / @react-three/fiber, Zustand, Dexie, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-furniture-design.md`

## Global Constraints

- Satu commit untuk satu perubahan logis. Urutannya `test:` (gagal) → `feat:` → `refactor:` bila perlu. Pakai Conventional Commits.
- Setiap commit selain `test:` harus lulus `npm test` dan `npm run build`.
- Tidak ada atribusi Claude atau co-author. Jangan ubah `user.name`/`user.email`.
- Jangan commit `.claude/launch.json`. Selalu `git add` per file, jangan `git add -A`.
- Teks UI dalam bahasa Indonesia, sama dengan label di tabel spec.
- Ukuran furnitur 1–500 cm. Ketinggian 0 sampai tinggi ruang. Rotasi 0–359.
- Supabase tidak diubah. Pakai hanya publishable key.

## Review Focus

1. **Impor cadangan lama (v1–3) tanpa `furniture`** harus mempertahankan furnitur. `replaceAll` mengosongkan `meta`, jadi daftar lama harus ditulis kembali (tes ada di Task 3 dan Task 4).
2. **Furnitur lebih besar dari ruang, atau diputar di dekat dinding,** dijepit lewat AABB yang sama dengan rak. Barang yang lebih besar dari ruang ditaruh di tengah (tes ada di Task 1).
3. **Cadangan dengan id furnitur ganda** ditolak dengan galat `id ganda` (tes ada di Task 4).
4. **Mode Isi:** furnitur yang menutupi rak tidak boleh menelan klik slot, jadi `onPointerDown` furnitur tidak `stopPropagation` di luar mode Tata (dicek manual di Task 9).
5. **Pilih rak saat furnitur terpilih, dan sebaliknya:** hanya satu panel kanan yang tampil (tes ada di Task 5).

---

### Task 1: Domain furnitur

**Files:**
- Modify: `src/domain/types.ts` (tambah `FurnitureKind`, `Furniture`, `AppData.furniture?`)
- Modify: `src/domain/shelves.ts` (ekspor `clampFootprint`, lalu `clampShelfToRoom` memakainya)
- Create: `src/domain/furniture.ts`
- Test: `tests/domain/furniture.test.ts`

**Interfaces:**
- Produces:
  - `type FurnitureKind = 'meja' | 'kursi' | 'kasur' | 'lemari' | 'tv' | 'sofa' | 'karpet' | 'lampu' | 'nakas' | 'tanaman'`
  - `interface Furniture { id; kind; position: {x,z}; rotationY; elevationCm; widthCm; depthCm; heightCm; color }`
  - `clampFootprint(position: {x,z}, rotationY: number, width: number, depth: number, room: Room): {x,z}` di `shelves.ts`
  - `FURNITURE_PRESETS: Record<FurnitureKind, { label: string; widthCm; depthCm; heightCm; elevationCm: number; color: string }>`
  - `FURNITURE_MIN_CM = 1`, `FURNITURE_MAX_CM = 500`
  - `createFurniture(kind: FurnitureKind, position = { x: 0, z: 0 }): Furniture`
  - `interface Part { key: string; position: [number, number, number]; size: [number, number, number]; color: string }`
  - `furnitureParts(f: Furniture): Part[]` (cm lokal, titik asal di tengah tapak, di dasar)
  - `sanitizeFurniture(f: Furniture, room: Room): Furniture` (jepit ukuran, ketinggian, dan rotasi; posisi bukan angka → 0; jepit ke ruang)
  - `blocksWalk(f: Furniture): boolean` (`kind !== 'karpet' && elevationCm < 100`)
  - `footprintSize(t: Shelf | Furniture): { width: number; depth: number }` (`'kind' in t` → `widthCm/depthCm`, selain itu `shelfSize`)

- [ ] **Step 1: Tulis tes yang gagal** `tests/domain/furniture.test.ts`:
  - `createFurniture('meja')` punya `widthCm 120, depthCm 60, heightCm 75, elevationCm 0, rotationY 0`, posisi `{0,0}`, dan id unik. `createFurniture('tv').elevationCm === 50`. `createFurniture('karpet').heightCm === 1`.
  - Label: `FURNITURE_PRESETS.kasur.label === 'Tempat tidur'`, `.lampu.label === 'Lampu lantai'`.
  - Untuk setiap jenis, ukuran bawaan dan ukuran aneh (`{widthCm: 300, depthCm: 20, heightCm: 10}`): setiap `Part` memenuhi `|x| + w/2 ≤ W/2 + 1e-6`, `|z| + d/2 ≤ D/2 + 1e-6`, `y − h/2 ≥ −1e-6`, `y + h/2 ≤ H + 1e-6`, dan semua ukuran `> 0`.
  - `furnitureParts` memakai `f.color` di paling sedikit satu part.
  - `sanitizeFurniture({...meja, widthCm: 0, heightCm: 9999, rotationY: -15, elevationCm: -5}, room)` → `widthCm 1, heightCm 500, rotationY 345, elevationCm 0`.
  - Jepit ke ruang `500×400`: `{...meja, position: {x: 1000, z: 0}}` → `x === 250 − 60`. Diputar 90° di `x: 1000` → `x === 250 − 30`. Barang `widthCm 600` → `x === 0`.
  - `blocksWalk`: meja `true`; karpet `false`; tv dengan `elevationCm 120` `false`.
- [ ] **Step 2:** Jalankan `npx vitest run tests/domain/furniture.test.ts`. Harus FAIL (modul belum ada).
- [ ] **Step 3: Commit** `git add tests/domain/furniture.test.ts && git commit -m "test: furniture defaults, parts inside their box, clamping"`
- [ ] **Step 4:** Tambahkan tipe ke `types.ts`. Ekstrak `clampFootprint` dari `aabbHalf`/`clampShelfToRoom` di `shelves.ts`, tanpa mengubah perilaku. Pastikan `tests/domain/shelves.test.ts` tetap hijau.
- [ ] **Step 5:** Implementasikan `furniture.ts`. Ukuran bawaan diambil dari tabel spec. Warna bawaan bebas. Aksen tetap: layar TV `#111111`, kasur `#f2efe8`, daun tanaman `#4f7a3a`, kap lampu `#f4e3b5`. Bentuk tiap jenis mengikuti kolom "Kotak" di spec, dengan proporsi yang ikut skala L/D/T.
- [ ] **Step 6:** Jalankan `npx vitest run tests/domain` → PASS.
- [ ] **Step 7: Commit** dalam dua commit. Pertama `refactor: shelf room clamp works on any footprint` (shelves.ts). Kedua `feat: furniture kinds, shapes and clamping` (types.ts + furniture.ts). Jalankan `npm test && npm run build` sebelum tiap commit.

### Task 2: Cadangan v4

**Files:**
- Modify: `src/domain/backup.ts`
- Test: `tests/domain/backup.test.ts`

**Interfaces:**
- Consumes: `Furniture`, `FurnitureKind` (Task 1)
- Produces: `BACKUP_VERSION = 4`. `toBackup` menulis `furniture` bila ada. `parseBackup` mengembalikan `furniture?: Furniture[]` (tidak ada di file → tidak ada di hasil).

- [ ] **Step 1: Tes gagal:**
  - `parseBackup(toBackup({...data, furniture: [createFurniture('sofa')]})).furniture` sama dengan yang dimasukkan.
  - File `version: 3` tanpa `furniture` diterima, dan `'furniture' in result === false`.
  - `furniture: [{...sofa, kind: 'kulkas'}]` melempar `/furnitur ke-1/`. `furniture: [{...sofa, widthCm: 'x'}]` juga melempar. `furniture: {}` melempar `/daftar furnitur/`.
  - `JSON.parse(toBackup(...)).version === 4`.
- [ ] **Step 2:** Jalankan `npx vitest run tests/domain/backup.test.ts` → FAIL. **Commit** `test: backups carry furniture`.
- [ ] **Step 3:** Implementasikan `checkFurniture(f, i)`. Kind harus ada di `FURNITURE_PRESETS`. `position.x/z`, `rotationY`, `elevationCm`, `widthCm`, `depthCm`, dan `heightCm` harus `isNum`. `id` dan `color` harus `isStr`. Versi 1–4 diterima.
- [ ] **Step 4:** Jalankan `npm test && npm run build` → PASS. **Commit** `feat: backup version 4 with furniture`.

### Task 3: Repo

**Files:**
- Modify: `src/persistence/repo.ts`
- Test: `tests/persistence/repo.test.ts`

**Interfaces:**
- Produces: `saveFurniture(list: Furniture[]): Promise<void>` (`db.meta.put({ key: 'furniture', value: list })`). `loadAll()` mengembalikan `furniture: Furniture[]` (`[]` bila kosong). `replaceAll(d)` menulis `d.furniture` bila ada. Bila tidak ada, `replaceAll` membaca daftar lama sebelum `meta.clear()` lalu menulisnya kembali.

- [ ] **Step 1: Tes gagal:**
  - Ubah `'fresh db loads defaults'` supaya mengharapkan `furniture: []`.
  - `saveFurniture([meja])` lalu `loadAll()` → `furniture` = `[meja]`.
  - `replaceAll({...data tanpa furniture})` setelah `saveFurniture([meja])` → `loadAll().furniture` tetap `[meja]`. Dengan `furniture: []` → kosong.
- [ ] **Step 2:** Jalankan `npx vitest run tests/persistence/repo.test.ts` → FAIL. **Commit** `test: furniture is saved in the browser`.
- [ ] **Step 3:** Implementasikan.
- [ ] **Step 4:** Jalankan `npm test && npm run build` → PASS. **Commit** `feat: save furniture as one list in meta`.

### Task 4: Store dan sinkron

**Files:**
- Modify: `src/store/dataStore.ts`, `src/persistence/sync.ts`
- Test: `tests/store/dataStore.test.ts`, `tests/persistence/sync.test.ts`

**Interfaces:**
- Consumes: `createFurniture`, `sanitizeFurniture` (Task 1), `repo.saveFurniture` (Task 3)
- Produces di `DataState`:
  - `furniture: Furniture[]`
  - `addFurniture(kind: FurnitureKind): Promise<string>` (barang baru dijepit di tengah ruang)
  - `updateFurniture(id: string, patch: Partial<Furniture>): Promise<void>` (lewat `sanitizeFurniture`)
  - `duplicateFurniture(id: string): Promise<string>` (salinan di `x + 20`, dijepit)
  - `deleteFurniture(id: string): Promise<void>`
  - Setiap aksi memakai `commit({ furniture: next }, () => repo.saveFurniture(next))`. `commit` juga mengembalikan `furniture` bila gagal.
  - `exportData` menyertakan `furniture`. `normaliseImport` menolak id furnitur ganda, menjalankan `sanitizeFurniture`, dan hanya menyertakan kunci `furniture` bila ada di cadangan. `importData` tidak menimpa `furniture` bila tidak ada.
  - `sync.ts` `DATA_KEYS` mendapat `'furniture'`.

- [ ] **Step 1: Tes gagal** di `dataStore.test.ts`:
  - `addFurniture('meja')` lalu store baru `hydrate()` → ada satu meja.
  - `updateFurniture(id, { widthCm: 9999, position: { x: 5000, z: 0 } })` → `widthCm 500`, `x === 0` (ruang 500 cm, barang 500 cm).
  - `duplicateFurniture` → 2 barang dengan id berbeda. `deleteFurniture` → 0 setelah hydrate ulang.
  - `importData(toBackup` tanpa furnitur`)` mempertahankan furnitur. `importData` dengan dua furnitur ber-id sama melempar `/id ganda/`.
  - `JSON.parse(exportData()).furniture` berisi barangnya.
  - Di `sync.test.ts`: `addFurniture` memicu satu push setelah 2 detik, dengan pola yang sama seperti tes `'a change is pushed 2 seconds later, once'`.
- [ ] **Step 2:** Jalankan `npx vitest run tests/store tests/persistence/sync.test.ts` → FAIL. **Commit** `test: furniture in the data store and sync`.
- [ ] **Step 3:** Implementasikan.
- [ ] **Step 4:** Jalankan `npm test && npm run build` → PASS. **Commit** dalam dua commit: `feat: add, edit, copy and remove furniture in the data store` lalu `feat: furniture changes are synced` (sync.ts).

### Task 5: Pilihan di uiStore

**Files:**
- Modify: `src/store/uiStore.ts`
- Test: `tests/store/uiStore.test.ts`

**Interfaces:**
- Produces: `selectedFurnitureId: string | null`, `selectFurniture(id: string | null): void` (juga mengosongkan `selectedShelfId` dan `selectedSlot`). `selectShelf` dan `selectSlot` mengosongkan `selectedFurnitureId`.

- [ ] **Step 1: Tes gagal:**
  - `selectShelf('a')` lalu `selectFurniture('f')` → `selectedShelfId === null`, `selectedFurnitureId === 'f'`.
  - Lalu `selectShelf('a')` → `selectedFurnitureId === null`.
  - `selectShelf(null)` → keduanya null.
- [ ] **Step 2:** FAIL → **Commit** `test: one thing is selected at a time`.
- [ ] **Step 3:** Implementasikan → `npm test && npm run build` → **Commit** `feat: select furniture in the room`.

### Task 6: Tabrakan saat Jelajahi

**Files:**
- Modify: `src/ui/scene/walk.ts`, `src/ui/scene/ExploreControls.tsx`
- Test: `tests/ui/walk.test.ts`

**Interfaces:**
- Consumes: `footprintSize`, `blocksWalk` (Task 1)
- Produces: parameter `shelves: Shelf[]` di `isBlocked`, `moveWithCollision`, `walkStraight`, dan `startPoint` diganti jadi `things: (Shelf | Furniture)[]`. `hitsShelf` memakai `footprintSize`. `startPoint` mencari "rak terdekat" hanya di antara rak (`!('kind' in t)`). `ExploreControls` mengirim `[...shelves, ...furniture.filter(blocksWalk)]` ke semua panggilan.

- [ ] **Step 1: Tes gagal:**
  - `isBlocked({x:0,z:0}, room, [createFurniture('kasur')]) === true`.
  - `isBlocked({x:0,z:0}, room, [createFurniture('meja')])` dengan rotasi 90° dan titik `{x: 0, z: 70}`: `true`, karena setengah lebar 60 + radius 25 > 70.
- [ ] **Step 2:** FAIL. Kemungkinan galat tipe/runtime karena `shelfSize` membaca `rowHeightsCm` yang `undefined`. **Commit** `test: furniture blocks walking`.
- [ ] **Step 3:** Implementasikan → `npm test && npm run build` → **Commit** `feat: furniture blocks walking except rugs and wall items`.

### Task 7: Gambar dan seret di 3D

**Files:**
- Create: `src/ui/scene/FurnitureMesh.tsx`
- Modify: `src/ui/scene/Scene.tsx`

**Interfaces:**
- Consumes: `furnitureParts`, `sanitizeFurniture` (Task 1), `updateFurniture` (Task 4), `selectFurniture` / `selectedFurnitureId` (Task 5)
- Produces: `FurnitureMesh({ item: Furniture; tint?: string | null; onPointerDown? })`. Group diletakkan di `[x, elevationCm, z]` dengan `rotation-y`, dan tiap part jadi `<mesh castShadow receiveShadow><boxGeometry/><meshStandardMaterial color emissive=tint/>`.

- [ ] **Step 1:** Buat `FurnitureMesh`, dengan pola material dan tint dari `ShelfMesh`.
- [ ] **Step 2:** Di `Scene.tsx`, `Drag` dan `preview` mendapat `kind: 'shelf' | 'furniture'`. `useFrame` menjepit furnitur dengan `sanitizeFurniture({...item, position: snapPosition(...)}, room).position`. `pointerup` memanggil `updateShelf` atau `updateFurniture` sesuai jenis. `onFurnitureDown` melakukan hal yang sama dengan `onShelfDown`, tapi pakai `selectFurniture`. Di luar mode Tata, `onFurnitureDown` tidak berbuat apa-apa dan **tidak** `stopPropagation`. Tint hijau (`TINT_SELECTED`) hanya di mode Tata, untuk barang yang terpilih.
- [ ] **Step 3:** Jalankan `npm test && npm run build` → PASS. **Commit** dalam dua commit: `feat: draw furniture from boxes` (FurnitureMesh) lalu `feat: pick and drag furniture in Tata mode` (Scene).

### Task 8: Menu tambah dan panel

**Files:**
- Create: `src/ui/room/AddFurnitureMenu.tsx`, `src/ui/room/FurniturePanel.tsx`
- Modify: `src/ui/room/RoomPage.tsx`
- Test: `tests/ui/furniture.test.tsx` (setup `resetAll` dari `tests/ui/helpers.ts`, seperti `roomControls.test.tsx`)

**Interfaces:**
- Consumes: aksi store dari Task 4, uiStore dari Task 5, `FURNITURE_PRESETS`, `FURNITURE_MIN_CM`/`MAX`, `snapRotation`, `NumberField`
- Produces:
  - `AddFurnitureMenu` dengan tombol `Tambah furnitur` dan 10 `menuitem` berlabel preset. Setelah memilih: `setMode('tata')`, `selectFurniture(id)`.
  - `FurniturePanel` berisi judul = label jenis, `NumberField` dengan label `Lebar`, `Dalam`, `Tinggi` (cm, 1–500), `Rotasi` beserta tombol `Putar kiri 15°`/`Putar kanan 15°`, `Ketinggian dari lantai` (0–tinggi ruang), input warna `aria-label="Warna furnitur"`, serta tombol `Duplikat` dan `Hapus furnitur` (tanpa konfirmasi; setelah hapus `selectFurniture(null)`).
  - `RoomPage` menaruh `<AddFurnitureMenu />` setelah `<AddShelfMenu />`. Bila `mode === 'tata'` dan furnitur terpilih ada: `<aside className="sheet sheet-right" aria-label="Pengaturan furnitur"><FurniturePanel/></aside>`.

- [ ] **Step 1: Tes gagal:**
  - Klik `Tambah furnitur` → `Sofa` → ada sofa di store, dan `selectedFurnitureId` = id-nya (`waitFor`).
  - Render `FurniturePanel` dengan meja terpilih. Ubah `Lebar` jadi `150{Enter}` → `widthCm === 150`. Klik `Putar kanan 15°` → `rotationY === 15`. Klik `Hapus furnitur` → store kosong, `selectedFurnitureId === null`.
- [ ] **Step 2:** FAIL → **Commit** `test: add and edit furniture from the room panels`.
- [ ] **Step 3:** Implementasikan `AddFurnitureMenu` → **commit** `feat: Tambah furnitur menu`. Implementasikan `FurniturePanel` + `RoomPage` → **commit** `feat: furniture panel in Tata mode`. Sebelum tiap commit, jalankan `npm test && npm run build`.

### Task 9: Verifikasi dan PR

- [ ] **Step 1:** Jalankan `npm test && npm run build` → semua PASS.
- [ ] **Step 2:** Jalankan `preview_start {name: 'preview'}` (port 4173). Tambah satu barang dari tiap jenis, lalu ambil screenshot. Seret satu barang ke dinding: barang berhenti di dinding. Ubah L/D/T dan rotasi. Muat ulang halaman: barang masih ada. Pindah ke mode Isi dengan furnitur menutupi rak: slot masih bisa diklik. Jelajahi: kasur menghalangi, karpet tidak. Cek `read_console_messages` tanpa galat.
- [ ] **Step 3:** `git push -u origin feat/furniture`. Buka PR ke `main` lewat GitHub di browser pane. Deskripsi PR tanpa atribusi Claude.
