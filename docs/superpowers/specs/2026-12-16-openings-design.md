# Pintu dan jendela di ruang 3D

## Tujuan

Supaya ruang terasa seperti kamar asli. Pintu dan jendela adalah bagian kamar yang paling terasa hilang. Pengaturannya minimal setara furnitur.

- **Tujuan:**
  - Pintu dan jendela bisa ditambah, dipindah sepanjang dinding, dipindah ke dinding lain, diubah ukurannya, diwarnai, diduplikat, dan dihapus di mode Tata.
  - Dinding benar-benar berlubang. Jendela tembus pandang ke langit.
  - Data tersimpan di IndexedDB, ikut cadangan, dan ikut sinkron.
- **Bukan tujuan:**
  - pintu yang bisa dibuka atau ditutup (pintu statis);
  - ruangan di balik pintu;
  - keluar ruangan saat Jelajahi;
  - tirai atau gorden;
  - bayangan dari cahaya jendela.
- **Anti-tujuan:**
  - mengganggu rak, buku, atau furnitur;
  - tampilan putar biasa berubah, misalnya dinding depan atau kanan tiba-tiba menutup pandangan;
  - ruang jadi berat atau patah-patah.

## Keputusan yang sudah diambil pengguna

1. **Dinding:** bukaan boleh di keempat dinding.
   - Dinding belakang dan kiri selalu tampil.
   - Dinding depan dan kanan tetap hanya tampil saat Jelajahi, sama seperti sekarang (`roomWalls`). Di mode Tata, bukaan di dinding itu ditandai garis tipis di lantai, di sepanjang kaki dindingnya, selebar bukaan.
2. **Lubang asli:** dinding dilubangi, bukan ditempeli panel.
   - Di luar dinding ada bidang langit: biru muda di siang hari, gelap saat Lampu malam.
   - Bukaan yang tumpang-tindih di dinding yang sama ditandai merah.
3. **Jenis:** pintu tunggal, pintu ganda, pintu geser, jendela biasa (dua daun), jendela lebar, dan jendela bulat.
4. **Pintu statis.** Daun pintu digambar terbuka sekitar 20° sesuai engsel dan arah bukanya.
5. **Pendekatan 1:** jenis data sendiri, `Opening`. Lihat Pendekatan.

## Pendekatan

- **1. Jenis `Opening` sendiri, disimpan sebagai satu daftar di `meta` (kunci `'openings'`).** Dipilih. Cara ini meniru pola furnitur yang sudah teruji. Bukaan menempel di dinding dan tidak berputar bebas, jadi pantas punya bentuk data sendiri.
- 2. Sebagai jenis furnitur. Ditolak: furnitur bergerak bebas dengan rotasi, jadi akan butuh banyak pengecualian.
- 3. Disimpan di dalam `Room`. Ditolak: `Room` dipakai di banyak tempat hanya sebagai ukuran ruangan.

## Model data (`src/domain/types.ts`)

```ts
export type WallSide = 'back' | 'left' | 'front' | 'right';
export type OpeningKind = 'pintu' | 'pintu-ganda' | 'pintu-geser' | 'jendela' | 'jendela-lebar' | 'jendela-bulat';
export interface Opening {
  id: string;
  kind: OpeningKind;
  wall: WallSide;
  /** Centre along the wall, in room cm: x for back/front, z for left/right. */
  alongCm: number;
  widthCm: number;
  heightCm: number;
  /** Bottom edge above the floor. Always 0 for doors. */
  elevationCm: number;
  /** Frame colour, #rrggbb. */
  color: string;
  /** Doors with hinges only (pintu, pintu-ganda): hinge side and swing, as seen from inside the room facing the wall. */
  hinge?: 'left' | 'right';
  swing?: 'in' | 'out';
}
```

`AppData.openings?: Opening[]`. Bila tidak ada, bukaan yang sudah tersimpan tetap ada (pola yang sama dengan furnitur).

