# Cari seri di Koleksi — desain

## Maksud dan alasan
Kalau koleksi sudah banyak, mencari satu seri di halaman Koleksi berarti menggulir daftar panjang. Kotak cari di atas hanya memberi hasil per volume dan membawa ke Ruangan. Pemilik ingin cepat menemukan **satu seri utuh** untuk **mengurusnya**: melihat volume yang kurang, mengisi "Terbit s/d", mengedit, atau memilih semua untuk dihapus.

## Tujuan
- **A.** Kotak "Cari seri…" di toolbar Koleksi. Kelompok tersaring langsung saat mengetik. Kelompok cocok bila nama kelompok (`series ?? title`), judul, atau penulis salah satu bukunya memuat teks yang diketik (tanpa beda huruf besar/kecil). Kelompok yang cocok tampil utuh.
- **C.** Kotak cari atas juga memberi hasil **seri**, di atas hasil volume: "Seri: Naruto · 72 buku". Memilihnya membuka Koleksi dengan kotak "Cari seri" terisi nama seri itu.

## Bukan tujuan
- Melipat kelompok (cara B) — nanti bila daftar masih terasa panjang.
- Menyorot semua volume seri di Ruangan.

## Anti-tujuan
- Filter lain (Jenis, Status) atau "pilih semua yang tampil" jadi ikut buku yang tersembunyi oleh pencarian.

## Batasan
- Kunci kelompok sudah `series ?? title` (`groupBooks`, `seriesKey`).
- Pilih-hapus sudah hanya menghitung buku yang tampil (`shownIds`).

## Pendekatan
- **A + C — dipilih pemilik.** A menyelesaikan masalah inti; C menumpang di A.
- B (lipat kelompok) — ditunda.
- Sorot di Ruangan — bukan yang dibutuhkan (tujuannya mengurus data).

## Rincian
- **Domain:** `src/domain/search.ts` dapat fungsi murni:
  - `matchesGroup(name, books, query)` → kelompok cocok atau tidak (dipakai A).
  - `searchSeries(books, query, limit = 5)` → `{ name, count }[]` untuk C; hanya buku yang punya `series` (buku tunggal sudah muncul di hasil volume); urut nama.
- **Store:** `uiStore` dapat `collectionQuery` + `setCollectionQuery`, supaya C bisa mengisi kotak A dari halaman lain. Teks tetap ada saat pindah halaman.
- **A di UI:** input `type="search"` di toolbar, label "Cari seri". Jumlah di judul tetap total buku. Tidak ada yang cocok → "Tidak ada seri yang cocok."
- **C di UI:** daftar gabungan (seri dulu, lalu volume) dengan navigasi panah/Enter yang sama. Pilih seri → `setPage('collection')`, `setCollectionQuery(nama)`, kotak atas dikosongkan.

## Diserahkan ke pembangun (keputusan saya)
- Pencocokan C memakai teks yang sama dengan A, jadi nama seri yang terkandung di seri lain (mis. "Naruto" di "Boruto: Naruto Next Generations") ikut tampil. Diterima: jarang dan tetap mudah dilihat.
- Maksimal 5 hasil seri di kotak atas.
