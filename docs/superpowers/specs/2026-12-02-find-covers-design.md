# Cari sampul per volume — desain

## Maksud
Di halaman seri, satu tombol mencari sampul depan tiap volume dan langsung memasangnya. Pemilik tidak perlu membuka formulir dan mengisi ISBN satu per satu.

## Keputusan pemilik
- Sampul langsung dipasang, tanpa langkah pratinjau.
- Kalau edisi Indonesia tidak ada, sampul edisi negara lain boleh dipasang.

## Pendekatan
- **Open Library lewat judul — dipilih.** Gratis, tanpa kunci, boleh diakses dari browser (CORS). `search.json?title=<seri> <nomor>` menemukan lebih banyak daripada `q=<seri> vol <nomor>` (Bleach 20 dan 45, Detective Conan 40).
- Google Books: kuota tanpa kunci habis (HTTP 429). Hanya dipakai bila buku punya ISBN, lewat `lookupIsbn` yang sudah ada.
- Mencari ISBN dulu, baru sampul: satu volume punya belasan ISBN dari banyak negara, jadi hasilnya sama dan langkahnya lebih panjang.

## Rincian
- **Urutan:** ISBN buku (bila ada) → judul seri + nomor volume.
- **Hanya mengisi yang kosong.** Sampul yang sudah ada tidak ditimpa, juga bila dipasang sendiri saat pencarian berjalan.
- **Pencocokan ketat:** nama seri + nomor harus pas ("Naruto 45", "Attack on Titan, Vol. 15", "Bleach―ブリーチ― 20"). Ditolak: rentang, "#" (edisi majalah), omnibus, dan seri sampingan.
- **Nama di subjudul:** bila pencarian judul kosong, dicari lebih luas (`q=<seri> vol <nomor>`), dan judul + subjudul ikut dicocokkan ("20th Century Boys" + "The Perfect Edition, Vol. 1").
- **Sampul edisi dulu, baru karya:** gambar karya bisa milik volume lain (Perfect Edition vol 2 memakai gambar vol 3).
- **Volume 1–9 dicari juga sebagai 01–09**, dan karya dengan edisi terbanyak menang. Tanpa ini Naruto 1 memakai sampul novel anak.
- **Buku tanpa nomor:** judul harus sama persis. Penulis harus cocok; bila penulis kosong, hanya dipakai kalau hasilnya satu.
- **ISBN tebakan tidak disimpan**, karena bisa dari edisi lain.
- **Satu per satu, jeda 1 detik**, supaya sopan ke layanan. Ada kemajuan dan tombol Berhenti. Meninggalkan halaman seri juga menghentikannya.
- **Sesudah selesai:** jumlah yang dipasang dan volume yang tidak ketemu. Layanan mati atau sibuk → berhenti dengan pesan; yang sudah terpasang tetap ada, dan tombolnya melanjutkan sisanya.
- **Privasi:** nama seri/judul dan nomor volume dikirim ke Open Library. Ditulis di samping tombol.

## Bukan tujuan
- Memilih edisi atau bahasa sampul.
- Mencari untuk seluruh koleksi sekaligus.
- Menerjemahkan nama seri ("Detektif Conan" tidak menemukan "Detective Conan").
