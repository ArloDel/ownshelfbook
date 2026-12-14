# Furnitur di ruang 3D

## Tujuan

Supaya ruang terasa seperti kamar asli. Ruang tidak dipakai untuk merencanakan kamar sungguhan, jadi bentuk cukup mirip. Ukuran tetap bisa diatur bebas.

- **Tujuan:** furnitur bisa ditambah, diubah ukurannya, diputar, dipindah, diduplikat, dan dihapus di mode Tata. Furnitur tersimpan di IndexedDB, ikut cadangan, dan ikut sinkron.
- **Bukan tujuan:** pegangan ubah ukuran di 3D, model 3D sungguhan atau tekstur, cahaya dari lampu lantai, tanda merah tumpang-tindih untuk furnitur, dan menaruh buku di furnitur.
- **Anti-tujuan:** mengganggu rak dan buku, misalnya slot jadi tidak bisa diklik di mode Isi, atau data rak dan buku berubah saat impor.

## Pendekatan

- **A. Jenis `Furniture` baru, disimpan sebagai satu daftar di `meta` (kunci `'furniture'`).** Dipilih. Dexie tidak perlu naik versi. Setiap perubahan menulis ulang seluruh daftar, dan itu murah untuk puluhan barang.
- B. Jenis yang sama di tabel Dexie sendiri (v6). Lebih mirip rak, tapi perlu naik versi dan lebih banyak fungsi repo. Untungnya baru terasa kalau barangnya ratusan.
- C. Furnitur sebagai model rak. Ditolak: slot dan buku akan penuh pengecualian.

## Model data (`src/domain/types.ts`)

```ts
export type FurnitureKind = 'meja' | 'kursi' | 'kasur' | 'lemari' | 'tv' | 'sofa' | 'karpet' | 'lampu' | 'nakas' | 'tanaman';
export interface Furniture {
  id: string;
  kind: FurnitureKind;
  position: { x: number; z: number };
  rotationY: number;
  elevationCm: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
}
```

`AppData.furniture?: Furniture[]`. Bila tidak ada, furnitur yang sudah tersimpan tetap ada (pola yang sama dengan `covers`).

## Jenis, ukuran bawaan, dan bentuk (`src/domain/furniture.ts`)

Ukuran ditulis L × D × T dalam cm. Bentuk dibuat dari fungsi murni `furnitureParts(f)`, yang mengembalikan daftar kotak `{ key, position, size, color }` dalam cm lokal: titik asal di tengah tapak, di dasar. Proporsi kotak ikut skala L/D/T. Warna utama = `f.color`. Warna aksen tetap.

| Jenis | Label | L×D×T bawaan | Kotak |
|---|---|---|---|
| meja | Meja | 120×60×75 | daun meja + 4 kaki |
| kursi | Kursi | 45×50×90 | dudukan (~45% tinggi) + 4 kaki + sandaran |
| kasur | Tempat tidur | 160×200×50 | rangka + kasur putih + sandaran kepala lebih tinggi (~2× tinggi) di belakang |
| lemari | Lemari | 100×55×200 | badan + garis pintu tengah + 2 gagang |
| tv | TV | 120×8×70 | layar hitam + bingkai tipis; ketinggian bawaan 50 |
| sofa | Sofa | 200×90×80 | alas dudukan + sandaran + 2 lengan |
| karpet | Karpet | 200×140×1 | satu lempeng tipis |
| lampu | Lampu lantai | 35×35×160 | alas + tiang + kap terang |
| nakas | Nakas | 45×40×55 | badan + garis laci + gagang |
| tanaman | Tanaman | 40×40×100 | pot + 2 kotak daun hijau |

Catatan: sandaran kepala kasur dibuat dari tinggi, jadi T kasur = tinggi sandaran, dan kasurnya sendiri ±50% T. Rincian proporsi diserahkan ke pembuat. Syaratnya, kotak tidak keluar dari L×D×T.

Ukuran tiap sisi dijepit ke 1–500 cm. Ketinggian dijepit ke 0–tinggi ruang.

