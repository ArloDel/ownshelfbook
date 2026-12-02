# Koleksi bergaya katalog — analisa & task

> Status: **selesai 2026-12-02** (T1–T7). Yang ditunda dicatat di [backlog](2026-11-30-backlog.md), bagian 6.

## Maksud
Koleksi dibuka seperti katalog produk:
1. **Pilih jenis** dulu: Komik atau Buku.
2. **Daftar seri** dalam jenis itu (Bleach, Naruto, One Piece, …), tampil sebagai kotak-kotak bersampul depan.
3. **Masuk ke seri** → baru terlihat volume-volume yang dimiliki.

## Keadaan sekarang
- `CollectionPage.tsx`: satu daftar panjang. Semua kelompok (`groupBooks`, kunci `series ?? title`) terbuka sekaligus, tiap buku satu baris. Filter Jenis + Status, kotak "Cari seri", centang + hapus massal, `StatsPanel`, `SeriesProgress` ("Belum ada vol …", "Terbit s/d"), `SpineImageButton`.
- Jenis (`type: 'komik' | 'buku'`) ada **per buku**, bukan per seri.
- Sampul depan (`fronts`) disimpan **per buku** (`bookId`), bukan per seri. Gambar punggung (`covers`) per seri.
- Navigasi halaman memakai `uiStore.page` (tanpa router).
- Kotak cari atas memilih seri → `setCollectionQuery(nama, exact=true)` → daftar disaring ke seri itu.

## Yang terdampak
| Bagian | Dampak |
|---|---|
| `uiStore` | state baru: jenis yang dibuka + seri yang dibuka |
| `CollectionPage` | dipecah jadi 3 tampilan: jenis → kisi seri → detail seri |
| `domain/` | fungsi murni: ringkasan seri per jenis (nama, jumlah, sampul) |
| `SearchBox` | pilih seri → langsung buka detail seri (ganti `collectionExact`) |
| Hapus massal, filter Status, cari | pindah tempat: kisi seri atau detail seri |
| `styles.css` | kisi kartu sampul, responsif |
| Tes UI (`collection`, `search`, `bulkDelete`, `missingVolumes`, `bookFront`) | banyak yang menulis ulang alur klik |

## Usulan keputusan (bisa dikoreksi)
- **Sampul seri** = sampul depan volume terkecil yang punya gambar. Tak ada gambar → kartu warna buku + nama seri.
- **Jenis seri** = jenis volume terbanyak. Seri campur (jarang) tetap muncul di satu tempat saja.
- **Buku tunggal** (tanpa `series`) tampil sebagai kartu juga; kliknya membuka detail berisi satu buku.
- **Navigasi** di `uiStore` (`collectionType`, `openSeries`), bukan router. Tombol kembali + remah roti "Koleksi › Komik › Naruto".
- **Detail seri** memakai isi kepala kelompok yang sudah ada (progres volume, Terbit s/d, gambar punggung) + daftar volume. Volume tampil sebagai kisi sampul kecil; volume hilang tampil sebagai kotak kosong bernomor.
- **Kisi seri** dapat: jumlah buku, tanda "Belum lengkap", dan cari seri. Statistik tetap di halaman jenis.
- **Hapus massal** pindah ke detail seri (pilih volume). Hapus seri utuh dari kisi = nanti.

## Pertanyaan (semua sudah dijawab)
1. ~~Halaman pertama: kartu besar atau tab?~~ **Dijawab:** tab Komik | Buku di atas kisi seri.
2. ~~Bagian Buku: kartu atau daftar?~~ **Dijawab:** kartu seperti Komik (per seri/judul; buku tunggal → detail berisi satu buku).
3. ~~Volume: kisi atau baris?~~ **Dijawab:** kisi sampul kecil; volume hilang = kotak kosong bernomor; edit/hapus muncul saat hover, centang di pojok sampul.

## Task (urutan pengerjaan)
**Urutan (terberat dulu, 2026-12-02):** T4 → T3 → T5 → T6 → T2 → T7. T2 dikerjakan sebelum T5 karena T5 memakainya; T7 selalu terakhir.

Tiap task = beberapa commit kecil (`test:` → `feat:` → `refactor:`).

### T1. Domain: ringkasan seri
- [x] `test:` + `feat:` `seriesCards(books, fronts, lastPublished)` → `SeriesCard[]` (semua jenis; UI menyaring per tab). Selesai 2026-12-02 — plan: [2026-12-02-t1-series-cards.md](2026-12-02-t1-series-cards.md).
  - Keputusan: buku seri tanpa nomor volume tetap diurutkan sebelum vol 1 (sama dengan daftar lama), jadi sampul/warnanya bisa dipakai kartu.

