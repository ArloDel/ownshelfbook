# Jelajahi: naik bangku

## Kenapa
Mata di mode jelajah tetap 160 cm. Buku lapis `belakang` di rak yang lebih tinggi dari mata tertutup buku `depan`, jadi tak terlihat dan tak bisa ditunjuk. Dengan naik bangku, pengguna bisa melihat rak dari atas lalu menunduk ke buku belakang.

## Tujuan
- `Space` naik/turun bangku; tombol di layar untuk perangkat sentuh.
- Bangku menambah 45 cm tinggi mata, tetap ≥ 20 cm di bawah plafon.
- Naik/turun halus ±0,3 dtk; langsung bila reduced motion.
- Masuk jelajah selalu mulai di lantai.

## Bukan tujuan
- Baris depan jadi tembus pandang.
- Menarik buku belakang lewat pencarian.
- Aturan "harus turun dulu untuk berjalan" (boleh berjalan di atas bangku — keputusan builder).

## Pendekatan
1. **Naik bangku** — dipilih. Kecil, alami untuk mode berjalan.
2. Baris depan tembus — lebih rumit (material instanced, logika pick).
3. Tarik lewat pencarian — bukan menjelajah.

## Rancangan
- `walk.ts`: `STOOL_CM = 45`; `eyeHeightCm(room, onStool = false)` → `min(160 + (onStool ? 45 : 0), room.heightCm − 20)`.
- `uiStore`: `onStool` + `setOnStool`; reset ke `false` saat masuk/keluar jelajah.
- `ExploreControls`: `Space` (bukan saat mengetik) membalik `onStool`; tinggi mata bergerak ke target tiap frame.
- `RoomPage`: tombol "Naik bangku"/"Turun" dan petunjuk "· Space naik bangku".
- Batas menunduk tetap 60°.
