# DESIGN.md — Workshop Invoice System (CV PERKASA MANDIRI PUTRA)

## Identity & Character
Aplikasi administrasi bengkel resmi untuk CV PERKASA MANDIRI PUTRA (pembuatan Invoice, PKB, rekapan Tagihan PDF/Excel, dan arsip Google Sheets) bagi mitra korporat GoFleet & OLXMobbi. Gaya visualnya tegas, rapi, dan berorientasi keterbacaan dokumen cetak/tabel.

## Liveliness Dials
Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

- **ENERGY 1:** Tenang dan fungsional untuk pekerjaan administrasi harian berjam-jam tanpa distraksi visual.
- **RHYTHM 2:** Konsisten dengan variasi hierarki terukur antara banner sapaan/draft, kartu KPI prioritas (`Belum Ditagih`), grafik 6 bulan, dan daftar tindakan cepat.
- **MOTION 1:** Transisi hover/focus yang ringan saja (`prefers-reduced-motion` dihormati); tanpa animasi dekoratif berulang.

## Color Palette (2 Core + 1 Accent + Semantic Status)
- **Primary Navy (`#213448`):** Sidebar navigasi, heading utama, teks pada latar terang (`12.73:1` di `#FFFFFF`, `11.69:1` di `#F7F5F0`), dan tombol aksi primer. Alasan: memberi karakter korporat otomotif yang tegas dan kontras tinggi.
- **Core Slate Blue (`#547792`):** Tombol aksi utama/aktif dan ikon struktural (`4.74:1` dengan teks putih).
- **Accessible Secondary Text (`#3E5C73`):** Teks keterangan, subjudul, dan header tabel di atas `#F7F5F0` (`6.46:1`), `#EAE0CF` (`5.38:1`), dan `#FFFFFF` (`7.04:1`) agar seluruh teks sekunder lolos WCAG AA `>= 4.5:1`.
- **Muted Table Placeholder (`#526A7E`):** Penanda kosong `-` pada sel status di atas `#FFFFFF` (`5.64:1`) menggantikan `#94B4C1` (`2.20:1`).
- **Warm Sand Accent (`#EAE0CF`) & Canvas Cream (`#F7F5F0`):** Latar kanvas kertas kerja hangat dan highlight banner draft aktif, selaras dengan dokumen bengkel dan mengurangi silau putih penuh.
- **Border Neutral-Blue (`#94B4C1`):** Hanya untuk garis pemisah halus atau teks di latar gelap `#213448` (`5.79:1`) / `#182736` (`6.91:1`), bukan teks di latar putih.
- **Semantic Status:** `amber-800`/`amber-900` untuk `Belum Ditagih` (menarik perhatian admin untuk segera direkap), `emerald-700`/`emerald-800` untuk status `Sudah direkap`.

## Typography
- **UI Sans (`Plus Jakarta Sans`):** Dipilih karena proporsi hurufnya bersih untuk formulir padat dan label berbahasa Indonesia.
- **Monospace (`JetBrains Mono` + `tabular-nums`):** Digunakan khusus untuk nomor invoice (`PMP20266990`), nomor polisi, nomor SPO, dan nominal Rupiah agar angka sejajar lurus vertikal saat dibandingkan di tabel dan kalkulator.

## Elevation, Radius & Surfaces
- Kartu menggunakan `rounded-xl` dengan border tipis yang jelas (`border-[#547792]/35`) tanpa shadow berat berlebihan; bayangan hanya untuk elemen mengambang (`floating bar`, `kalkulator`, dan `modal`).
- Overlay modal memakai backdrop solid semi-transparan `bg-[#213448]/60` tanpa `backdrop-blur` agar fokus tetap pada dialog dan ringan di semua perangkat.

## Accessibility & Responsiveness
- Satu `<h1>` per halaman aktif, `<html lang="id">`, `:focus-visible` ring kontras tinggi pada semua elemen interaktif, dan dukungan tombol `Escape` untuk menutup seluruh modal serta mobile drawer.
- Area sentuh tombol/tab di layar sentuh minimal `44px` (`min-h-[44px]` pada mobile) dan tab strip mendukung scroll horizontal bila ruang sempit.
