# Supabase: data ikut akun, tetap jalan offline

Rencana untuk 2026-12-09. Branch `feat/supabase-sync` dari `main`.
Aturan proyek: commit sekecil mungkin (test: gagal → feat: → refactor:), tiap commit lulus `npm test` dan `npm run build`.

## Keputusan

1. **IndexedDB tetap jadi penyimpanan utama.** Semua aksi di `dataStore` tetap menulis ke Dexie seperti sekarang. Supabase hanya salinan di cloud. App tetap jalan tanpa login dan tanpa internet.
2. **Satu baris per pengguna.** Tabel `library`: `user_id uuid primary key references auth.users`, `data jsonb`, `updated_at timestamptz`. Isi `data` = isi file cadangan (`toBackup` / `parseBackup` di `src/domain/backup.ts`), jadi tidak ada format baru.
3. **Siapa menang bila bentrok: yang terakhir disimpan** (seluruh perpustakaan, bukan per buku). Cukup untuk satu orang dengan beberapa perangkat. Ditandai `ponytail:`; gabung per buku baru perlu bila sering diedit di dua perangkat sekaligus.
4. **Login: email magic link** (tanpa password, tanpa setup Google). Google bisa ditambah nanti.
5. **Gambar sampul tetap di dalam `data`.** Pindah ke Supabase Storage bila ukuran baris jadi berat.

## Alur sinkron

- Setelah login dan setelah `hydrate()`: ambil baris `library`.
  - Tidak ada baris → unggah data lokal.
  - `updated_at` cloud lebih baru dari `syncedAt` lokal dan lokal tidak punya perubahan baru → `importData` dari cloud.
  - Lokal punya perubahan yang belum terunggah → unggah lokal (yang terakhir menang).
- Tiap perubahan data (zustand `subscribe` di `useDataStore`, bukan di tiap aksi): tunda 2 detik, lalu `upsert` seluruh `exportData()`.
- Offline atau gagal: tandai `dirty` (localStorage), coba lagi saat event `online` dan saat app dibuka.
- Simpan `syncedAt` dan `dirty` di localStorage, seperti flag UI yang sudah ada.

## Yang disiapkan pemilik repo

1. Project Supabase (region Singapore).
2. `.env.local` berisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Jangan pakai kunci `service_role`.
3. Jalankan SQL dari `supabase/migrations/0001_library.sql` di SQL Editor Supabase.
4. Authentication → URL Configuration: tambahkan `http://localhost:5173` dan alamat produksi ke Redirect URLs.

## Task

1. [ ] `chore:` tambah `*.local` ke `.gitignore`; buat `.env.example` berisi dua nama variabel tanpa nilai.
2. [ ] `chore:` tambah dependensi `@supabase/supabase-js`.
3. [ ] `feat:` `supabase/migrations/0001_library.sql`: tabel `library` + RLS (pilih, tambah, ubah hanya bila `auth.uid() = user_id`).
4. [ ] `feat:` `src/persistence/cloud.ts`: buat client dari env; tanpa env → `null`, app tetap lokal saja. Fungsi `pull()` dan `push(text)`.
5. [ ] `test:` → `feat:` fungsi murni `decide(local, cloud)` → `'push' | 'pull' | 'none'` dari `dirty`, `syncedAt`, `updated_at`. Tes semua cabang.
6. [ ] `test:` → `feat:` `src/persistence/sync.ts`: subscribe ke `useDataStore`, tunda 2 detik, `push`; set `dirty` bila gagal; coba lagi saat `online`. Tes dengan `cloud` palsu dan fake timers.
7. [ ] `test:` → `feat:` saat login: jalankan `decide`, lalu `importData` atau `push`. Jangan unggah ulang data yang baru saja ditarik.
8. [ ] `test:` → `feat:` UI akun kecil di header (dekat tombol cadangan): form email "Kirim link masuk", status "Masuk sebagai …", tombol Keluar. Disembunyikan bila env Supabase tidak ada.
9. [ ] `feat:` tampilkan status sinkron singkat: "Tersimpan di cloud" / "Belum terunggah (offline)".
10. [ ] `docs:` README: cara setup Supabase (langkah "Yang disiapkan pemilik repo").
11. [ ] Cek di browser pratinjau dengan project Supabase asli: login magic link, ubah rak, muat ulang di tab lain, offline lalu online.
12. [ ] `npm test`, `npm run build`, push, PR ke `main`.

## Risiko

- Keluar akun: data lokal tetap ada di perangkat. Usul: biarkan, karena data juga milik pemilik perangkat.
- Login di perangkat kedua yang sudah punya data lokal lain: data yang terakhir menang dan data lain hilang. Usul: sebelum menimpa, unduh otomatis file cadangan lokal (`exportData`) sekali.
- Ukuran `jsonb` membesar karena gambar sampul (data URL). Pantau; pindah ke Storage bila lewat beberapa MB.
- Service worker tidak boleh menyimpan respons API Supabase. `sw.js` hanya menyimpan `/assets/` dan halaman dari origin sendiri, jadi aman. Cek lagi saat task 11.