## Jenis dan bawaan (`src/domain/openings.ts`)

| Jenis | Label | L × T | Dari lantai | Lainnya |
|---|---|---|---|---|
| pintu | Pintu | 90 × 210 | 0 | hinge left, swing in |
| pintu-ganda | Pintu ganda | 160 × 210 | 0 | swing in (engsel di kedua sisi; `hinge` diabaikan) |
| pintu-geser | Pintu geser | 180 × 210 | 0 | tanpa engsel |
| jendela | Jendela | 100 × 120 | 90 | dua daun kaca, satu tiang tengah |
| jendela-lebar | Jendela lebar | 200 × 140 | 70 | tiga daun kaca |
| jendela-bulat | Jendela bulat | 70 × 70 | 140 | lubang bulat; tinggi selalu = lebar |

- **Warna kusen bawaan:** `#f4efe6` (putih hangat).
- **Batas ukuran:**
  - lebar 30 sampai (panjang dinding − 20);
  - tinggi 30 sampai (tinggi ruang − 10);
  - ketinggian jendela 0 sampai (tinggi ruang − 10 − tinggi).
- **Pintu:** `elevationCm` selalu 0, dan isian ketinggian tidak ditampilkan.
- **`alongCm`:** dijepit agar seluruh lebar bukaan berada di dalam dinding, dengan jarak minimal 5 cm dari sudut.
- **Penjepit:** `sanitizeOpening(o, room)` menjepit semua angka di atas dan mengisi nilai yang tidak terhingga dengan bawaan. Dipakai oleh store, impor, dan `setRoom`.

## Dinding berlubang (`RoomMesh.tsx`)

Dinding yang tampil dibuat dari `THREE.Shape` yang di-extrude setebal `WALL` (4 cm), bukan lagi dari `boxGeometry`.

- **Jendela:** menjadi `holes` di dalam bentuk dinding. Bentuknya persegi panjang, atau lingkaran untuk jendela bulat.
- **Pintu:** menyentuh lantai, jadi tidak bisa menjadi `hole`. Garis luar dinding ditarik memutar mengikuti takik pintu di bagian bawah.
- **Fungsi murni yang dites:** `wallOpenings(room, wall, openings)` mengembalikan daftar lubang dalam koordinat 2D dinding, lalu dipakai mesh untuk membangun bentuknya. Bukaan yang tumpang-tindih dengan bukaan sebelumnya (urut daftar) tidak dilubangi. Bukaan itu tetap digambar dan ditandai merah di Tata, supaya triangulasi tidak rusak.
- **Plafon:** tetap balok.
- **Plint (baseboard):** dipotong di setiap pintu.
- **Bidang langit:** satu bidang besar tak terkena cahaya di belakang setiap dinding yang punya bukaan, sedikit di luar dinding. Warnanya `#bcd9f2` di siang hari dan `#141a2b` saat Lampu malam.

## Bentuk bukaan (`OpeningMesh.tsx`)

Kotak-kotak di posisi lubang:

- **Kusen:** 6 cm, sedikit lebih tebal dari dinding.
- **Pintu tunggal:** satu daun berputar 20° pada engselnya, ke arah `swing`.
- **Pintu ganda:** dua daun, masing-masing 20°.
- **Pintu geser:** dua panel sejajar, satu bergeser setengah, plus rel atas.
- **Jendela:**
  - kaca (`meshStandardMaterial` transparan, opacity ±0.25, kebiruan) dan tiang pembagi;
  - jendela bulat: kusen cincin (`torusGeometry`) dan kaca berbentuk cakram.

Tint: hijau saat dipilih, merah saat tumpang-tindih (warna sama dengan rak).

## Cahaya (`Lights.tsx`)

