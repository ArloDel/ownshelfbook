# OwnShelfBook

Rak buku dan komik pribadi dalam ruang 3D. Data tersimpan di browser (IndexedDB), dan bisa ikut akun lewat Supabase.

```powershell
npm install
npm run dev
```

## Simpan di cloud (Supabase, opsional)

Tanpa langkah ini app tetap jalan, hanya di browser ini saja.

1. Buat project Supabase.
2. Jalankan file di `supabase/migrations/` berurutan di SQL Editor Supabase: tabel `library` dan bucket `covers` untuk gambar sampul.
3. Salin `.env.example` jadi `.env.local`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API Keys). Jangan pakai kunci secret / `service_role`.
4. Authentication → URL Configuration: tambahkan `http://localhost:5173` dan alamat produksi ke Redirect URLs.

Cara kerja: masuk lewat link di email. Saat pertama masuk, perpustakaan di browser ini diunggah bila cloud masih kosong, atau diganti dengan isi cloud bila sudah ada (salinan lokal diunduh dulu sebagai file cadangan). Setelah itu tiap perubahan diunggah 2 detik kemudian; saat offline ditunda sampai online lagi. Bila dua perangkat mengubah data, yang terakhir disimpan yang menang. Gambar sampul disimpan terpisah di Storage dan hanya diunggah sekali, jadi tiap perubahan cukup mengirim data teks yang kecil.
