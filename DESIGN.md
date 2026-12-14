# DESIGN.md: Sistem Pakar Evaluasi Kenyamanan Ruang Kerja (WFC / WFH)

## Design Read
Reading this as: Aplikasi web sistem pakar multi-halaman evaluasi kenyamanan ruang kerja (WFC / WFH) berbasis standar K3 Perkantoran (Permenkes RI No. 48 Tahun 2016) untuk mahasiswa dan pekerja jarak jauh, in a spacious warm editorial-instrument style (kertas hangat, ruang napas lega, pemisah garis tipis menggantikan kotak bertumpuk, keputusan praktis tampil utama dengan transparansi rumus satu klik), dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Dials
Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

## Arsitektur 4 Halaman
Setiap halaman fokus pada satu tugas utama dan berbagi ruang aktif serta daftar komparasi lewat `localStorage` (`src/store.js`):
1. `index.html` (Evaluasi): ruang kerja yang lega dengan 3 pengatur parameter K3 di kiri (`col-span-7`) dan ringkasan skor, skala visual 0-100, serta saran cepat per parameter di kanan (`col-span-5`). Visualisasi kurva Centroid diletakkan di bagian lebar penuh di bawahnya agar grafik luas dan mudah dibaca.
2. `komparasi.html` (Komparasi): perbandingan 2-3 ruang kerja dengan kartu peringkat bersih (tanpa tombol berbingkai bertumpuk) dan grafik batang horizontal skor `Z*` lengkap dengan label angka langsung di ujung batang.
3. `perhitungan.html` (Perhitungan): transparansi penuh dalam urutan baca alami: ringkasan ruang aktif, 3 kartu saran ergonomi sejajar, 3 kurva input lebar, lalu 4 langkah Mamdani berurutan 1 -> 2 -> 3 -> 4 (Fuzzifikasi dengan bilah derajat, Inferensi MIN aturan aktif, Agregasi MAX, Defuzzifikasi Centroid dengan tabel 10 titik penuh tanpa terpotong).
4. `aturan.html` (Aturan & Tim): navigasi lompat cepat antar bagian, tabel 27 aturan dengan filter ringkas, persamaan fungsi keanggotaan (Bab 3.2) terstruktur per baris, ambang skor akhir, dan profil tim penyusun lengkap beserta NPM.

## Navigasi
- Halaman aktif memakai `aria-current="page"` dan ditandai dengan bobot huruf tebal, latar permukaan lembut, dan garis bawah aksen, jadi tidak bergantung pada warna saja (R-24, R-25).
- Lencana `X/3` pada tautan Komparasi menampilkan jumlah ruang tersimpan di semua halaman.
- Di bawah breakpoint `md`, navigasi berpindah ke drawer bertombol "Menu" yang tertutup dengan `Escape`.

## Palet, Tipografi & Aksesibilitas (R-06, R-25, R-29, R-31)
- **Mode Terang:** latar `#F7F2E9`, kartu `#FFFDF8`, sekunder `#EFE7DA`, teks `#211813` (15.63:1 di latar, 17.15:1 di kartu), teks sekunder `#5C473B` (8.54:1 di kartu, 7.07:1 di sekunder), garis kontrol `#826C5E` (4.85:1), aksen `#A63A1B` (6.37:1 dengan `#FFFDF8`).
- **Mode Gelap:** latar `#17120F`, kartu `#221B17`, sekunder `#2E241E`, teks `#F4EDE2` (15.98:1 di latar, 14.60:1 di kartu), teks sekunder `#C4B3A3` (8.34:1 di kartu, 7.44:1 di sekunder), garis kontrol `#8F7B6C` (4.22:1, lolos batas non-teks 3:1), aksen `#ED7D55` (6.78:1 dengan `#17120F`).
- **Kategori:** hijau `#1B5334` / `#74DA9E` (70-100 Sangat Ideal), oker `#7A4A00` / `#F5BE58` (40-69,99 Cukup Nyaman), merah bata `#962627` / `#F78E8F` (0-39,99 Tidak Nyaman), selalu disertai penanda simbol (`✓`, `!`, `×`) dan label teks.
- **Tipografi:** `Georgia` untuk judul editorial dan angka skor utama, sans-serif sistem (`15px-16px` dasar) untuk kenyamanan baca, monospace hanya untuk angka tabular, satuan, rumus, dan kode aturan.
- **Radius & bayangan:** `8px` kontrol, `14px` kartu utama, `6px` lencana status; bayangan hanya pada kartu skor utama, kartu peringkat 1, dan dialog (R-11, R-12).
- **Gerak (MOTION 1):** hanya umpan balik hover/fokus/tekan; grafik Chart.js dirender instan (`animation: false`) tanpa gerak dekoratif dan mematuhi `prefers-reduced-motion`.