- Di siang hari, tiap jendela, maksimal 4 menurut urutan daftar, menambah satu `spotLight` hangat lembut dari luar jendela yang mengarah ke lantai di depannya, tanpa bayangan. Hasilnya petak terang di depan jendela.
- Saat Lampu malam, cahaya ini mati.
- Matahari dan cahaya lain tetap seperti sekarang.

## Jelajahi (`walk.ts`)

Tidak ada perubahan. Dinding sudah menghalangi lewat batas ruang, dan orang tidak bisa keluar ruangan, jadi lubang pintu tidak perlu aturan khusus.

## Tanda tabrakan di mode Tata

- **Area buka pintu:** persegi panjang di lantai, di depan pintu di sisi dalam ruangan, selebar pintu.
  - Dalamnya: pintu tunggal = lebar daun; pintu ganda = setengah lebar; pintu geser = 30 cm.
  - Untuk pintu `swing: 'out'`, dalamnya 30 cm.
- Rak atau furnitur yang tapaknya mengenai area buka pintu ditandai merah. Pengecualian: karpet, dan barang dengan ketinggian ≥ 100 cm.
  - Furnitur sekarang mendapat tint merah. Sebelumnya furnitur hanya punya tint hijau.
- Jendela tidak memberi tanda ke rak atau furnitur.
- Bukaan yang tumpang-tindih dengan bukaan lain di dinding yang sama ditandai merah.
- **Fungsi murni:** `doorZone(o, room)`, `blockedByDoors(things, openings, room) → Set<id>`, dan `overlappingOpenings(openings) → Set<id>`.

## Penyimpanan, sinkron, dan cadangan

- **Repo:** `repo.saveOpenings(list)` menulis kunci meta `'openings'`.
  - `loadAll` membaca bukaan (bila tidak ada = `[]`).
  - `replaceAll` mempertahankan bukaan lama bila `d.openings` tidak ada.
- **Store (`dataStore.ts`):**
  - mendapat `openings`, `addOpening(kind) → id`, `updateOpening(id, patch)`, `duplicateOpening(id) → id`, dan `deleteOpening(id)`;
  - semua lewat `commit`, dan rollback ikut mengembalikan bukaan;
  - patch dijepit dengan `sanitizeOpening`;
  - `duplicateOpening` menggeser salinan 20 cm sepanjang dinding;
  - `setRoom` menjepit ulang semua bukaan;
  - `exportData` menyertakan bukaan;
  - `normaliseImport` menolak id ganda.
- **Sinkron:** `sync.ts` `DATA_KEYS` mendapat `'openings'`. Supabase tidak berubah.
- **Cadangan (`backup.ts`):**
  - `BACKUP_VERSION = 5`, dan versi 1–5 diterima;
  - `checkOpening` memeriksa jenis yang dikenal, dinding yang dikenal, angka yang terhingga, warna hex, serta `hinge` dan `swing` bila ada;
  - galat "daftar bukaan" atau "bukaan ke-n".

## UI

- **Pilih:** `uiStore.selectedOpeningId`. Memilih bukaan melepas rak, slot, dan furnitur, dan sebaliknya.
  - Bukaan di dinding depan atau kanan dipilih lewat garis lantainya di Tata.
- **Tambah:** tombol "Tambah pintu/jendela" (dropdown, 6 jenis) di sebelah "Tambah furnitur".
  - Bukaan baru dipasang di tengah dinding belakang.
  - Kalau tempat itu terisi, bukaan bergeser ke tempat kosong pertama sepanjang dinding belakang. Kalau tidak ada tempat kosong, bukaan tetap di tengah dan ditandai merah.
  - Mode beralih ke Tata, dan bukaan langsung dipilih.
- **Pindah:** seret di mode Tata.
  - Titik di lantai diproyeksikan ke sumbu dindingnya, dengan snap 5 cm.
  - Bukaan tidak berpindah dinding saat diseret.
