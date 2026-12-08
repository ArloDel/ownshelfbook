# Jelajahi: menoleh dengan gerak mouse

## Perilaku

- **Kunci mouse.** Di Jelajahi, klik pertama dengan mouse di kanvas mengunci kursor (Pointer Lock API). Klik itu tidak berbuat apa-apa lagi: tidak jalan, tidak menyematkan kartu.
- **Menoleh.** Saat terkunci, pandangan ikut `movementX/Y` lewat `look()` yang sudah ada. Di layar sentuh tetap seret untuk menoleh.
- **Bidik.** Saat terkunci, ada titik bidik di tengah layar. Semua kejadian pointer 3D (menunjuk buku, klik lantai, klik buku) dihitung dari tengah layar, bukan dari posisi kursor. Buku yang dibidik ikut berganti saat berjalan dengan keyboard tanpa menggerakkan mouse.
- **Pintasan.** `Space` naik/turun bangku, `N` Lampu malam, `L` Sorot rak, `Q` keluar. Diabaikan saat mengetik di field, saat tombol di-repeat, dan saat Ctrl/Alt/Meta ditekan.
- **Esc.** Saat terkunci, Esc melepas kunci (aturan browser; halaman tidak menerima tombolnya). Esc berikutnya: lepaskan kartu yang disematkan, atau keluar dari Jelajahi.
- **Tanpa tombol.** Tombol Naik bangku, Lampu malam, Sorot rak, dan Keluar dihapus dari tampilan Jelajahi. Petunjuk menyebut semua pintasan dan tetap terlihat selama mouse belum dikunci.
- **Keluar.** Kunci mouse dilepas saat keluar dari Jelajahi.

## Di luar cakupan

- Pengaturan sensitivitas mouse.
- Membalik arah sumbu Y.