### T2. State navigasi
- [x] `test:` + `feat:` `uiStore`: `collectionType: 'komik' | 'buku'`, `openSeries: string | null`, `openSeriesView(name)`, `closeSeries()`.
- [x] `refactor:` hapus `collectionExact` bila sudah tergantikan `openSeries`.
  - Selesai 2026-12-02: ditambah `setCollectionType`; `closeSeries(type?)` kembali ke tab jenis seri itu.

### T3. Kisi seri
- [x] `feat:` komponen `SeriesGrid` + `SeriesCard` (sampul, nama, jumlah, tanda belum lengkap).
- [x] `feat:` tab Komik | Buku (pakai `Tabs` dari `components/ui`).
- [x] `feat:` kotak cari menyaring kartu (pakai `matchesGroup`).
- [x] `style:` kisi responsif, rasio sampul tetap.
  - Selesai 2026-12-02: `SeriesGrid({ type, onTypeChange, query, onOpen })`, belum dipasang di `CollectionPage` (T5). Angka di tab = jumlah kartu yang cocok dengan pencarian. `groupBooks` sudah pindah ke `domain/series.ts`.

### T4. Detail seri
- [x] `feat:` komponen `SeriesDetail`: kepala (nama, `SeriesProgress`, `SpineImageButton`), tombol kembali.
- [x] `feat:` kartu volume (sampul, nomor, status rak; edit/hapus saat hover) — ganti baris dari `CollectionPage`.
- [x] `feat:` centang + hapus massal di dalam seri.
- [x] `feat:` volume sebagai kisi sampul + kotak kosong bernomor untuk volume hilang.
  - Selesai 2026-12-02: `SeriesDetail({ name, onBack })`, belum dipasang di `CollectionPage` (T5). Remah roti dan filter Status menunggu T5. Kotak kosong maksimal 200, sisanya ditulis sebagai rentang ("Belum ada juga: vol 204–9999").

### T5. Rangkai ulang `CollectionPage`
- [x] `refactor:` `CollectionPage` memilih tampilan dari `uiStore` (kisi atau detail); toolbar Tambah buku / Tambah berseri tetap.
- [x] `feat:` buku/seri baru dari formulir → buka seri itu (opsional, enak dipakai).
- [x] `test:` tulis ulang tes UI yang terdampak.

**Catatan review T4 untuk T5:**
- [x] `test:` + `fix:` sesudah edit, bila buku terakhir di halaman seri pindah nama (judul/seri diganti), buka `seriesKey` barunya. Sekarang halaman jadi kosong.
- [x] Pasang dengan `<SeriesDetail key={name} …>` supaya formulir dan pilihan seri lama tidak terbawa.
- [ ] (nanti) fokus keyboard hilang sesudah `ConfirmDialog` atau `BookForm` ditutup; dialog ini dipakai di tempat lain juga.

**Catatan review T3 untuk T5:**
- [x] `test:` + `fix:` buka seri → gulir ke atas dan fokus ke judul; Kembali → posisi gulir dan fokus kembali ke kartu tadi. Wadah gulir `.page-collection` sama untuk kedua tampilan; di layar ≤700px yang bergulir adalah jendela.
- [x] `test:` + `feat:` filter Status menyaring **kartu**, bukan buku: kartu dibuat dari semua buku dulu, supaya jumlah, jenis, dan "Belum lengkap" tetap benar.
- [x] Koleksi kosong: tampilkan satu pesan saja ("Koleksimu masih kosong"), bukan bersama "Belum ada komik."
- [x] Ukur kecepatan mengetik di kotak cari dengan banyak sampul; bila lambat, coba `useDeferredValue` dulu.
- [ ] (nanti) tombol Tab melewati pesan tab kosong; kontras tab tidak aktif 4,46:1 (komponen `tabs.tsx`, dipakai juga di atas).
- Selesai 2026-12-02. 300 kartu bersampul: 19–82 ms per ketikan, jadi `useDeferredValue` tidak dipakai. Centang dan hapus lintas seri dihapus bersama daftar lama (sesuai keputusan desain).

### T6. Kotak cari atas
- [x] `test:` + `feat:` pilih seri di `SearchBox` → `setPage('collection')` + buka jenis & detail seri itu. Tab mengikuti jenis **seri** (`SeriesCard.type`), bukan jenis buku yang diklik; berlaku juga sesudah simpan formulir (T5).
  - Selesai 2026-12-02, dikerjakan bersama T5: `collectionExact` hilang, jadi kotak cari harus membuka halaman seri.

### T7. Cek akhir
- [x] Cek di browser: Komik → Naruto → volume → kembali; seri tanpa sampul; layar sempit.
- [x] `docs:` perbarui backlog.
- [x] `docs:` perbarui `.superdesign/design-system.md`: bagian Koleksi masih menjelaskan daftar lama (baris 40px, filter Jenis).

## Bukan tujuan (sekarang)
- Router/URL per seri (tombol back browser).
- Sampul seri yang dipilih manual (beda dari sampul volume 1).
- Hapus seri utuh dari kisi.