- **Panel kanan `OpeningPanel`:**
  - label jenis dan baris ukuran;
  - Dinding (pilihan: Belakang/Kiri/Depan/Kanan);
  - Posisi sepanjang dinding;
  - Lebar dan Tinggi (jendela bulat hanya punya Diameter);
  - Ketinggian dari lantai, khusus jendela;
  - Engsel (Kiri/Kanan), khusus pintu tunggal;
  - Arah buka (Ke dalam/Ke luar), khusus pintu tunggal dan ganda;
  - Warna kusen, Duplikat, dan Hapus (tanpa konfirmasi).
- **Mode Isi dan Jelajahi:** bukaan tidak bereaksi pada klik, dan slot rak tetap bisa diklik.

## Tes (`tests/`)

- **domain:**
  - bawaan per jenis;
  - `sanitizeOpening`: jepit lebar, tinggi, ketinggian, dan posisi; pintu elevasi 0; jendela bulat tinggi = lebar;
  - `wallOpenings`: lubang di koordinat yang benar, dan yang tumpang-tindih dilewati;
  - `doorZone` dan `blockedByDoors`, termasuk karpet dikecualikan;
  - `overlappingOpenings`.
- **backup:** bolak-balik v5; v4 tanpa bukaan diterima; bukaan rusak ditolak.
- **persistence dan store:** tambah, ubah (dijepit), duplikat, hapus, `setRoom` menjepit ulang, impor tanpa bukaan mempertahankan bukaan, ekspor menyertakannya, rollback.
- **ui:** menu 6 jenis menambah dan memilih; panel menampilkan isian yang sesuai jenis; Hapus berfungsi.

## Aturan commit

Commit kecil dan setiap commit hijau, kecuali commit `test:` yang sengaja merah. Refactor dilakukan **sebelum** commit `test:` sebuah tugas, tidak sesudahnya, supaya tidak ada commit `refactor:` yang merah. Tanpa atribusi Claude.

## Penjelasan tambahan (setelah tinjauan)

- **Dinding depan dan kanan di mode Tata.** Yang digambar hanya garis lantai dan area buka pintunya, termasuk tint merah. `OpeningMesh` dan bidang langit untuk dinding itu digambar hanya saat dindingnya tampil (Jelajahi). Ini mengikuti keputusan pengguna nomor 1.
- **Tumpang-tindih bukaan (call pembuat dokumen):** dihitung dari persegi panjang 2D di dinding (sepanjang dinding × ketinggian), ditambah jarak 5 cm. Jadi jendela tinggi di atas pintu pendek tidak dianggap tumpang-tindih.
- **Tapak di `blockedByDoors` (call):** memakai tapak yang ikut berputar, sama dengan aturan tabrakan Jelajahi, bukan kotak sumbu. Tanda merah hanya di mode Tata.
- **Ruang mengecil (call):** bukaan selalu dijepit, tidak pernah dihapus. Bila batas atas lebih kecil dari minimum 30 cm, minimum yang menang. Lubang yang tetap tidak muat dilewati oleh `wallOpenings`, sama seperti lubang yang tumpang-tindih.
- **Koordinat `wallOpenings` (call):** berpusat di ruangan, dalam cm ruangan: sumbu sepanjang dinding = `alongCm`, dan y = tinggi dari lantai. Konversi ke koordinat lokal dinding dilakukan di mesh.
- **Sinkron:** seluruh cadangan dikirim sebagai satu jsonb, jadi bukaan ikut aturan tulisan-terakhir-menang seperti furnitur. Skema Supabase tidak berubah.
- **Cahaya jendela (call):** batas 4 dihitung dari semua jendela di keempat dinding, karena cahayanya tetap masuk ruangan.

## Diserahkan ke pembuat

- proporsi kusen dan daun pintu;
- warna kaca;
- intensitas dan sudut cahaya jendela;
- cara menelusuri garis luar dinding dengan takik pintu;
- tata letak panel (ikuti gaya `FurniturePanel`).
