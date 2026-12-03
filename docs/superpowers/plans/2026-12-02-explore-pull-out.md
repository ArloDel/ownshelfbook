# Buku keluar dari rak saat Jelajahi — task

> Status: **selesai 2026-12-03.** Pemilik memilih pendekatan A (2026-12-02). Usulan perilaku dipakai sejak pemilik meminta T1 dikerjakan (2026-12-03).

## Permintaan pemilik
Di mode Jelajahi, setiap kursor mengarah ke sebuah buku (volume dari seri), buku itu seperti keluar dari rak dan menampilkan sampul depannya, beserta info seperti sekarang.

## Keadaan sekarang
- `BooksMesh.tsx`: semua badan buku satu `InstancedMesh`. Buku yang ditunjuk hanya sedikit lebih terang.
- `ExploreCard.tsx`: kartu di samping kursor berisi gambar sampul, judul, penulis, dan posisi. Klik buku menyematkan kartu.
- Sampul per buku sudah ada (`fronts[book.id]`). Sisi sampul adalah sisi kanan buku (+x lokal).
- Tidak perlu pustaka atau data baru.

## Pendekatan
- **A. Buku 3D keluar di depan raknya — dipilih pemilik.** Buku maju dari rak, lalu berputar 90° sampai sampulnya menghadap depan. Terasa paling nyata. Dari jauh sampulnya tampak kecil.
- **B. Buku 3D terbang ke depan kamera.** Sampul selalu besar, tetapi menutup rak dan gerakannya ramai saat kursor menyapu banyak buku.
- **C. Efek 3D di kartu saja (CSS).** Paling murah, tetapi bukunya tidak keluar dari rak.

## Usulan perilaku (bisa dikoreksi)
- Keluar sekitar 0,3 detik; kembali sedikit lebih cepat. Buku yang ditinggalkan kembali sendiri walaupun buku lain sudah keluar.
- Klik/ketuk buku: tetap di luar sampai dilepas, mengikuti kartu yang disematkan.
- Tanpa sampul: warna buku, bingkai, judul, dan nomor volume, seperti sisi sampul polos sekarang.
- Kartu tetap ada dengan judul, penulis, dan posisi. Gambarnya dilepas supaya sampul tidak tampil dua kali; keputusan akhirnya sesudah dilihat di browser (T5).
- Gerak dikurangi (`prefers-reduced-motion`): langsung tampil, tanpa animasi.
- Hanya di Jelajahi. Mode Tata dan Isi serta Foto rak tidak berubah.

## Hal yang harus dijaga
1. **Kedip:** kalau yang disentuh kursor adalah buku yang bergerak, buku akan keluar-masuk terus. Deteksi harus tetap memakai posisi buku di rak.
2. **Sampul menutup tetangga:** sampul sekitar 13 cm, punggung 1–2 cm. Posisi akhir harus menyisakan tetangga yang masih bisa dilihat dan ditunjuk.
3. **Buku lapisan belakang** bisa digambar setipis 2 cm. Saat keluar ukurannya harus kembali penuh, kalau tidak sampulnya gepeng. Jalurnya juga terhalang buku depan.
4. **Rak sempit dan kamera dekat:** kamera bisa hanya 25 cm dari rak. Buku berputar sesudah cukup keluar agar tidak menembus tetangga, dan berhenti sebelum kamera.
5. **Menoleh dengan seret** melewati banyak buku; jangan sampai semuanya keluar.
6. **Ratusan buku:** hanya buku yang bergerak yang dihitung tiap frame.

## Task
Urut pengerjaan. T1 dan T2 tidak saling bergantung; sisanya berurutan.

### T1. Deteksi kursor yang stabil — sedang — selesai 2026-12-03
- [x] `test:` lalu `feat:` menunjuk diabaikan selama tombol mouse ditekan (sedang menoleh).
- [x] `refactor:` mesh deteksi tak terlihat di posisi asal buku, terpisah dari mesh yang digambar.
- Rinci:
  - `isDragging(e: { nativeEvent: { buttons: number } }): boolean` di `clicks.ts`. `onMove` berhenti bila benar. Kartu yang sudah tampil hilang lewat `onOut` saat kursor meninggalkan bukunya, jadi klik yang sedikit goyang tidak membuat kartu kedip.
  - `BookPicker({ placed })` di `BooksMesh.tsx`: `InstancedMesh` dengan `visible={false}` (R3F tetap mendeteksinya), hanya dipasang saat `pickable`. Mesh badan buku selalu `raycast` kosong.
  - Tidak ada tes otomatis untuk kanvas 3D; bagian ini diperiksa di browser.
- Selesai bila: selain saat menoleh, kartu dan klik bekerja persis seperti sekarang, dan buku di balik papan rak tetap tidak tertunjuk.

