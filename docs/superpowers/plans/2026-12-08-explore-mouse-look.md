# Jelajahi: lihat dengan gerak mouse, tombol jadi pintasan keyboard

Rencana untuk 2026-12-08. Branch baru dari `main`, mis. `feat/explore-mouse-look`.
Aturan proyek: commit sekecil mungkin (test: gagal → feat: → refactor:), tiap commit lulus `npm test` dan `npm run build`.

## Keputusan yang perlu dipastikan dulu

1. **Cara mouse menggerakkan pandangan.** Usul: Pointer Lock API bawaan browser (`canvas.requestPointerLock()`), seperti game FPS. Kursor tersembunyi, pandangan ikut `movementX/Y`, tanpa batas tepi layar.
   - Browser mewajibkan satu klik untuk mulai mengunci mouse. Usul: klik pertama di kanvas (atau saat masuk Jelajahi) mengunci mouse.
   - Esc selalu melepas kunci mouse dulu. Ini aturan browser, tidak bisa diubah.
   - Alternatif tanpa kunci: pandangan ikut posisi kursor relatif ke tengah layar. Tidak butuh klik, tapi putaran berhenti di tepi layar.
2. **Menunjuk buku dan jalan ke titik lantai.** Dengan mouse terkunci tidak ada kursor. Usul: titik bidik kecil di tengah layar; buku di tengah layar yang ditunjuk; klik = jalan ke lantai yang dibidik, atau sematkan kartu buku.
3. **Pintasan keyboard.** Usul: `Space` naik/turun bangku (sudah ada), `N` Lampu malam, `L` Sorot rak, `Q` keluar. Esc: tekan pertama melepas mouse (browser), tekan kedua keluar dari Jelajahi.
4. **Layar sentuh.** Tetap seret untuk menoleh (pointer lock tidak ada di HP).

## Task

1. [ ] Spesifikasi singkat di `docs/superpowers/specs/2026-12-08-explore-mouse-look-design.md` dari keputusan di atas.
2. [ ] Pintasan `N` dan `L` di Jelajahi (`src/ui/room/RoomPage.tsx`, handler `onKey`): tes dulu di `tests/ui/roomPage.test.tsx`. Abaikan saat mengetik di field dan saat tombol keyboard di-repeat.
3. [ ] Pintasan keluar (`Q`, dan Esc kedua): tes dulu.
4. [ ] Kunci mouse: klik kanvas memanggil `requestPointerLock()`; lepas saat keluar Jelajahi. Di `src/ui/scene/ExploreControls.tsx`.
5. [ ] Pandangan ikut `movementX/Y` saat mouse terkunci, memakai fungsi `look()` yang sudah ada; seret tetap jalan untuk sentuh. Tes fungsi murni bila ada hitungan baru.
6. [ ] Titik bidik di tengah layar saat mouse terkunci (CSS saja).
7. [ ] Menunjuk buku dari tengah layar, bukan dari posisi kursor (`BookPicker` di `src/ui/scene/BooksMesh.tsx`, kartu di `src/ui/room/ExploreCard.tsx`).
8. [ ] Klik saat terkunci: jalan ke lantai yang dibidik, atau sematkan kartu buku yang dibidik.
9. [ ] Hapus tombol Naik bangku, Lampu malam, Sorot rak, dan Keluar dari tampilan Jelajahi; hapus CSS `.explore-tools` dan `.explore-exit`. Sesuaikan tes lama yang mengklik tombol itu.
10. [ ] Teks petunjuk baru: "Gerak mouse menoleh · WASD jalan · Shift lari · Space bangku · N malam · L sorot · Q keluar". Tambah satu baris "Klik untuk mulai" saat mouse belum terkunci.
11. [ ] Cek di browser pratinjau (`preview_start` name `dev`): masuk Jelajahi, klik, menoleh dengan mouse, semua pintasan, Esc dua kali.
12. [ ] `npm test`, `npm run build`, push, PR ke `main`.

## Risiko

- Tanpa tombol di layar, pengguna baru tidak tahu pintasannya: petunjuk harus jelas dan tidak hilang terlalu cepat (sekarang memudar setelah 4 detik).
- Pengguna yang hanya pakai mouse kehilangan tombol Keluar. Esc tetap jalan.
