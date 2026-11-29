# Sisi sampul buku di ujung barisan — Daftar tugas

> Status: **belum dikerjakan**. Daftar ini disusun dulu, implementasi menyusul.

**Masalah:** Di Jelajahi, buku terakhir tiap lapisan (yang miring lewat `leanBook`, atau yang tegak tapi sisi kanannya kosong) memperlihatkan sisi kanannya. Sisi itu cuma kotak berwarna polos.

**Tujuan (opsi 3):**
- Seri yang punya gambar: sisi yang terlihat menampilkan **gambar sampul depan** seri itu.
- Seri tanpa gambar: sisi itu diberi **bingkai tipis + judul + nomor volume**, jadi tetap terlihat seperti sampul.

**Keputusan awal (dicek lagi sebelum mulai):**
- Sampul disimpan sebagai kolom opsional `front?: string` (data URL) di `Cover` yang sudah ada. Tabel Dexie `covers` tidak berubah karena kolomnya tidak diindeks.
- Sampul diambil dari foto yang sama dengan yang dipakai di dialog gambar punggung, diperkecil (mis. tinggi 512 px, WebP 0,8).
- Komik (dibaca kanan-ke-kiri): sisi kanan tetap menampilkan sampul depan, bukan sampul belakang. Alasannya lebih enak dilihat. *Alternatif: balik arah miring komik ke kanan.*
- Hanya buku yang sisi kanannya benar-benar terlihat yang mendapat sampul, supaya jumlah tekstur dan teks tetap sedikit.

## Tugas

### 1. Aturan "sisi mana yang terlihat" (domain/scene, murni)
- [ ] `test:` fungsi yang menandai buku terakhir di tiap lapisan dengan sisi kanan terbuka (miring, atau tegak dengan sisa ruang ≥ ambang), sedangkan buku di tengah tidak.
- [ ] `feat:` tambahkan `sideOpen: boolean` di `PlacedBook` (diisi oleh `placeLayer`).

### 2. Data sampul depan
- [ ] `test:` perhitungan ukuran sampul (rasio = lebar ÷ tinggi foto, batas ukuran) di `domain/covers.ts`.
- [ ] `feat:` helper ukuran/potongan sampul.
- [ ] `test:` cadangan menerima `covers[].front` opsional (harus `data:image/`, ada batas panjang) dan menolak yang tidak valid. Cadangan lama tanpa `front` tetap bisa dimuat.
- [ ] `feat:` validasi `front` di `backup.ts` dan tipe `Cover.front?`.
- [ ] `test:` store menyimpan dan menghapus `front` bersama gambar punggung, dan menghapus gambar ikut menghapus sampulnya.
- [ ] `feat:` store dan repo (`setCover` menerima sampul).

### 3. Dialog gambar
- [ ] `test:` dialog menyimpan sampul dari foto yang sama saat `Simpan`, dan pratinjau sampul tampil di samping strip punggung.
- [ ] `feat:` render sampul lewat canvas (`spineImage.ts`) dan tampilkan pratinjaunya di `SpineImageDialog`.
- [ ] (opsional) pilihan "Pakai foto lain untuk sampul" kalau fotonya berupa gambar lebar (punggung + sampul).

### 4. 3D: sampul bergambar
- [ ] `test:` `splitByCover` juga mengelompokkan buku `sideOpen` yang serinya punya `front`.
- [ ] `feat:` `CoveredSides`: `InstancedMesh` bidang per seri yang ditempel di sisi +x buku (diputar 90° di sumbu y, ikut miring).
- [ ] Cek di browser bahwa sorotan pencarian tetap terlihat. Buku yang disorot digambar polos seperti di punggung.

### 5. 3D: cadangan tanpa gambar
- [ ] `test:` helper bingkai sisi (posisi/ukuran empat strip di sisi +x) di `bookLook.ts`.
- [ ] `feat:` bingkai memakai `bandColor` di instanced mesh pita yang sudah ada.
- [ ] `feat:` judul + nomor volume di sisi sampul, hanya untuk rak dekat kamera (ikuti aturan `SpineLabels` / `LABEL_DISTANCE_M`).

### 6. Penutup
- [ ] Periksa di browser (mode Jelajahi): rak dengan seri bergambar, seri tanpa gambar, komik, buku, lapisan belakang.
- [ ] `docs:` perbarui catatan di spesifikasi gambar punggung.

## Yang perlu diuji khusus
1. Cadangan versi 3 lama (tanpa `front`) tetap bisa diimpor, dan gambar punggungnya tetap ada.
2. Lapisan penuh (tidak ada buku miring dan tidak ada sisa ruang) tidak menampilkan sampul.
3. Buku lapisan belakang yang tertutup lapisan depan tidak membuat teks atau tekstur yang tidak terlihat.
4. Ukuran cadangan tidak membengkak (batas ukuran sampul).