### T2. Hitungan gerak — sedang — selesai 2026-12-03
- [x] `test:` lalu `feat:` fungsi murni `pulledPose(buku, t)`: t = 0 sama dengan posisi di rak, t = 1 di depan rak dengan sampul menghadap depan.
- [x] Kasus tes: buku miring menjadi tegak, buku lapisan belakang kembali ke ukuran penuh, putaran baru mulai sesudah buku keluar, jarak maksimal dari rak.
- Rinci:
  - `pulledPose(p: PlacedBook, t: number): Pose` di `src/ui/scene/pull.ts`; `Pose` = `position`, `rotation`, `size` dalam cm lokal rak. Paruh pertama menggeser keluar, paruh kedua memutar.
  - Jenis "buku" kembali ke 15 cm, komik ke 13 cm, sesuai `BOOK_DEPTH` (dipindah ke `bookLook.ts`).
  - Buku lapisan belakang lurus ke depan menembus barisan depan; dinilai di browser pada T3.

### T3. Buku keluar dan kembali — besar, paling berisiko — selesai 2026-12-03
- [x] `feat:` komponen buku yang keluar: badan, punggung (gambar atau pita), dan sisi sampul.
- [x] `feat:` buku aslinya disembunyikan di rak selama keluar, termasuk gambar punggung, pita, dan label.
- [x] `feat:` animasi keluar/kembali; beberapa buku boleh kembali bersamaan; gerak dikurangi langsung tampil.
- [x] Atur posisi akhir di browser sampai tetangga masih bisa ditunjuk (butir 2).
- Rinci:
  - `stepPull(t, out, dt, reduced): number` di `pull.ts`: keluar 0,3 detik, kembali 0,2 detik, gerak dikurangi langsung di ujung. `prefersReducedMotion` jadi satu di `motion.ts`.
  - `BooksMesh` menyimpan id buku yang sedang di luar (`away`). Buku itu dilewati di semua mesh rak; susunan dan kapasitas mesh tidak berubah, jadi gambar tidak dimuat ulang tiap kali kursor pindah.
  - `PulledBook` menggambar satu buku dan melapor saat sudah kembali. Ia memakai ulang `CoveredSpines`, `spineBands`, `sideFrame`, dan label yang ada, dengan salinan buku yang berdiri di titik nol.
  - Sisi sampul masih polos; gambarnya T4.
  - Keluar dari Jelajahi: semua buku langsung kembali.
  - Posisi akhir: naik setengah tinggi buku dan menempel ke depan rak, jadi paruh bawah punggung tetangga tetap terlihat.
  - Lapisan belakang: menembus barisan depan hanya sekejap; dibiarkan.
- Bergantung pada T1 dan T2.

### T4. Isi sampul — kecil — selesai 2026-12-03
- [x] `feat:` sampul buku itu sendiri; tampil polos sampai gambarnya selesai dimuat, tanpa kilatan hitam/putih. Berlaku juga untuk gambar punggung buku yang keluar.
- [x] `feat:` cadangan tanpa sampul memakai `sideFrame` dan `sideLabel` yang sudah ada.
- [x] Tekstur dibuang sesudah buku kembali.
- Bergantung pada T3.

### T5. Kartu info — kecil — selesai 2026-12-03
- [x] `test:` lalu `feat:` kartu tanpa gambar, dan tidak menutupi buku yang keluar.
- [x] Buku yang disematkan tetap di luar; lepas semat membuatnya kembali.
- Rinci:
  - `footOnScreen(p, camera, screen): { x, y } | null` di `pull.ts`: titik layar di kaki buku, di tepi depan rak. `null` bila titik itu di belakang kamera; kartu lalu memakai posisi kursor.
  - `ExploreCard` berpusat di bawah titik itu dan tidak keluar layar. Di bawah kaki buku, kartu tidak menutup sampul maupun punggung tetangga yang sengaja dibiarkan terlihat.
- Bergantung pada T3.

### T6. Pemeriksaan dan dokumentasi — sedang — selesai 2026-12-03
- [x] Browser: sapu cepat satu baris, buku miring, lapisan belakang, rak dinding, rak diputar, rak paling atas/bawah, kamera sangat dekat, dan layar sentuh.
- [x] Kelancaran dengan ratusan buku.
- [x] `docs:` perbarui spesifikasi Jelajahi dan backlog.
- Hasil:
  - Gerak dikurangi diuji dengan mengganti jawaban `matchMedia`, dan layar sentuh dengan event sentuh buatan; belum di HP sungguhan.
  - 1.024 buku, mode dev, waktu CPU (median): ganti buku 19 ms (`main` sebelum efek ini: 39 ms), satu frame 9 ms (`main`: 7 ms). Jumlah frame per detik yang sebenarnya belum diukur, karena panel uji ditahan saat tersembunyi.
  - Batas yang dibiarkan: buku yang jauh lebih tebal dari 5 cm bisa sangat dekat ke kamera yang menempel rak; sampul ditarik pas ke ukuran buku.

## Bukan tujuan
- Membuka halaman buku, memutar buku dengan tangan, atau suara.
- Efek yang sama di mode Tata/Isi atau di Koleksi.