## Penyimpanan

- `repo.saveFurniture(list)` menjalankan `db.meta.put({ key: 'furniture', value: list })`. `loadAll` membaca baris itu (bila tidak ada = `[]`). `replaceAll` menulis daftar hanya bila diberikan. Perlu diingat bahwa `replaceAll` mengosongkan `meta`, jadi furnitur lama harus ditulis kembali bila `d.furniture` tidak ada.
- Store (`dataStore.ts`) mendapat `furniture: Furniture[]` serta `addFurniture(kind) → id`, `updateFurniture(id, patch)`, `duplicateFurniture(id) → id`, dan `deleteFurniture(id)`. Semua lewat `commit` (optimistis, dibatalkan bila gagal). Patch posisi dan ukuran dijepit ke dalam ruang.
- `exportData` menyertakan `furniture`. `sync.ts` `DATA_KEYS` mendapat `'furniture'`. Supabase tidak berubah, karena furnitur ikut di jsonb.

## Cadangan (`backup.ts`)

- `BACKUP_VERSION = 4`. Versi 1–4 diterima. Cadangan versi 1–3 tidak punya `furniture`, jadi furnitur tersimpan tetap ada.
- `checkFurniture` memeriksa bentuk data: jenis dikenal, angka terhingga, dan warna berupa string. Bila tidak valid, muncul galat "furnitur ke-n".
- `normaliseImport` menolak id ganda, menjepit ukuran, rotasi, dan ketinggian, lalu menjepit posisi ke dalam ruang.

## Ruang 3D dan mode Tata

- `FurnitureMesh` menggambar kotak dari `furnitureParts`, dengan `castShadow`/`receiveShadow`. Tint hijau dipakai saat furnitur dipilih di mode Tata.
- **Pilih:** `uiStore.selectedFurnitureId`. Memilih furnitur melepas rak dan slot. Memilih rak melepas furnitur. Klik lantai melepas keduanya.
- **Pindah:** seret seperti rak. Kode seret di `Scene.tsx` dibuat umum untuk dua jenis benda, dengan snap 5 cm dan jepit ke dinding ruang. Fungsi jepit dan AABB di `shelves.ts` dibuat menerima ukuran tapak, bukan hanya `Shelf`.
- **Tambah:** tombol "Tambah furnitur" (dropdown, berisi 10 jenis) di sebelah "Tambah rak". Barang baru muncul di tengah ruang, mode beralih ke Tata, dan barang itu langsung dipilih.
- **Panel kanan `FurniturePanel`:** label jenis, Lebar, Dalam, Tinggi, Rotasi (±15° dan angka), Ketinggian dari lantai, Warna, Duplikat, Hapus (tanpa konfirmasi, karena tidak ada buku yang hilang).
- **Mode Isi:** furnitur terlihat, tapi tidak bereaksi pada klik, dan slot rak tetap bisa diklik.
- **Jelajahi:** furnitur menghalangi jalan, kecuali karpet dan barang dengan ketinggian ≥ 100 cm (misalnya TV di dinding). `walk.ts` `isBlocked` menerima daftar tapak, bukan hanya rak.
- Tanda tumpang-tindih tetap hanya antar rak. Kursi di bawah meja atau karpet di bawah semua barang itu wajar.

## Tes (`tests/`)

- domain: `createFurniture` bawaan per jenis; `furnitureParts` tetap di dalam L×D×T untuk tiap jenis.
- backup: furnitur bolak-balik; versi 3 tanpa furnitur diterima; furnitur rusak ditolak.
- store: tambah, ubah (dijepit), duplikat, dan hapus tersimpan; impor tanpa furnitur mempertahankan furnitur; ekspor menyertakannya.
- persistence: `loadAll` atau `replaceAll` dengan furnitur.
- walk: furnitur menghalangi, karpet tidak.

## Diserahkan ke pembuat

Proporsi kotak tiap jenis, warna bawaan, dan tata letak panel (ikuti gaya `ShelfPanel`).
