# FLOQ: Design Spec (untuk ganti desain UI)

> **FLOQ (Fuel Logistics Operations & Quality)**: aplikasi evidence pembongkaran BBM, Q&Q harian, dan proteksi kebakaran (APAR & APAB) di SPBU.
> Dokumen ini menjelaskan **seluruh tampilan aplikasi saat ini**: token, komponen, setiap layar, dan aturan yang wajib dipertahankan.
> Pakai sebagai brief untuk desainer atau tool desain AI (Google Stitch, Figma AI, v0, dan lain-lain). Setelah desain baru jadi, ikuti **bagian 12** untuk memasangnya ke kode.

Versi: 8 Oktober 2026 · Stack: React 19 + Vite + Tailwind CSS v4 + Radix UI + lucide-react · Font: Inter

---

## Daftar isi

1. [Konteks pengguna](#1-konteks-pengguna)
2. [Yang boleh diganti dan yang wajib tetap](#2-yang-boleh-diganti-dan-yang-wajib-tetap)
3. [Brand](#3-brand)
4. [Token warna](#4-token-warna)
5. [Tipografi](#5-tipografi)
6. [Spasi, radius, permukaan, gerak](#6-spasi-radius-permukaan-gerak)
7. [Kerangka aplikasi & navigasi](#7-kerangka-aplikasi--navigasi)
8. [Komponen](#8-komponen)
9. [Layar per layar](#9-layar-per-layar)
10. [Status & makna warna](#10-status--makna-warna)
11. [Aturan konten, aksesibilitas, HP spesifikasi rendah](#11-aturan-konten-aksesibilitas-hp-spesifikasi-rendah)
12. [Cara memasang desain baru ke kode](#12-cara-memasang-desain-baru-ke-kode)
13. [Prompt siap pakai untuk tool desain AI](#13-prompt-siap-pakai-untuk-tool-desain-ai)

---

## 1. Konteks pengguna

| Hal | Isi |
|---|---|
| Pengguna | Petugas penerima / kepala shift SPBU, pengawas, security, supir MT (tanda tangan), Area Business Head |
| Perangkat | Utama **HP Android kelas menengah ke bawah** (layar 360-412 px, RAM kecil); sekunder laptop pengawas (≥ 1280 px) |
| Tempat pakai | Area pompa / tangki pendam: di luar ruangan, silau matahari, sering memakai sarung tangan, satu tangan memegang dokumen |
| Waktu pakai | Saat mobil tangki (MT) tiba, sepanjang shift (06:00-13:59, 14:00-21:59, 22:00-05:59), inspeksi APAR bulanan |
| Bahasa | Bahasa Indonesia, angka format Indonesia (`16.000 L`, `0,7450`) |
| Mode tampilan | Operasional (bukan pemasaran): cepat dibaca, jelas statusnya, tahan salah ketik |
| Data | Satu akun bisa dipakai di beberapa perangkat (HP & laptop); data tersinkron lewat server |

Pertanyaan yang harus dijawab tiap layar dalam 3 detik:
- **Dashboard**: kondisi mutu, penerimaan, dan proteksi kebakaran hari ini baik atau tidak?
- **Input**: apa yang harus saya isi sekarang?
- **Laporan**: di mana data / file yang saya cari?

---

## 2. Yang boleh diganti dan yang wajib tetap

**Boleh diganti bebas**
- Gaya visual: warna, font, efek kaca (glass), bayangan, radius, ikon, ilustrasi, animasi.
- Tata letak di dalam kartu, ukuran kartu, kepadatan informasi (selama data tetap ada).
- Bentuk komponen (mis. tab, chip, kartu menu, tabel).

**Wajib tetap (fungsi & alur)**
- 4 menu dock: **Dashboard, Input, Laporan, Profil** (urutan dan peran).
- Dashboard **hanya data** (tanpa tombol input). Semua pengisian di **Input**, semua riwayat/unduhan di **Laporan**, Kalkulator hanya di **Profil**.
- Urutan bagian Dashboard (lihat 9.2).
- 14 langkah SOP bongkaran dan urutannya (lihat 9.5).
- Semua field data, status, peringatan, validasi, dan konfirmasi keluar dari form.
- Target sentuh minimal **44 × 44 px**, teks input **16 px** (cegah zoom iOS).
- Kontras teks minimal **4,5 : 1** (teks kecil) di atas permukaan apa pun.
- Bottom sheet dan pop up berlatar **padat** (tidak tembus pandang).
- Teks merek tanpa tanda em-dash (`—`).

---

## 3. Brand

| Aset | File | Pakai di |
|---|---|---|
| Logo login (ikon FQ, tagline sebagai teks dari `src/lib/brand.ts`) | `public/floq-logo.webp` | Halaman login |
| Ikon aplikasi | `public/floq-icon.webp` (36 px di header) | Header kiri atas |
| Favicon / ikon layar utama | `public/favicon.png`, `public/apple-touch-icon.png`, `public/floq-icon-256.png` | Browser, PWA |

- Nama: **FLOQ**, tagline *Fuel Logistics Operations & Quality*.
- Copyright di bawah form login: `© <tahun> FLOQ · Created by Ariandi Alnotri` (tahun otomatis).
- Palet brand sheet: latar `#F5F5F7`, teks `#1D1D1F`, teks sekunder `#AAAAAA`, aksen `#007AFF`.

---

## 4. Token warna

Semua warna adalah **token peran** (gaya Material 3). Kode memakai nama peran, bukan hex, jadi mengganti hex di satu file mengubah seluruh aplikasi. File: `src/index.css` (blok `:root`).

### 4.1 Permukaan & teks

| Token | Hex | Dipakai untuk |
|---|---|---|
| `background` / `surface` | `#F8F9FF` | Latar halaman (di atas gradasi kanvas) |
| `surface-container-lowest` | `#FFFFFF` | Kartu Dashboard, bottom sheet, isi tabel, label QR |
| `surface-container-low` | `#EFF4FF` | Kotak angka kecil, baris ringkasan, baris checklist |
| `surface-container` | `#E5EEFF` | Kotak SLA, tombol "soft" saat hover |
| `surface-container-high` | `#DCE9FF` | Lintasan progress bar, pill netral |
| `surface-container-highest` / `surface-variant` | `#D2E4FF` | Bulatan tanggal kalender, permukaan paling gelap |
| `on-surface` | `#0A1C30` | Teks utama |
| `on-surface-variant` | `#424656` | Teks sekunder, label |
| `outline` | `#727687` | Teks keterangan sangat sekunder, garis tegas |
| `outline-variant` | `#C2C6D8` | Pemisah tipis, garis putus-putus slot kosong |

Kanvas halaman: gradasi `radial(rgba(179,197,255,.35) di atas)` + `linear(#E9EFF6 → #DDE7F3)`.

### 4.2 Warna peran

| Peran | Token utama | Hex | Container / fixed | Makna |
|---|---|---|---|---|
| Primary (aksi) | `primary` | `#0050CB` | `primary-container #0066FF`, `primary-fixed #DAE1FF`, `on-primary-fixed #001849` | Tombol utama, tautan, tab aktif, hari ini di kalender |
| Secondary (info / menunggu) | `secondary` | `#006A64` | `secondary-fixed #65F8ED`, `on-secondary-fixed-variant #00504B` | Status menunggu, pill cyan (LO Planned / Alih Supply) |
| Tertiary (sesuai / beres) | `tertiary` | `#006645` | `tertiary-fixed #6FFBBE`, `on-tertiary-fixed-variant #005236` | Pill "Sesuai", "Segel sesuai", selisih aman, pill toleransi |
| Error (anomali) | `error` | `#BA1A1A` | `error-container #FFDAD6`, `on-error-container #93000A` | Anomali, wajib diisi, di bawah batas, temuan APAR, gagal |

Warna tambahan dari Tailwind:
- **amber** (`amber-50/300/500/700`): perlu perhatian, belum salah. Contoh: pengingat plan besok, titik plan di kalender, retensi kaleng 3, isi ulang APAR ≤ 30 hari, unit belum diperiksa bulan ini.
- **emerald** (`emerald-50/500/600/700`): kondisi baik di kotak ringkas (centang kalender, APAR baik, LO Closed).

### 4.3 Warna produk (identitas, bukan status)

Hanya untuk titik/garis produk, ikon produk, chip spesifikasi, bar Rencana vs Realisasi, dan isi ilustrasi kaleng. File: `src/lib/produk.ts` (`tile`, `chip`, `isi`, `garis`, `dot`, `teks`).

| Produk | Kode | Spesifikasi | Warna |
|---|---|---|---|
| Pertalite | PLT | RON 90 | emerald (hijau) |
| Pertamax | PMX | RON 92 | sky (biru) |
| Pertamax Turbo | PMT | RON 98 | red (merah) |
| Biosolar | SOL | CN 48 | abu-abu (slate) |
| Pertamina Dex | DEX | CN 53 | kuning bening |

Warna produk **tidak boleh** dipakai untuk status (sesuai/anomali).

---

## 5. Tipografi

| Keluarga | Font | Untuk |
|---|---|---|
| UI | **Inter** (variable, `@fontsource-variable/inter`), mengikuti referensi stitch "Sistem Serba Bisa" | Semua teks |
| Angka | **Inter** dengan `tabular-nums` (kelas `tabular`) | Liter, density, jam, nopol, nomor SO/LO, kode APAR: digit sejajar per kolom |

Ganti font cukup di `src/index.css`: `@import` font dan variabel `--font-jakarta` (teks) serta `--font-numeric` (angka).

| Token | Ukuran / line-height | Berat | Untuk |
|---|---|---|---|
| `headline-xl` | 36 / 44 | 700 | Angka pahlawan di layar lebar |
| `headline-lg` | 28 / 36 | 600 | (cadangan) |
| `headline-md` | 20 / 26 | 600-700 | Judul header, judul bagian, judul kartu, kode unit APAR |
| `body-lg` | 16 / 24 | 400-700 | Nama produk, judul kartu tanda tangan |
| `body-md` | 14 / 20 | 400-700 | Teks utama |
| `body-sm` | 12 / 16 | 400-600 | Teks sekunder, isi tabel |
| `numeric-lg` | 24 / 30 | 600 | Total liter, angka di kotak ringkas |
| `numeric-md` | 16 / 22 | 500 | Angka di tile |
| `numeric-sm` | 12 / 16 | 500 | Angka kecil, tanggal di kalender |
| `tag` | 12 / 16 | 700, huruf besar, `+0.05em` | Label kecil, header tabel, pill |
| (mikro) | **12 px minimum** (`text-xs`) | 600-700, huruf besar, warna `on-surface-variant` | Label kotak di kartu Dashboard (mis. "DITERIMA"). Tidak ada teks di bawah 12 px |

---

## 6. Spasi, radius, permukaan, gerak

**Spasi** (`space-*`): `2xs 4px` · `xs 6px` · `sm 8px` · `md 16px` · `lg 24px` · `xl 32px` · `2xl 48px` · margin halaman 16 px.

**Radius**: `sm 4px` · default `8px` · `md 12px` (kartu Dashboard, kotak, input) · `lg 16px` (kartu kaca) · `xl 24px` (bottom sheet) · `full` (pill, dock, chip, tombol bulat).

**Permukaan**

| Jenis | Latar | Dipakai |
|---|---|---|
| Kartu Dashboard | putih padat `surface-container-lowest` + `shadow-sm`, radius 12 | Semua kartu di Dashboard (gaya referensi stitch) |
| `glass-1` | putih 82%, **tanpa blur** | Kartu sekunder, chip, tombol bulat |
| `glass-2` | putih 90%, **tanpa blur** | Kartu utama halaman Input/Laporan |
| `glass-3` | putih padat, **tanpa blur** | Dropdown, toast |
| Header (`data-glass-bar`) | `surface` 70% + blur (laptop); padat di layar sentuh | Satu-satunya permukaan ber-blur |
| Dock bawah | putih padat + garis atas | Navigasi HP |
| Bottom sheet | **putih padat**, tanpa blur | Semua pop up / sheet (supaya tidak tembus di Android) |
| `inset-field` | `rgba(235,242,250,.65)` + bayangan dalam | Kolom input, slot data |

Kartu padat adalah **bawaan** (terbaca di bawah matahari, ringan untuk GPU HP murah). Mode **Kurangi Transparansi** (pengaturan HP) membuat kartu benar-benar padat `#F7F9FD` / `#FBFCFE` / `#FFFFFF` dan header tanpa blur.

**Gerak**: masuk bertahap `fadeInUp` 0,5 s (`cubic-bezier(.16,1,.3,1)`, 5 tingkat jeda); tekan `scale(.95-.99)`; sheet geser dari bawah; titik shift berdenyut. Semua dimatikan saat **Kurangi Gerakan** aktif.

**Lapisan (z-index)**: header 40 · dock 50 · overlay sheet 60 · sheet 61 · dropdown 70 · toast 80.

**Cetak**: header, dock, dan latar orb disembunyikan (`print:hidden`); dipakai untuk label QR APAR.

---

## 7. Kerangka aplikasi & navigasi

```
┌──────────────────────────────┐
│ [logo|←] Judul halaman  (ML) │  Header 64 px, tetap di atas, kaca
│          NAMA SPBU           │  ← tombol kembali menggantikan logo di halaman turunan
├──────────────────────────────┤
│                              │
│      Konten (maks 1024 px)   │  margin 16 px, jarak antar bagian 16-24 px
│                              │
├──────────────────────────────┤
│ ( Dashboard Input Laporan Profil ) │  Dock melayang, pill kaca, 4 item ikon + label
└──────────────────────────────┘
```

- **Header**: kiri logo (halaman menu) **atau** tombol kembali (halaman turunan); judul halaman; nama SPBU huruf besar biru. Kanan: chip inisial pengguna (ke Profil).
- **Tombol kembali**: kembali ke halaman asal (riwayat navigasi). Tanpa riwayat: ke menu induk.
- **Peran** (`src/lib/roles.ts`): dock, kartu menu Input/Laporan, dan isi Profil hanya menampilkan modul milik peran. Halaman di luar hak akses menampilkan kartu kunci "Halaman ini tidak tersedia untuk peran X" + tombol Ke beranda. Beranda: ABH/Pengawas = Dashboard, Kepala Shift = Input, Security = APAR & APAB.

| Peran | Dock | Kartu Input |
|---|---|---|
| ABH | Dashboard, Input, Laporan, Profil | semua |
| Pengawas | Dashboard, Input, Laporan, Profil | Stok awal, Input Bongkaran, Plan Pengiriman, Kualitas Harian, Uji Pasca Penerimaan, APAR (data utama & area, label QR) |
| Kepala Shift | Input, Laporan, Profil | Stok awal, Input Bongkaran, Plan Pengiriman, Kualitas Harian, APAR |
| Security | Input, Profil | APAR & APAB saja |
- **Konfirmasi keluar**: bila meninggalkan form bongkaran yang belum selesai atau Kualitas Harian dengan baris belum disimpan (lewat tombol kembali, dock, atau tautan), muncul sheet "Keluar dari form …?" dengan **Ya, keluar** (merah) dan **Tetap di sini**.
- **Dock**: 4 item, item aktif berlatar `primary/10` dan teks biru. Label 12 px huruf besar.
- **Bottom sheet**: semua form tambahan / ubah / detail muncul dari bawah (maks 88% tinggi layar, lebar maks 576 px), pegangan, judul + deskripsi + tombol tutup ×, footer tombol.
- **Toast**: atas tengah, kaca, ikon + teks, hilang otomatis.
- **Breakpoint**: HP < 768 px (satu kolom, kartu); `md` ≥ 768 px (tabel rekap); `lg` ≥ 1024 px (grid 3-4 kolom).

Peta halaman:

| Menu | Halaman | Rute |
|---|---|---|
| Dashboard | Dashboard | `/` |
| Input | Menu Input (kartu) | `/input` |
| | Stok Awal Shift | `/stok` |
| | Input Bongkaran (mulai / berjalan) | `/input/bongkar` |
| | Form bongkaran 14 langkah + Finish | `/input/:id` |
| | Plan Pengiriman | `/plan` |
| | Edit SO & LO (halaman tabel, satu permintaan) | `/plan/so/:id` |
| | Kualitas Harian | `/kualitas` |
| | Uji Kualitas Pasca Penerimaan | `/sample` |
| | APAR & APAB (dashboard) | `/apar` |
| | Inspeksi APAR & APAB (pindai / kode) | `/apar/inspeksi` (`?terkirim=`) |
| | Inspeksi satu unit | `/apar/inspeksi/:id` |
| | Data utama APAR & APAB (daftar) | `/apar/data` |
| | Form unit APAR/APAB | `/apar/data/unit/:id` (`baru`) |
| | Label QR APAR & APAB | `/apar/label` (`?unit=`) |
| | Unit APAR/APAB (tujuan QR) | `/apar/unit/:id` |
| Laporan | Menu Laporan (kartu) | `/laporan` |
| | Catatan Persediaan BBM | `/laporan/persediaan` |
| | Berita Acara | `/laporan/ba` |
| | Riwayat Pembongkaran MT | `/laporan/bongkaran` |
| | Riwayat Tracking LO | `/laporan/lo` |
| | Riwayat Kualitas Harian | `/laporan/kualitas` |
| | Riwayat Uji Takaran (+ BA PDF) | `/laporan/takaran` (`/laporan/tera` dialihkan) |
| | Riwayat Inspeksi APAR | `/laporan/apar` |
| Profil | Profil, Kalkulator, Pengaturan SPBU, Anggota | `/profil`, `/kalkulator`, `/pengaturan`, `/anggota` |
| (tanpa dock) | Login | saat belum masuk |

**Tarik untuk segarkan** (`shell/use-pull-segarkan.ts`, `shell/pull-segarkan.tsx`): di puncak halaman (HP, sentuh), tarik ke bawah ≥ 64 px lalu lepas. Indikator bulat putih dengan ikon `RefreshCw` muncul di bawah header, berputar mengikuti tarikan (abu-abu → biru primer saat siap), lalu berputar terus selama memuat. Data bersama dimuat ulang dari server dan isi halaman dipasang ulang agar setiap halaman mengambil datanya lagi. Bila isian di halaman sudah diubah, halaman **tidak** dipasang ulang (ketikan tidak hilang). Tidak aktif saat halaman sudah tergulir, keyboard terbuka, sheet/dialog terbuka, atau sentuhan dimulai di kanvas tanda tangan, slider, atau elemen `data-tanpa-tarik`.

---

## 8. Komponen

File di `src/components/ui/` (dasar), `src/components/bongkaran/` (khusus FLOQ), dan `src/components/apar/`.

| Komponen | File | Anatomi & varian | Status |
|---|---|---|---|
| **Button** | `ui/button.tsx` | Varian: `primary` (biru padat + bayangan), `glass`, `soft`, `ghost`, `danger`. Ukuran: `default` 44 px, `lg` 56 px, `sm`/`pill` 44 px bulat, `icon` 44 × 44 | disabled 50% opasitas, tekan scale .97. Tombol yang **dikunci karena syarat** (mis. stok awal) tidak boleh biru pudar: abu-abu netral `neutral-200`/`neutral-700`, ikon gembok, dan label berisi alasannya ("Isi stok awal dulu") |
| **Input** | `ui/input.tsx` | Kotak `inset-field` 48 px, teks 16 px, satuan di kanan (`L`, `mm`, `°C`, `ml`, `L/mm`, `kg`) | fokus: latar putih + cincin biru |
| **Select** | `ui/select.tsx` | Pemicu seperti Input + chevron; daftar kaca `glass-3` | daftar selalu di atas sheet |
| **Choice** | `bongkaran/form-bits.tsx` | Segmented pill (Shift 1/2) di dalam `inset-field` | terpilih: putih + teks biru |
| **Field** | `form-bits.tsx` | Label `tag` + isi + hint kecil | |
| **Ladder** | `form-bits.tsx` | Daftar label-nilai di kotak inset + baris total tebal | |
| **CheckRow** | `form-bits.tsx` | Checkbox besar + teks konfirmasi | |
| **Pill** | `ui/pill.tsx` | Kapsul `tag` huruf besar + ikon opsional, satu baris. Nada: `neutral`, `primary`, `info`, `success`, `error`, `cyan` | |
| **GlassCard** | `ui/glass-card.tsx` | Kartu kaca level 1/2/3, radius 16 | |
| **Kartu (Dashboard)** | `pages/Dashboard.tsx` | Kartu putih padat: ikon biru + judul `headline-md` (+ subjudul) di kiri, aksi kecil di kanan, isi di bawah | |
| **Sheet** | `ui/sheet.tsx` | Bottom sheet padat: pegangan, judul, deskripsi, ×, isi gulir, footer | |
| **Toast** | `ui/toast.tsx` | Kaca, ikon + pesan | |
| **Tabs** | `ui/tabs.tsx` | Segmented dengan indikator geser (form: Bongkaran/Quality/Quantity/Finish) | |
| **SectionHeader** | `section-header.tsx` | Judul bagian `headline-md` + aksi kanan | |
| **StatTile** | `stat-tile.tsx` | Label tag + ikon + angka + hint | nada primary/error |
| **MenuCard** | `menu-card.tsx` | Kartu menu Input/Laporan: ikon biru 44 px, judul, satu kalimat, baris status dengan **tiga nada** (`nada`): biru `ok` = beres, amber `pengingat` = perlu dikerjakan/belum diatur, merah `anomali` = ada masalah (lewat batas, stop penyaluran, di luar toleransi, insiden terbuka). Lencana angka mengikuti nada | |
| **RecordTable** | `record-table.tsx` | Riwayat: judul huruf besar + chip "n dari total"; **HP = daftar kartu** (judul, baris keterangan, lencana kanan, chevron); **≥ md = tabel** (header tag, kolom BBM berupa chip, kolom Aksi) | baris bisa membuka halaman atau pop up |
| **ChipFilter** | `chip-filter.tsx` | Baris chip pilihan tunggal, bisa digeser | aktif: biru padat |
| **DateFilter** | `date-filter.tsx` | Chip Hari ini / 7 hari / Bulan ini / Semua / Pilih tanggal (+ 2 kolom tanggal). Di Plan & Tracking LO, tanggal kirim mendatang selalu ikut tampil | |
| **StatusBanner** | `status-banner.tsx` | Kotak status ikon + judul + detail; nada idle/success/error | |
| **StokGate** | `stok-gate.tsx` | Kartu merah "Stok awal Shift N belum diisi" + tombol "Isi stok awal" | |
| **PhotoSlot** | `photo-slot.tsx` | Label + pill Wajib/n foto + grid thumbnail (hapus ×) + tombol kamera besar garis putus-putus | memproses: spinner |
| **SignaturePad** | `signature-pad.tsx` | Kotak bergaris putus rasio 5:2 "Ketuk untuk tanda tangan" → **pop up** dengan kotak panduan bergaris, garis dasar ×, tombol Hapus/Batal & Simpan. Setelah simpan: gambar + lencana "Ulangi". Hasil dipotong mengikuti tinta | |
| **LeaveGuard** | `leave-guard.tsx` | Sheet konfirmasi keluar dari form | |
| **StepRail** | `pages/FormBongkar.tsx` | 14 bulatan nomor bisa digeser, pemisah antar fase, aktif biru besar | lengkap/terkunci |
| **Kaleng (ilustrasi)** | `kaleng-sample.tsx` | Kaleng: tutup, label `K1/K2/K3`, isi warna produk | |
| **lo-fields** | `lo-fields.tsx` | ErrorBox, ProdukSelect, SupplySelect yang dipakai bersama Plan, Edit SO & LO, dan langkah 2 bongkaran | |
| **KalengDetail** | `kaleng-detail.tsx` | Pop up detail uji kaleng (lihat 9.2) | |
| **UnitCard** | `apar/unit-cek.tsx` | Checklist satu unit APAR/APAB: kode + pill tipe, isi ulang, Semua butir baik, butir Baik/Tidak, catatan, foto | Hanya baca setelah dikirim |
| **QrImg** | `apar/qr.tsx` | Gambar QR (data URL) untuk alamat halaman unit | memuat: kotak berdenyut |
| **QrScanner** | `apar/qr.tsx` | Sheet kamera persegi + bingkai bidik putih; kolom "Atau ketik kode unit" + Buka | tanpa dukungan kamera: kotak penjelasan |
| **PlanReminder** | `shell/plan-reminder.tsx` | Tanpa tampilan: toast + notifikasi 06:00 | |

---

## 9. Layar per layar

Format tiap layar: **tujuan**, **isi berurutan**, **status khusus**.

### 9.1 Login
- Tengah layar: logo FLOQ, kartu kaca berisi **Email**, **Password**, tombol **Masuk**.
- Bawah layar: 3 lapis gelombang biru lembut (opasitas 0,14 / 0,20 / 0,28). Copyright di bawah kartu.
- Status: memuat, salah password (pesan merah), akun belum terdaftar sebagai anggota SPBU.

### 9.2 Dashboard (hanya data)
Semua kartu putih padat, ikon + judul di dalam kartu. Urutan **wajib** (HP, satu kolom):

1. **Kartu operasional**: ikon kalender dalam bulatan biru muda, label "OPERASIONAL SPBU", tanggal ("Kamis, 8 Okt 2026"), pill shift berjalan dengan titik hijau berdenyut ("Shift 1 (06:00 - 13:59)").
2. **Status Bongkaran Pekan Ini** (Sen-Min), di kanan "W41 - Okt 2026" dengan panah pekan sebelum/berikut.
   - 7 kotak tinggi: label hari (SEN…MIN), tanggal 2 digit dalam bulatan, **titik oranye** di bawah bulatan = ada plan pengiriman, ikon status: centang hijau = sesuai, segitiga merah + kotak merah muda = anomali susut/D15, "—" = tidak ada data, "…" = hari ini masih berjalan.
   - Hari ini: kotak biru muda, bulatan biru padat. Hari mendatang tanpa plan: pudar.
   - Legenda: ● Plan pengiriman (oranye), ● Anomali susut/D15 (merah).
   - Ketuk tanggal → sheet: **Plan pengiriman** (produk, volume, shift, SO, LO, supply point, status), **Penerimaan** (bongkaran + Q&Q), **Kualitas** (D15 bongkar & uji harian), **Kuantitas** (tera bejana, stok awal per produk).
3. **Bongkaran Hari Ini** (judul jadi "Total Bongkaran" bila rentang bukan hari ini): pill rentang ("Hari ini" + ikon filter) yang membuka DateFilter.
   - 3 kotak: Diterima (+ "x dari y LO"), Transport loss (+ %), Discharge loss (+ %).
   - Daftar per produk (titik warna produk, nama, "n MT", Vol. diterima) yang **dapat dibuka (dropdown)**: MT, diterima, transport loss L & %, discharge loss L & %, dan daftar MT (nopol, LO, waktu, diterima, T/D) yang menuju form.
   - 2 kotak **SLA** ber-ikon (Req MS2 → selesai, Gate out → selesai).
4. **Rencana vs Realisasi** (plan hari ini, "Target n L"): per produk "x dari y LO dibongkar (z%)", bar dua lapis (padat = dibongkar, pudar = on delivery/delivered), "n L dibongkar (n L berjalan)" vs "n L target".
5. **Kualitas Harian (D15)**: pill toleransi; per produk kotak dengan garis warna produk, D15 acuan, D15 uji + selisih, pill Sesuai/Tidak sesuai/Belum.
6. **Kaleng Sample**:
   - Kartu kepala: ikon, judul, keterangan toleransi, **tombol ⓘ** (pop up ketentuan 4 poin), 4 kotak ringkas (Sampel sesuai, Ada anomali, Belum uji pasca penerimaan, Pembaruan).
   - Kartu akordeon per produk: ikon warna produk, nama + chip spesifikasi, nama tangki; kanan: D15 terkini (selisih), Bongkar terakhir, pill status, chevron.
   - Isi: label "Kiri terbaru, kanan terlama"; **3 kaleng** (HP: geser ke samping, kartu 85% lebar; layar lebar: 3 kolom).
     - **Kaleng 1** (terbaru): garis tepi tebal warna produk (merah bila anomali), lencana "Kaleng 1, terbaru" + "Segel sesuai", ilustrasi kaleng, **D15 sample mobil tangki (uji saat bongkar)** besar + selisih vs depot, lalu Waktu bongkar, No SO, No LO, Mobil tangki (nopol / komp.), tautan "Lihat detail uji".
     - **Kaleng 2-3**: versi ringkas; kaleng 3 menampilkan "Retensi: dibuang saat kaleng baru masuk" (amber).
     - **Slot kosong**: garis putus-putus, "Slot kaleng n kosong", tanggal plan kirim berikutnya.
   - **Pop up detail uji** (judul "Kaleng n Produk", status di atas):
     1. **Data DO Mobil Tangki**: Nomor SO, Nomor LO (tebal), Tanggal & waktu penerimaan (+ selesai bongkar), Supply point, Nopol, Driver (+ pengangkut), Tangki tujuan, tabel Kompartemen-Nomor segel.
     2. **Parameter Uji Density** (toleransi di kanan): blok *Sample mobil tangki per kompartemen (isi kaleng)*, *D15 dokumen depot*, *Uji kualitas pasca penerimaan (tangki pendam)*. Tiap blok: "Density observe: x g/ml", "Suhu: y °C", **kotak D15 disorot** di kanan (+ selisih vs depot). Lalu Air & sampel.
     3. **Data Retensi Kaleng Sampel**: posisi kaleng, masa simpan, kondisi segel, petugas uji pasca penerimaan.
     - Footer: Berita Acara, Tutup.
7. **LO Tracking**: 6 kotak status berwarna (Proses, OS, Planned, On Delivery, Delivered, Closed) + "Total n LO"; ketuk ke Riwayat Tracking LO.
8. **Proteksi Kebakaran** (bila ada unit APAR): strip jumlah unit (APAR terpasang | APAR cadangan | APAB), lalu 4 kotak (Baik, Ada temuan, Belum bulan ini, Isi ulang lewat) + "n unit"; ketuk ke dashboard APAR.

**Di antara kartu operasional dan kalender**: pengingat amber **Plan pengiriman besok belum dibuat** (tautan ke Plan) dan kartu Status penyaluran. Pengingat tidak lagi muncul sebagai toast.

**Laptop (≥ 1024 px, `lg`)**: kartu 3-8 dalam grid 2 kolom berpasangan: Bongkaran Hari Ini | Rencana vs Realisasi, Kualitas Harian | LO Tracking, Kaleng Sample selebar 2 kolom, Uji Takaran | Proteksi Kebakaran. Urutan HP tidak berubah (pakai `lg:order-*`, bukan memindah markup).

**Keadaan kosong diringkas**: produk yang belum diuji (Kualitas Harian) atau belum punya sampel (Kaleng Sample) digabung jadi **satu baris** ("5 produk belum diuji: Pertalite, …"), diketuk untuk membuka rinciannya. Jangan menampilkan lima baris berisi "Belum".

### 9.3 Menu Input
- **Bar wajib Stok Awal Shift** paling atas: merah "Isi stok awal Shift n" / netral "Stok awal Shift n terisi".
- Grid 2 kolom, 5 **MenuCard**: Input Bongkaran, Plan Pengiriman, Kualitas Harian, Uji Kualitas Pasca Penerimaan, **APAR & APAB**. Tiap kartu menampilkan status hidup, mis. "1 bongkaran belum selesai", "Plan besok belum dibuat", "Shift 1 belum diuji", "1 penerimaan belum diuji", "Bulan ini belum diinspeksi".

### 9.4 Stok Awal Shift
- Kartu shift: judul "Shift n (jam)", tanggal, pill Tersimpan/Wajib diisi, pilihan tanggal & shift (Choice).
- Satu kartu per tangki: Tinggi ATG/deepstick (mm, volume terisi otomatis dari tabel kalibrasi), **Stok awal** (L), Pengeluaran dispenser (diisi akhir shift).
- Petugas, tombol Simpan. Riwayat stok + DateFilter.

### 9.5 Input Bongkaran & Form bongkaran
**Input Bongkaran**: kartu "Bongkaran baru" (pill jumlah SO siap), StokGate bila stok belum diisi, tombol **Mulai bongkaran baru** (terkunci tanpa stok), daftar **Bongkaran Berjalan**.

**Form** (`/input/:id`):
- Atas: tab fase **Bongkaran / Quality / Quantity / Finish**; status simpan otomatis + nopol.
- Kartu langkah: "Langkah n dari 14", judul, penjelasan, **StepRail** 14 nomor.
- Isi langkah: PhotoSlot wajib + field + banner status. Bawah: tombol kembali (←) + tombol utama "Simpan & lanjut".
- Keluar sebelum selesai → konfirmasi (lihat bagian 7).

| # | Fase | Langkah | Isi utama |
|---|---|---|---|
| 1 | Bongkaran | Foto Mobil Tangki | Foto depan MT, **nopol** |
| 2 | | Dokumen LO & Data Bongkaran | Foto LO, pilih SO & LO dari Plan, tanggal/jam datang (shift otomatis), driver, pengangkut, Ship To, produk/SO/LO (otomatis), volume DO, density & suhu depot, D15 dokumen, gate out depot, kompartemen |
| 3 | | Buku Tera Mobil Tangki | Per kompartemen: **Tinggi T2 mobil tangki** (mm, penuh lebar), **Kapasitas** (L), **Kepekaan** (L/mm). Teks bantu: selisih liter = kepekaan × selisih mm (0,3 × −5 = −1,5 L) |
| 4 | | ATG Sebelum Pembongkaran | Tangki pendam; kartu **"Pembacaan berdasarkan ATG"** (tinggi/volume/suhu); totalisator awal nozzle |
| 5 | | Kelengkapan Safety | APAR, arde, atribut safety |
| 6 | | Segel Kompartemen | Kotak merah: cocokkan dengan dokumen LO fisik, foto, nomor segel per kompartemen, konfirmasi |
| 7 | | Deepstick Tangki Pendam (Sebelum) | Tinggi deepstick + volume |
| 8 | | Water Content Kompartemen MT | Nihil / Ada air (+ foto draining) |
| 9 | | Deepstick Kompartemen MT vs Buku Tera | Tinggi T2 (tetap) vs hasil deepstick; banner "Selisih −5 mm ≈ −1,5 L"; izin penanggung jawab bila selisih > batas |
| 10 | Quality | Sampel Minyak Kompartemen | Foto sampel atas & bawah |
| 11 | | Kualitas Density | Density & suhu per kompartemen → D15, selisih vs depot (anomali = berhenti) |
| 12 | Quantity | Hose & Fillport | Foto + konfirmasi |
| 13 | | ATG Setelah Pengisian | Jam selesai, jam baca ATG (≥ 10 menit), ATG setelah, totalisator akhir |
| 14 | | Dipping Manual Tangki Pendam (Sesudah) | Dipping + **tanda tangan pop up** penerima, security, supir (wajib); pengawas & ABH (bisa nanti) |

**Finish**: tangga perhitungan (stok awal, DO, stok teoritis, real stok, **Discharge gain/loss L & % volume DO**); transport loss + banner bila melewati batas; tombol unduh **Excel (template BA)**, **PDF BA saja** (cepat), **PDF + foto**, **JPG**; teks WhatsApp + Kirim WA; tanda tangan pengawas & ABH.
**Bongkaran selesai terkunci**: tidak bisa diubah atau dihapus; label "Bongkaran selesai, data terkunci". Buka kembali hanya untuk BA anomali oleh pengawas.

### 9.6 Plan Pengiriman
- Banner amber (≥ 06:00 bila plan besok belum ada): "Plan pengiriman besok belum dibuat" + Buat plan besok + Aktifkan notifikasi.
- Tombol besar **Permintaan baru (MS2)** → sheet: Tanggal kirim, Supply point, Tanggal & jam MS2, Ship To, PO SAP (opsional); **baris produk**: Produk, Volume L, hapus, **Shift 1/2 per produk (wajib)**; Tambah produk; Simpan (terkunci saat menyimpan).
- Kartu **Status SO & LO**: DateFilter + 8 kotak status (bisa jadi saringan).
- **Tabel Plan Pengiriman** (RecordTable, satu baris per LO): Tgl kirim, No SO, No LO (LO lama dicoret → LO baru bila alih supply), Produk, Volume, Shift, Supply point, Permintaan MS2, Status. Plan bertanggal kirim mendatang selalu tampil.
- Form permintaan MS2: volume per produk dipecah otomatis, **tiap 8.000 L = 1 LO** (16.000 L → 2 LO; 20.000 L → 8.000 + 8.000 + 4.000). Pratinjau "= n LO" tampil di bawah tiap produk.
- Ketuk baris → halaman **Edit SO & LO** (`/plan/so/:id?lo=<id>`, bukan pop up):
  - Kartu atas: data permintaan MS2 (hanya dibaca: supply point, Ship To, waktu MS2, total LO & liter) + field **Nomor SO**.
  - Tabel **Daftar LO**, kolom: No (+ tombol hapus untuk pengawas), Produk / Volume (maks. 8.000 L) / Shift, Nomor LO / Status. Di HP isian bertumpuk dalam sel; di layar lebar berjajar sesuai judul kolom. Baris yang diketuk ditandai garis biru dan digulir ke tengah.
  - LO Delivered/Closed: baris terkunci (ikon kunci, nomor, "dari LO lama", nopol MT, pill status).
  - Status **Alih Supply** membuka baris tambahan: nomor LO baru + supply point baru.
  - LO lama di atas 8.000 L dipecah otomatis menjadi beberapa baris (latar kuning + catatan).
  - Tombol **Batal** dan **Simpan & kembali**; simpan otomatis kembali ke Tracking LO asal (`/plan` atau `?dari=/laporan/lo`). Keluar dengan perubahan belum disimpan memunculkan konfirmasi.

### 9.7 Kualitas Harian (Density Harian, Water Content Harian, Kirim ke grup WA)
- Menu **Kualitas Harian** (`/kualitas`) berisi dua submenu terpisah, masing-masing dengan form & laporan WhatsApp sendiri, sekali sehari di shift 1 paling lambat 10:00:
  - **Density Harian** (`/kualitas/density` → form `/kualitas/:tanggal/1`): density, suhu, pump test per produk, foto hydrometer, foto struk pump test (disimpan di riwayat aplikasi, **tidak ikut kolase grup WA**), foto pengembalian minyak. Dikunci sampai stok awal shift diisi.
  - **Water Content Harian** (`/air` → `/air/isi`): per tangki tinggi air (tombol Nihil), foto stik pasta air, tindakan wajib bila ada air.
- **Kirim ke grup WA** (`/kualitas/kirim`): tombol hijau aktif setelah keduanya selesai hari ini (abu-abu bergembok + alasan bila belum). Satu kolase berisi foto density & water content (foto disimpan sementara 3 hari di HP pengisi) + satu laporan gabungan "Laporan Kualitas Harian BBM (Density & Water Content)".
- **Setiap kartu input (produk & tangki) punya kotak Simpan sendiri**: amber bergaris tebal + tombol biru "Simpan" selama belum disimpan, hijau "Tersimpan jam" + "Simpan ulang" setelahnya (`components/bongkaran/simpan-baris.tsx`). Selesai ditolak bila ada kartu belum disimpan.
- Kartu kepala: "Uji Q&Q Shift n", tanggal, pill Selesai/Sebagian tersimpan/Belum diuji, jam uji, shift, petugas.
- **Uji kualitas (density)**: kartu per produk: Produk, Density, Suhu, Pump test, tangga (density observasi, D15, acuan D15 bongkaran, selisih), baris status + **tombol Simpan per baris** ("Tersimpan jam" / "Belum disimpan"). Uji produk lain.
  - **Langkah terakhir**: PhotoSlot wajib *Foto struk pump test* & *Foto pengembalian minyak ke tangki*.
- **Tera takaran** tidak lagi di form ini: kartu tautan "Tera takaran bejana 20 L, sekarang di menu Input > Uji Takaran". Ladder pump test hanya uji kualitas.
- Ringkasan pump test + tombol **Selesaikan uji** (ditolak bila ada baris belum disimpan / foto belum ada). Riwayat + DateFilter.

### 9.8 Uji Kualitas Pasca Penerimaan
- Penjelasan singkat (**wajib** setiap penerimaan, boleh langsung setelah bongkar). **Belum diuji**: baris bongkaran (produk, nopol, tanggal, selesai bongkar, pill "Wajib diuji" merah).
- Ketuk → sheet: waktu uji (otomatis saat dikirim, tidak bisa diketik), density, suhu, tangga (D15 tangki, D15 depot, D15 saat bongkar, selisih), petugas, catatan, Simpan uji.
- **Sudah diuji**: daftar hasil + pill Sesuai/Tidak sesuai.

### 9.9 APAR & APAB
- **Dashboard** (`/apar`):
  - Kartu kepala: ikon pemadam merah, "Proteksi Kebakaran", jumlah pulau/APAR/cadangan/APAB; tombol **Mulai / Lanjutkan inspeksi (x/n) / Lihat inspeksi hari ini**, **Pindai QR**, **Label QR**, **Data utama**.
  - 3 kartu jumlah (APAR terpasang, APAR cadangan, APAB), lalu 5 kotak: Kondisi baik (x/n, hijau), Ada temuan (merah bila > 0), Belum bulan ini (amber), Isi ulang (lewat / ≤ 30 hari), **Uji instansi (12 bln)** (merah bila ada yang lewat, amber bila ≤ 30 hari/belum dicatat; selebar 2 kolom di HP). Chip saring tambahan **Uji instansi**; baris unit menampilkan "Uji instansi s/d …" bila lewat/≤ 30 hari.
  - **Per area**: ikon pin, nama area, kode unit, pill Baik / n temuan / n belum.
  - **Daftar unit** + chip saring (Semua, Temuan, Belum bulan ini, Isi ulang): kode, tipe, lokasi, tanggal diperiksa, peringatan isi ulang, pill status, chevron → halaman unit.
- **Inspeksi** (`/apar/inspeksi`), per unit di lokasi, tanpa inspeksi massal:
  - Banner hijau setelah kirim: "Inspeksi APAR-01 terkirim (baik/ada temuan). Lanjutkan ke unit berikutnya: n unit belum".
  - Kartu kepala: ikon pemadam, "Inspeksi per unit di lokasi" + petunjuk; tombol utama **Pindai QR unit**; field "Label QR rusak? Ketik kode unit" + **Buka** (kode salah: pesan merah).
  - **Bulan ini: x dari n unit** + bar progres; chip Belum / Sudah / Semua; baris unit (kode, tipe, lokasi, tanggal & petugas) dengan pill Belum / Baik / Temuan. Baris tidak membuka form: inspeksi hanya dari QR atau kode.
- **Inspeksi satu unit** (`/apar/inspeksi/:id`): kartu unit (kode besar, pill tipe, jenis, kapasitas, lokasi, isi ulang), tombol **Semua butir baik**, butir **Baik / Tidak**, catatan (wajib bila temuan), **foto wajib**; kartu bawah: Petugas, Tanggal (hari ini), **Kirim inspeksi APAR-01** → kembali ke pemindai. Unit yang sudah dikirim hari ini: ringkasan + **Koreksi inspeksi hari ini**. Keluar sebelum kirim memunculkan konfirmasi.
- **Data utama** (`/apar/data`, ubah oleh ABH & Pengawas; jumlah pulau hanya ABH di Pengaturan): 4 kotak ringkas (pulau pompa, APAR terpasang, cadangan, APAB); tombol **Tambah APAR / APAB**, Label QR, Jumlah pulau (ke Pengaturan), "Tambah 1 APAR di n pulau yang belum punya"; **Unit tersimpan** (chip saring + RecordTable: kode, tipe, jenis & kapasitas, lokasi, isi ulang, pill isi ulang lewat/≤ 30 hari) — ketuk baris membuka form; **Area / lokasi** (pulau otomatis dari jumlah pulau, area lain + hapus bila kosong; "Tambah area" membuka bottom sheet).
- **Form unit** (`/apar/data/unit/:id`, hanya ABH & pengawas; peran lain melihat keterangan): tipe (APAR / APAB, hanya unit baru; kode & kapasitas awal ikut tipe), bila jenis Powder (DCP) pilihan **Sistem DCP** Pressure System (PS) / Cartridge dengan keterangan efek ke checklist, kode (unik), kapasitas, jenis media, lokasi, jadwal isi ulang, **Pemeriksaan instansi terakhir** (tanggal, hint "Berlaku sampai …(maks. 12 bulan)") + **Instansi pemeriksa**, centang cadangan; **Batal / Simpan unit**; unit lama: Kondisi unit, Label QR, Hapus unit.
- **Label QR** (`/apar/label`): chip saring (Semua/APAR/APAB), tombol **Cetak / simpan PDF (n label)**; label putih berbingkai hitam: pita merah di atas berisi ikon pemadam + nama SPBU utuh (boleh 2 baris), lalu QR 100 px + kode 22 px tebal, tipe (kotak bergaris), jenis & kapasitas, lokasi. Warna dicetak (print-color-adjust: exact). Saat cetak: 3 kolom.
- **Unit** (`/apar/unit/:id`, tujuan QR): QR + kode besar, tipe, jenis/kapasitas, lokasi; chip isi ulang; tombol **Inspeksi unit ini**, Cetak label, Data utama; **Kondisi terakhir** (tanggal, petugas, temuan merah, catatan, foto); **Kalender kepatuhan inspeksi** (pemilih tahun, 12 kotak bulan 4/6 kolom: hijau ✓ baik, merah ⚠ temuan, merah putus-putus × terlewat, amber • bulan ini, abu bulan mendatang/sebelum terdaftar; ketuk bulan untuk detail; "Kepatuhan YYYY: x dari n bulan (%)"; catatan amber "Periksa setiap 30 hari…"); **Riwayat inspeksi**. Unit terhapus: "Unit tidak ditemukan".
- **Pindai QR**: sheet kamera belakang (bingkai bidik + garis pindai bergerak, "Arahkan label QR ke dalam kotak", tombol senter bila didukung, getar saat terbaca). Dekoder: BarcodeDetector bila ada, jsQR untuk iPhone & browser lain. Kamera gagal: ikon kamera dicoret + pesan penyebab (izin ditolak / tidak ada kamera / dipakai aplikasi lain / bukan https) + **Coba lagi**. Cadangan: **Kamera tidak jalan? Ambil foto label** (foto dibaca jsQR) dan "Label rusak? Ketik kode unit". QR berisi kode unit saja juga dikenali.

### 9.9b Pelaporan Insiden, Near miss & Kerusakan
- **Form** (`/insiden/baru`, semua peran): 3 kartu jenis (Insiden / Near miss / Kerusakan, kartu terpilih biru), Kategori (Select per jenis), Tanggal & Jam kejadian, Lokasi (pulau + area APAR + Area lain), Peralatan (datalist dispenser/nozzle), Uraian, Dampak/korban (wajib untuk insiden), Dugaan penyebab, Tindakan yang sudah dilakukan, Tingkat risiko (Rendah/Sedang/Tinggi), Foto (wajib untuk insiden & kerusakan), Pelapor; tombol **Kirim laporan …** → Riwayat Insiden dengan banner hijau dan baris biru.
- **Riwayat** (`/laporan/insiden`): kartu "n laporan belum selesai" + tombol Laporkan, DateFilter, chip Jenis & Status; RecordTable (Tanggal, Jenis, Kategori, Lokasi, Risiko, Pelapor, Status); baris terbuka oranye.
- **Detail** (`/laporan/insiden/:id`): kartu ringkas (jenis, kategori, waktu, lokasi, risiko, status), uraian/dampak/penyebab/tindakan/pelapor/PIC, foto 96 px; **Tindak lanjut** (linimasa terbaru di atas); form **Tambah tindak lanjut** (status, PIC, target selesai, catatan) untuk ABH/Pengawas/Kashift.

### 9.10 Menu Laporan
Grid 2 kolom (3 di layar lebar), 7 MenuCard: Catatan Persediaan BBM, Berita Acara (merah bila menunggu tanda tangan), Riwayat Pembongkaran MT, Riwayat Tracking LO, Riwayat Kualitas Harian, Riwayat Tera (merah bila ada nozzle di bawah batas), Riwayat Inspeksi APAR (merah bila ada unit dengan temuan).

### 9.11 Halaman laporan (semua memakai RecordTable)

Aturan umum: setelah **submit**, aplikasi pindah ke riwayatnya (stok → Catatan Persediaan, kualitas harian & pasca penerimaan → Riwayat Kualitas Harian, bongkaran selesai → Riwayat Pembongkaran dengan tombol "Laporan WA & unduh BA", insiden → Riwayat Insiden, MS2 / Edit SO & LO → Tracking LO, unit APAR → Data utama). Data baru: banner hijau + baris biru (`BARIS_BARU`); perlu perhatian (SO/LO belum terbit, insiden terbuka, tera lewat): baris oranye (`BARIS_ORANYE`).

| Halaman | Penyaring | Kolom (urut) |
|---|---|---|
| **Catatan Persediaan BBM** | Produk (Select), DateFilter | Pratinjau: Tanggal, Shift, Stok awal, Terima, Keluar, Selisih; tombol **Unduh Excel / PDF** (format template asli) |
| **Berita Acara** | DateFilter, 4 kotak status (Semua/Selesai/Anomali/Draft) | BBM, Nopol, Tanggal/Jam, No BA, Volume, Tanda tangan ("Menunggu Pengawas, ABH"), Status |
| **Riwayat Pembongkaran MT** | DateFilter, chip produk | **Produk, Tgl penerimaan, No SO, No LO, Nopol & supir**, Volume, Transport loss, Discharge loss (L & %), SLA (Req / Gate out), Keterangan (pill), Status, Progress tindakan |
| **Riwayat Tracking LO** | DateFilter, chip status (dengan jumlah) | **Tgl permintaan kirim, No SO, No LO, Produk, Volume, Supply point, Nopol MT, Status** (Closed dengan ikon kunci). Ketuk baris → halaman **Edit SO & LO**, simpan kembali ke Riwayat Tracking LO |
| **Riwayat Kualitas Harian** | DateFilter, chip jenis (Uji harian / Uji pasca penerimaan), chip produk | Tanggal, Waktu, Jenis, BBM, Density, Suhu, D15, Acuan, Selisih, Status |
| **Riwayat Uji Takaran** | DateFilter, chip Semua / Melebihi toleransi / Sesuai, kartu Berita Acara Uji Takar | Tanggal, Nozzle, Produk, Opsi, Hasil, Petugas, Status |
| **Riwayat Inspeksi APAR** | DateFilter, chip Semua / Ada temuan | Tanggal, Kode, Tipe, Jenis & kapasitas, Lokasi, Temuan, Tindak lanjut, Petugas, Hasil. Ketuk baris → halaman unit (data & riwayat) |

### 9.12 Profil, Kalkulator, Pengaturan, Anggota
- **Tanda tangan**: tombol "Ketuk untuk tanda tangan" membuka **layar penuh** (area gambar sebesar layar, kotak panduan, putar HP untuk area lebar); **Simpan tanda tangan** → pratinjau "Gunakan tanda tangan ini?" dengan **Ulangi / Ya, simpan**. Tanda tangan tersimpan tampil ringkas (gambar 48 px + Ulangi).
- **Dashboard**: kartu Kualitas Harian bisa diketuk → pop up highlight uji terakhir produk itu; banner amber bila sertifikat tera nozzle lewat / ≤ 30 hari.
- **Profil**: kartu identitas (inisial, nama, pill peran, email, SPBU), 3 StatTile (bila punya bongkaran), grup **Alat bantu** (Kalkulator), grup **Akun & SPBU** (ABH: Pengaturan SPBU, Anggota & akun per peran, Data utama APAR & APAB, Data acuan; semua: **Ganti kata sandi** (bottom sheet), Keluar).
- **Kalkulator**: Density observasi + Suhu → D15 (angka besar); Tangki + Ketinggian → volume dari tabel kalibrasi.
- **Pengaturan SPBU** (ABH) kini menu daftar ke halaman terpisah: Identitas SPBU, Data Dispenser (RecordTable + sheet form: unit, merk, nomor seri, pulau), Nozzle & Tera Metrologi (RecordTable: nozzle, produk, dispenser, no. sertifikat, tanggal tera, berlaku s/d, pill Tera lewat / ≤ 30 hari / Belum dicatat / Berlaku; baris oranye bila lewat/≤ 30 hari; sheet form dengan hint "Berlaku sampai …"), Sold To & Ship To (ABH & Pengawas), Data utama APAR, Aturan Pemeriksaan, Data Acuan. Isi lama (referensi): Nama SPBU, Kode, Alamat, logo; **Jumlah pulau pompa** & **Jumlah dispenser** (+ jumlah nozzle); nama default (Petugas penerima, Pengawas, Security, ABH, Perusahaan pengangkut); **Nozzle Dispenser**; **Proteksi Kebakaran** (ringkasan + tautan ke Data utama APAR & APAB); Aturan (Toleransi density 15°C, Batas kurang vs tera, Tunggu sebelum baca ATG, Liter per 1 DO, PIN penanggung jawab); Data acuan tabel.
- **Anggota** (ABH, mode server): kartu **Buat akun baru** (Nama, Peran, Email, Kata sandi sementara + tombol acak, keterangan hak akses peran, tombol **Buat akun <peran>**, kotak hijau email & sandi yang dibuat); daftar anggota (nama/email, Select peran, ikon kunci = atur ulang kata sandi lewat bottom sheet, hapus); **Hak akses per peran**; lipatan "Daftarkan akun yang sudah ada".


### 9.12b Uji Takaran (bejana 20 L)
- **Dashboard > kartu Uji Takaran** (setelah Proteksi Kebakaran): ikon gelas ukur, sub "Bejana ukur 20 L, batas -60 ml", tautan Riwayat; 4 kotak: Hari ini (hijau / amber bila belum ada, teks merah bila ada yang lewat), Lewat toleransi bulan ini (merah bila > 0), Nozzle diuji x/total bulan ini, Uji terakhir (tanggal, jam, nozzle); daftar **Hasil terakhir per nozzle**: Nozzle n, produk, P nilai, M nilai (merah bila lewat; baris merah muda).
- **Input > Uji Takaran** (`/takaran`): kartu kepala (ikon gelas ukur, "Uji takaran nozzle", toleransi -60 ml); Nomor nozzle & Produk (input teks + datalist); 2 tombol radio besar **P · Preset** / **M · Manual** (centang bila nozzle itu sudah diuji hari ini); Hasil (ml, sufiks ml); kotak status langsung "Nozzle 3 Pertalite, Preset = -40 ml" hijau (dalam toleransi) / merah (melebihi toleransi -60 ml). Kartu foto: **Dudukan bejana & water pass** dan **Hasil pengukuran**, masing-masing grid 3 kolom pratinjau + tombol "Ambil foto" (pill Belum / n foto); keterangan "Tanggal, jam, SPBU, nozzle, dan opsi tercetak otomatis pada foto"; Petugas, Catatan; tombol **Kirim hasil Nozzle n · Preset/Manual**. Daftar **Hasil uji hari ini (n)** bernomor, baris terbaru biru, melebihi toleransi oranye; ketuk → pop up detail (angka besar, pill, foto utuh, Hapus). Keluar saat ada isian → sheet "Keluar dari uji takaran?".
- **Cap foto**: pita gelap di bawah foto; baris 1 kuning tebal "dd/mm/yyyy hh:mm:ss WIB", baris 2 "SPBU · Nozzle n Produk", baris 3 "Uji takaran 20 L · opsi · jenis foto".
- **Berita Acara Uji Takar** (kartu di Riwayat Uji Takaran): ikon dokumen, keterangan, isian Tanggal uji + "n hasil, n lewat", tombol **BA saja (PDF)** (glass) dan **BA + Lampiran foto (PDF)** (utama). PDF A4: pita judul biru tua, nama SPBU, tabel info 4 kolom, tabel hasil per nozzle dengan kolom Tanggal & Jam (kepala biru, Sesuai hijau / Tidak Sesuai merah), catatan mode & batas tera, 2 kotak ringkasan, tanda tangan, kaki halaman abu.
- **Laporan > Riwayat Uji Takaran**: DateFilter, chip Semua / Melebihi toleransi / Sesuai, RecordTable (Tanggal, Nozzle, Produk, Opsi, Hasil, Petugas, Status), baris oranye bila melebihi toleransi.

### 9.13 Multi SPBU: Unit Bisnis, Siapkan SPBU, Database Tangki
- **Pemilih SPBU** (ABH): nama SPBU di bawah judul header + chevron; ketuk → bottom sheet "Pilih SPBU" (cari bila > 6 unit, baris ikon gedung + nama + kode, centang SPBU aktif) dan tombol **Dashboard unit bisnis & tambah SPBU**. Peran lain: nama SPBU biasa.
- **Unit Bisnis** (`/unit`, ABH; kartu "Unit bisnis: n SPBU" di atas Dashboard): kartu kepala (ikon gedung, "n unit bisnis", Sinkronkan, **Tambah SPBU**); 4 StatTile (Data siap x/n, Q&Q hari ini x/n, Bongkaran bulan ini + anomali, Insiden terbuka); cari + chip saring (Semua, Perlu perhatian, Belum siap, Siap); RecordTable **Unit bisnis**: SPBU (nama + kode), Data SPBU (pill Siap / Belum diisi / Identitas kurang / Tangki kosong), Q&Q 7 hari (7 kotak: hijau 3 shift, kuning sebagian, abu belum), Bongkar (bln) + anomali merah, APAR (bln) x/n, Insiden, Pengawas / akun, Terakhir aktif. Baris oranye = perlu perhatian. Ketuk baris → SPBU aktif berganti, buka Dashboard. Sheet **Tambah SPBU**: nama, kode.
- **Database tangki kosong**: kartu kuning `TangkiBelumAda` (ikon tabung, "Database tangki belum diisi", keterangan, tombol **Isi database tangki** untuk pengawas/ABH) di Dashboard, menu Input (menggantikan kartu stok awal), halaman Stok Awal (menggantikan form), Input Bongkaran; tahap ATG sebelum bongkar menampilkan keterangan kuning sebagai ganti pilihan tangki.
- **Siapkan Data SPBU** (`/siapkan`, wajib untuk pengawas & ABH bila identitas kosong; tangki boleh menyusul, tombol "Mulai pakai FLOQ, tangki diisi nanti"; tanpa tombol kembali): kartu "Lengkapi data SPBU dulu" + 2 langkah (amber = belum, hijau ✓ = lengkap); 1. Identitas (nama, kode, alamat, jumlah pulau pompa, jumlah dispenser); 2. Database tangki (daftar + **Tambah tangki**); tombol **Data lengkap, mulai pakai FLOQ** aktif bila keduanya lengkap. Kepala shift & security: kartu "Data SPBU belum lengkap" + Periksa lagi + Keluar.
- **Database Tangki** (`/pengaturan/tangki`, ABH & pengawas): baris per tangki (ikon tabung warna produk, "Tangki n Produk", kapasitas, rentang mm, jumlah baris, tanggal kalibrasi, pill OK / n titik janggal). **Form tangki**: Produk, Nomor tangki, Tanggal kalibrasi; kartu **Tabel kalibrasi** (petunjuk salin dari Excel, pilihan satuan mm / cm, kotak tempel monospace, Pilih file CSV); pratinjau "Terbaca: n baris, tinggi a–b mm, kapasitas c L", peringatan merah titik volume turun, isian **Uji: tinggi (mm)** → volume; Catatan; Batal / Simpan tangki; Hapus tangki.

---

### 9.12a Foto pump test & tera
- Uji Takaran: beberapa nozzle dikerjakan bersamaan di satu halaman (daftar uji + "Tambah nozzle / produk lain"). Hanya uji lengkap yang terkirim, dengan satu tanda tangan petugas & security; sisanya tetap di halaman dan minta tanda tangan baru.
- Density harian: foto pengembalian minyak wajib per produk dan struk boleh lebih dari satu foto; label produk ikut ke lampiran BA Pump Test (`fotoProduk`).

### 9.12a 10 aturan UX & form ringkas (tahap 1: density harian, totalizer)
Aturan (pedoman, bukan hukum kaku): **Jakob** pola yang sudah dikenal; **Hick** sedikit pilihan, sisanya otomatis; **Fitts** tombol utama besar di bawah layar; **Miller** isian dibagi 3-4 kelompok, angka panjang bertitik; **Proximity** isian dan hasilnya berdekatan; **Von Restorff** satu tombol biru per layar, merah hanya untuk masalah nyata ("belum" bukan merah); **Serial Position** hal terpenting di atas, tindakan di bawah; **Tesler** yang diketahui aplikasi tidak ditanyakan; **Doherty** setiap ketukan dijawab (Menyimpan… → tersimpan); **Peak-End** layar penutup berisi ringkasan dan langkah berikutnya.
- Pengecualian: di luar toleransi tetap wajib ukur ulang + penjelasan; angka totalizer shift lalu tidak ditampilkan sebelum petugas mengetik; tindakan berisiko tetap meminta konfirmasi.
- Daftar periksa layar baru: satu tombol utama di bawah; tidak menanyakan data yang sudah ada; paling banyak 4 kelompok; hal terpenting tanpa menggulir; ada status menyimpan/berhasil/gagal; ada layar penutup.
- Komponen `components/bongkaran/form-ringkas.tsx` (Kelompok, Kolom, PilihanKetuk, DiisiOtomatis, FotoRingkas, Tersimpan, BilahAksi) dan `input-liter.tsx` (titik ribuan otomatis). Teks minimal 14 px, angka ukur 24 px. Tombol utama menyebut isian yang kurang dan membawa ke sana. Peringatan tidak muncul saat angka masih diketik.
- **Density harian**: satu produk per layar (hanya produk yang dijual), volume 1 L dan nozzle tunggal otomatis, pindah ke produk berikutnya setelah disimpan, lalu "Periksa dan kirim".
- **Totalizer**: satu tombol untuk semua nozzle yang siap (boleh sebagian). Penjualan > `BATAS_JUAL_NOZZLE_L` (5.000 L per nozzle per shift) wajib diperiksa. Catatan terbaru diambil ulang sebelum menyimpan supaya langkah manual dan digital tidak saling menimpa. PIC tersimpan per nozzle.

### 9.12a-2 Satu gaya untuk semua fitur
- **Kolom** (`Input`, `Select`, `Textarea`, `InputLiter`): putih, garis 1,5 px, fokus biru. **Label**: 15 px tebal, huruf biasa (tidak ada lagi huruf kapital semua). Teks terkecil 13 px.
- **Pilihan diketuk**: `kelasPilihan(aktif)` di `lib/gaya-pilihan.ts` (terpilih = garis & teks biru, latar biru muda). Biru pekat hanya untuk tombol utama.
- **Foto**: `FotoRingkas` (dipakai `FotoWajib`) dan `PhotoSlot`, kotak putus-putus lalu hijau setelah terisi.
- **Filter tanggal**: `DateFilter` / `PilihPeriode` memakai tombol `PemilihPeriode`; filter bulan memakai `PemilihBulan` (mundur/maju satu ketukan). **Filter data**: `ChipFilter`, sampai 4 pilihan berupa tombol, lebih dari itu satu kolom pilihan.
- **Tombol kirim** form di `BilahAksi`, menempel di bawah layar.
- **Warna status**: merah = `error` (masalah nyata), kuning = `amber` (belum / perlu dicek), hijau = `emerald`, biru = `primary`. Keluarga warna lain tidak dipakai.
- **Grafik** (`components/dashboard/charts.tsx`): batang & garis bergradasi, tumbuh sekali saat muncul (mati bila pengguna memilih kurangi gerak), kartu nilai saat disentuh. Rugi merah, untung biru, selalu dengan tanda minus/plus.
- **Dashboard Losses**: ringkasan biru tua (total, % DO, dibanding periode lalu), kolom dua arah per hari/pekan atau jumlah berjalan, sebaran tiap bongkaran per produk dengan pita batas, peringkat supir/nopol, tabel lengkap dilipat.
- **Stock opname**: kemajuan kelengkapan di atas, hanya data yang kurang yang tampil, isian berpasangan bersebelahan, angka bertitik otomatis.

### 9.12a-3 Soft UI gading & kobalt (berlaku untuk semua halaman; mengganti warna & kaca di bagian 4 dan 6)

- **Permukaan**: latar `#efe9e0`, kartu gading timbul (`glass-1` tombol & panel kecil, `glass-2` kartu, `glass-3` sheet & bar bawah), jalur/segmen cekung (`cekung`). Tanpa blur dan tanpa orb.
- **Warna**: kobalt `#1f4fd8` untuk tombol utama (`kobalt`), navigasi aktif, dan seri grafik tunggal; arang `#2b2f36` untuk teks dan pil saringan aktif. Hijau, kuning, merah hanya untuk status.
- **Huruf**: Figtree. Tombol berbentuk pil, kartu radius 20 px, kolom isian radius 14 px dengan garis tepi tegas.
- **Navigasi bawah**: pil mengambang, menu aktif terisi kobalt.
- **Saringan**: satu baris pil (1H, 7H, 30H, Bulan, Semua + kalender untuk pilihan lain/tanggal sendiri), rentangnya ditulis di bawah pil. Saringan dan pilihan tampilan selalu di atas data: di atas halaman, atau tepat di bawah judul kartu bila hanya untuk kartu itu; tidak pernah di bawah grafik. Gaya: `kelasPil`. Dashboard memakai 7H, 30H, Bulan, 3B.
- **Teks kartu**: kartu hanya memuat judul, angka, dan status yang berubah. Penjelasan tetap ada di tombol "?"; bantuan halaman (`InfoHalaman`) tampil di header. Halaman tidak mengulang judul header.
- **Grafik**: EvilCharts (Recharts + Motion, MIT) disalin ke `src/components/evilcharts`, dipakai lewat `grafik-evil.tsx` dan dimuat malas. Perubahan terhadap aslinya ditandai komentar `HERMES`.
- **KPI**: pie progres dengan nilai di tengah (`capaianKpi`); untuk losses dan waktu, penuh = target tercapai.
- **Stok BBM**: gauge setengah lingkaran berwarna produk dengan volume liter di tengah dan persen di ujung jarum; tanda batas kritis 20% dan rendah 40% lebih tegas.
- **Batalkan unduhan**: `eksporStore.batal()`; setiap penyimpanan file wajib didahului `cekBatal()`, dan halaman mengabaikan galatnya lewat `dibatalkan(e)`.

### 9.12a-4 Arsip Google Drive (`/pengaturan/drive`)

- ABH menyambungkan sekali: salin skrip Google Apps Script, pasang sebagai aplikasi web di akun Google-nya, tempel URL-nya. Kunci & URL hanya ada di server (`bbm_drive`, tanpa akses klien).
- Dikirim otomatis (PDF + Excel): BA setelah disetujui ABH, closing shift setelah dikunci, stock opname saat ABH/pengawas/admin mengunduh versi final (bukan draf).
- Folder: `HERMES / SPBU / YYYY-MM Bulan / jenis`. Versi baru menggantikan yang lama (lama ke Sampah), kecuali PDF BA yang fotonya sudah terhapus cut-off.
- Alur kode: `kirimKeDrive` (pemicu) → `SinkronDrive` (latar belakang) → `jalankanDrive` → RPC `bbm_drive_klaim` → `drive-berkas.ts` → fungsi server `bbm-drive` → skrip Google.

### 9.12b Verifikasi isian & PIC input
- `src/lib/verifikasi.ts`: angka di luar batas wajar **ditolak** (suhu 15-45 °C; density 15 °C 0,70-0,79 untuk gasoline, 0,80-0,89 untuk solar/dex; density dokumen depot tidak cocok dengan hitungannya). Angka janggal (di luar toleransi, sama persis dengan uji penerimaan, atau sama persis tiga hari) membuka dialog **Periksa angka ini**: centang sudah diukur ulang + penjelasan. `cekPenjelasan` menolak teks asal-asalan.
- PIC input = akun yang masuk (`usePic`), disimpan di uji harian per produk, pasca penerimaan, uji takaran, dan tiap tahap bongkaran (`picTahap`). Tampil di detail uji dan Executive Summary.

### 9.12c Temuan & PIC (`/temuan`)
- ABH/pengawas mengirim temuan ke satu, beberapa, atau seluruh personil ber-akun, dengan tindak lanjut yang diminta dan tenggat. Tombol **Kirim ke PIC** di Executive Summary mengisi form otomatis.
- Status: belum dikerjakan → dikerjakan sebagian → menunggu verifikasi (semua PIC selesai) → ditutup / dikembalikan. PIC mengisi catatan + foto; tugas muncul di Inbox dan email. Ditulis lewat RPC `bbm_temuan_kirim` & `bbm_temuan_aksi`.

### 9.13a Lupa password (halaman masuk)
- "Lupa password?" → email → kode 6 angka dikirim ke email (edge function `bbm-lupa`) → password baru → masuk otomatis. Kode berlaku 15 menit, sekali pakai, maksimal 5 kali salah, 1 kode per menit, 5 kode per hari. Pesannya sama walau email tidak terdaftar. Sesi lama di perangkat lain dikeluarkan.

### 9.14 Absensi Personil (Operation > Absensi)
- Kartu status per personil (Belum masuk / Bekerja / Istirahat / Pulang) dengan jam masuk, total istirahat, dan jam kerja berjalan.
- Tombol aksi sesuai status: **Absen masuk**, **Mulai istirahat**, **Selesai istirahat**, **Absen keluar**. Tiap aksi meminta izin lokasi (GPS) lalu membuka pemindai **QR absensi SPBU**; ditolak bila di luar radius atau QR bukan milik SPBU ini.
- Personil hanya melihat dirinya sendiri (akun ditautkan di Daftar Personil); ABH/pengawas melihat semua dan boleh mengabsenkan.
- **Isi absen manual** (`/absen/manual`, ABH/pengawas, tanpa GPS): tanggal, personil, jadwal (Shift 1/2/3, Middle 09:00 = MS2, Normal), jam masuk/keluar, alasan wajib. Catatan yang sudah punya jam masuk hanya bisa dilengkapi jam keluarnya. Rekap dan Excel menandai "manual" beserta alasan.
- **Rekap** bulanan per personil (hadir, terlambat, jam kerja, istirahat) + unduh Excel. **Pengaturan** (ABH/pengawas): titik lokasi, radius, unduh/ganti poster QR A4.

### 9.14b Inbox & Housekeeping
- **Inbox**: satu kartu dropdown per modul (ikon modul: Operation, Delivery, HSSE & Guard Patrol, Finance, plus **Perawatan** (kunci pas) dan **Housekeeping** (sapu)), lencana jumlah (merah bila ada yang lewat), ketuk untuk membuka rincian.
- **Housekeeping** (`/ops/kalender?kategori=hk`): kalender progres sebulan (persen form lengkap, warna status, titik merah = temuan). Ketuk tanggal → pop up daftar area → ketuk area → **form checklist dalam pop up**; simpan menutup pop up dan memperbarui kalender. Menu Perawatan & Housekeeping terpisah.
- **Riwayat**: baris riwayat yang punya data belum closing menampilkan lonceng amber + teks (mis. "2 bongkaran belum selesai", "3 LO belum closed"); menu Riwayat berlencana jumlahnya.
- **Penjelasan fitur** tidak ditulis di halaman/kartu, tetapi lewat ikon **Information** (ⓘ, `components/ui/info-pop.tsx`) yang membuka pop up.

### 9.14c Dashboard pilihan per peran
- Chip pilihan di atas Dashboard: **ABH**: Operation, Sales/Finance, HSSE & Guard Patrol; **pengawas & kepala shift**: Operation, HSSE & Guard Patrol; **Admin/Cashier**: Sales/Finance; **Security**: Security, HSSE; **Cleaning Service**: Housekeeping. Pilihan terakhir diingat per perangkat.
- **Sales/Finance**: penjualan BBM (totalizer × harga), closing shift (setoran & selisih), petty cash. **HSSE**: stop penyaluran, proteksi kebakaran (APAR), guard tour, insiden, grounding. Proteksi kebakaran pindah dari Dashboard Operation ke HSSE.

### 9.14e Dashboard: pemilih, periode, KPI, grafik
- **Header biru beranda** (hanya di Dashboard, `HeaderBeranda` di `shell/app-header.tsx`): latar `#0047b8`, tombol menu (sidebar) kaca di kiri; di kanan nama pengguna (tebal) dan jabatan · nama SPBU rata kanan, lalu avatar inisial putih bercincin paling kanan; bilah status HP (`theme-color`) ikut biru. Header menyambung ke **panel biru** (gradasi `#0047b8 → #1f6ad8`, sudut bawah 28 px, lingkaran dekoratif samar): label "Operasional SPBU" + tanggal (kiri) dan pil shift berjalan dengan titik hijau (kanan), lalu panel pemilih dashboard. Unit Bisnis (ABH) ada di Pengaturan SPBU, tidak di dashboard; nama SPBU cukup di header.
- **Pemilih dashboard** (tab kartu gaya aplikasi Telkomsel, `PanelDashboard`): baris tab sama lebar (ikon + nama pendek: Operation, Sales, HSSE, Security, Housekeeping) di atas latar biru; tab aktif putih bersudut atas 16 px dan menyatu ke panel putih di bawahnya lewat lengkung cekung 12 px (sudut panel di sisi tab tepi menjadi siku). Panel berisi ikon bergradasi warna modul, nama & cakupan dashboard aktif. Tanpa geser horizontal; panah kiri/kanan berpindah tab. Satu pilihan saja (Admin, Cleaning Service) → panel tanpa baris tab.
- **Filter Tanggal** (di bawah header biru, di atas kartu KPI): tombol selebar layar di HP (kanan, lebar menyesuaikan di layar lebar) dengan kotak ikon corong biru (membesar saat hover, mengecil saat ditekan; titik amber bila periode bukan bawaan), label "Filter Tanggal", periode + rentang ringkas ("Bulan ini · 1 – 23 Okt 2026"), chevron berputar saat terbuka; ketuk → bottom sheet preset (7 hari, 30 hari, bulan ini, bulan lalu, 3 bulan) dengan rentang tanggal tiap preset, dan rentang sendiri (dua tanggal + Terapkan). Periode berlaku untuk KPI & grafik.
- **KPI** (gaya kartu referensi): kartu panel berisi ringkasan "n dari m KPI capai target" + cincin persentase, lalu **dropdown per modul** (titik status tiap KPI, n/m capai; modul pertama yang ada KPI merah terbuka). Kartu KPI putih 2 kolom: titik status + judul + chevron, angka 22 px, pil perubahan ↗/↙ terhadap periode sebelumnya (hijau membaik, merah memburuk), rincian kecil, lalu **garis tren** (area bergradasi + titik akhir, warna status) rata kanan di bawah kartu: nilai KPI per ≤ 6 bagian periode, satu titik data = garis datar. Ketuk → pop up definisi, rumus, target, sumber, periode sebelumnya, tombol Tindak lanjuti. Daftar KPI: [`docs/KPI.md`](docs/KPI.md).
- **Grafik** (`components/dashboard/charts.tsx`, SVG tanpa pustaka): batang satu seri (≤ 32 px, ujung membulat 4 px, label nilai di atas batang bila ≤ 10 batang, sumbu bilangan bulat untuk data jumlah, grid putus-putus samar, ketuk/hover menampilkan nilai; per hari ≤ 14 hari, per pekan bila lebih panjang agar batang tetap lebar; kosong → "Belum ada data") batang horizontal per kategori (`HBarChart`: label + titik warna, nilai di kanan, jalur abu) dan donat (di HP donat di atas, legenda selebar kartu di bawah; celah 2 px antar-irisan, angka di tengah, legenda dengan persen; ketuk irisan/legenda menyorot). Palet kategori tervalidasi CVD; warna produk tetap per produk; kondisi APAR memakai warna status.
  - Operation: kartu **Volume diterima** = angka besar total liter + pil perubahan vs periode sebelumnya, jumlah bongkaran/anomali, ubin angka per produk (titik warna produk, liter, jumlah bongkaran, %), lalu grafik batang volume per hari/pekan. Sales & Finance: penjualan BBM per hari, penjualan per produk, metode pembayaran (closing). HSSE: kondisi APAR & APAB, laporan insiden per hari/pekan, **lama stop penyaluran per produk** (batang horizontal; hanya bagian waktu yang jatuh di periode, yang masih berhenti dihitung sampai sekarang).
- **Inbox**: grup **Persetujuan & Paraf** (ikon stempel) selalu paling atas: persetujuan 1 & akhir petty cash, Create Settlement (pengaju), realisasi (Admin/Cashier), tanda tangan Berita Acara sesuai peran, paraf kartu perawatan & housekeeping, dan insiden dengan PIC pengguna.

### 9.14f Detail Tracking LO (`/laporan/lo/:planId/:loId`)
Ketuk baris Tracking LO → halaman detail: kartu ringkas (No LO besar, SO, status, produk, volume, supply point, tanggal kirim) dengan tombol **Edit / update pengiriman** (ke Edit SO & LO; LO Closed terkunci), lalu **stepper vertikal** gaya timeline: kolom kiri bulan + bulatan tanggal (hijau selesai, biru berjalan dengan cincin, abu belum, merah dihapus, cyan alih supply) dihubungkan garis, kartu kanan berisi tahap (Permintaan MS2, SO terbit, LO terbit, Dalam pengiriman, Diterima di SPBU, Closed), jam, tag, dan rincian. Di bawahnya **Riwayat submit & perubahan** (terbaru di atas, waktu + pelaku); riwayat dicatat otomatis setiap plan disimpan (`denganJejak` di `lib/plan.ts`, disimpan di `meta.riwayat` bbm_plans).

### 9.14g Stepper pengajuan & tindak lanjut (`components/ui/stepper.tsx`)
Semua laporan yang punya alur pengajuan/tindak lanjut memakai stepper vertikal yang sama (Detail LO, detail insiden / near miss / kerusakan / stop penyaluran, detail Pengajuan Anggaran, detail WBS). Bulatan: hijau selesai, biru tahap terbaru (cincin), abu belum, merah ditolak/dihapus, cyan alih supply; kartu tahap berisi judul, tag status, waktu · pelaku, dan rincian (catatan, foto, BA). **Tahap terbaru dapat diketuk** (seluruh kartu + tombol biru) untuk membuka form di **pop up bottom sheet**:
- Insiden & stop penyaluran: Tambah tindak lanjut (status bawaan Ditindaklanjuti, PIC, target, catatan, foto, BA, jam penyaluran kembali); tahap akhir "Selesai / closing" menampilkan target & PIC.
- Pengajuan Anggaran: Pengajuan dibuat → Persetujuan 1 Admin/Cashier → Persetujuan akhir ABH (pop up Setujui/Tolak) → Settlement (pengadaan; ke Create Settlement) → Realisasi / Pembayaran reimburse (ke form realisasi). Ditolak = tahap merah, tahap berikutnya tidak ditampilkan.
- WBS: Laporan masuk → Ditinjau … → Selesai (pop up status + catatan).
- Tracking LO: tahap berjalan membuka Edit / update pengiriman.

### 9.14h Pembaruan Delivery, penjualan, keuangan, APAR
- **Plan & Tracking LO** satu halaman (`/plan`): permintaan MS2, status SO & LO per status, tabel LO; ketuk LO → detail stepper `/plan/lo/:planId/:loId` (edit/update dari tahap berjalan). `/laporan/lo` dialihkan ke `/plan`; Security melihat tanpa tombol buat permintaan. Hak ubah: ABH & Pengawas mengubah dan menghapus SO/LO yang belum Closed; Kepala Shift mengubah (tanpa hapus). LO Delivered (sedang dibongkar) diubah nomornya lewat "Ubah nomor LO" agar bongkaran ikut berubah; LO Closed terkunci.
- **Penjualan bersih** = selisih totalisator − pump test shift yang sama (uji kualitas, Q&Q, uji takaran) di Totalizer, Closing, Dashboard Sales, dan Catatan Persediaan (`jualPerProduk(recs, pumpTest)`; Laporan SO sudah mengurangi tera sendiri).
- **Kartu Pump test** di Dashboard Operation: total liter periode, jumlah uji per jenis, chip per produk, tautan Riwayat.
- **Bar bawah Cleaning Service**: Dashboard, Operation, [Lapor], HSSE, **Keuangan** (ikon tangan-koin, paling kanan).
- **Pasca penerimaan**: ringkasan atas (hijau semua diuji / amber / merah terlewat) lalu kartu per produk: garis & ikon warna produk, lencana jumlah belum diuji di ikon, pil status (Terlewat/Belum diuji/Lengkap), hasil uji terakhir, dan baris penerimaan menunggu uji (tombol Uji).
- **Kategori pengajuan anggaran** (15 kategori, `KATEGORI_PETTY`) dengan saran akun COA; **PilihCari** (`components/ui/pilih-cari.tsx`): tombol seperti input → bottom sheet berisi kotak cari + daftar (label, keterangan, lencana Saran). Dipakai untuk kategori dan akun COA.
- **E-sign realisasi**: tanda tangan Admin/Cashier (wajib) dan penerima dana (opsional) dengan SignaturePad layar penuh; tampil di stepper dan tercetak di voucher PDF (kolom KASIR & halaman lampiran Dibayar/Diterima).
- **Inspeksi APAR & APAB**: kartu ringkasan merah bergradasi (bulan, cincin progres, Belum/Temuan/Lewat masa/≤ 30 hari, tombol putih Pindai QR), kotak kode manual, filter, lalu kartu unit (ikon status, kode & tipe, lokasi, pil status, inspeksi terakhir, chip temuan/isi ulang/instansi; ketuk → data unit).

### 9.14i Pemeriksaan silang bongkaran & lampiran foto BA
- **Batas pemeriksaan silang** (`Rules.batas*`, diatur di Pengaturan > Aturan Pemeriksaan; hasil di `Derived.cek`), tidak memblokir tahap; melewati batas = banner merah, kotak input bercincin merah, dan toast setelah berhenti mengetik ±1 detik:
  - Langkah 4 & 13: volume layar ATG vs volume tabel kalibrasi dari tinggi ATG, batas ±2 L.
  - Langkah 7: tinggi deepstick tangki pendam vs tinggi ATG sebelum bongkar, batas ±10 mm (kolom "Pembanding ATG" di sebelah input).
  - Langkah 9: per kompartemen bila selisih > 50 L; total transport gain/loss > 50 L. Tinggi T2 acuan buku tera tampil sebagai kotak biru muda bergaris putus (baca saja), berbeda dari input deepstick.
  - Langkah 13: isian **Penerimaan real P-Insyst** (`penerimaanPinsyst`) dibandingkan langsung dengan penerimaan ATG, beda ≥ 1 L diberi peringatan.
  - Langkah 14: volume deepstick vs volume ATG sesudah bongkar, batas ±20 L (mm ikut ditampilkan).
- **Finish**: transport gain/loss > 50 L → banner merah (discharge gain/loss tidak diberi batas 50 L) "lakukan pemeriksaan kembali" + kotak rekap bercincin merah. Rekap quantity menambah **Selisih ATG vs deepstick** (sebelum/sesudah, mm & L) dan **P-Insyst vs ATG**; baris yang sama masuk teks WA.
- **Lampiran foto BA (PDF)**: grid 4 kolom bingkai 3:4, foto dimuat utuh sesuai rasio asli (tidak gepeng/terpotong) di latar abu muda; dikelompokkan per tahap dengan pita bernomor, tahap kecil berbagi satu baris (12 foto/halaman), keterangan slot + jam foto, kepala halaman (BA, MT, produk, tanggal) dan nomor halaman.
- **Aturan Pemeriksaan hanya Admin Aplikasi** (super admin, `app.superadmin`): ABH dan peran lain hanya melihat. Database menjaga lewat trigger `bbm_settings_jaga_aturan`: simpanan pengaturan dari selain super admin tetap tersimpan, tetapi `rules` dan `pinPenanggungJawab` dikembalikan ke nilai lama.
- **Panduan foto vertikal**: slot foto kosong menampilkan ikon HP yang berputar dari mendatar ke tegak (`.hp-tegak`, mati saat reduced motion); pratinjau foto berbingkai 3:4.

### 9.14j Lembar progres ekspor / unduh file
- Semua pembuatan file (BA bongkaran Excel/PDF/PDF + foto/JPG, BA Uji Takar, label APAR PDF/JPG, Laporan Operasional Excel/PDF, Catatan Persediaan, BA Laporan Bulanan, voucher petty cash PDF/Excel, absensi Excel & poster QR, arsip ZIP foto) dibungkus `ekspor(judul, async (lapor) => …)` (`src/lib/ekspor.ts`).
- `LembarEkspor` (lembar bawah global, di atas lembar proses): cincin persentase besar, bilah progres bergradasi dengan kilau, teks tahap nyata ("Memuat foto 12/28", "Menyusun lampiran foto 8/28", "Menggambar halaman 2/3"), lama berjalan, dan "jangan tutup aplikasi". Tidak dapat ditutup selama proses.
- Persentase memakai laporan nyata (foto dimuat `muatFoto` 4 sekaligus, tiap foto lampiran, tiap halaman, progres ZIP); di antara laporan merambat pelan menuju batas di bawah tahap berikutnya (maks. 97%), tidak pernah mundur. Selesai: 100% hijau "… berhasil dibuat", tertutup sendiri 1,8 detik. Gagal: merah dengan pesan galat + tombol Tutup.
- Simpan otomatis sebelum ekspor tidak memunculkan lembar "Berhasil!" kedua.

### 9.14k Unduhan BA dropdown, lama proses bongkaran, selang uji kualitas
- **Unduhan Berita Acara** (Finish): satu dropdown "Pilih format unduhan" (Excel template BA, PDF BA saja, PDF BA + foto, JPG; ikon + keterangan, PDF BA saja & PDF BA + foto berikon sama) lalu satu tombol "Unduh …". Pilihan terakhir diingat per perangkat (`floq-format-ba`).
- **Lama proses bongkaran** = mulai tahap 1 (laporan dibuat, `createdAt`) sampai laporan ditutup (`finishedAt`; `lamaProses()` di `sop.ts`). Tampil di kartu Finish (mulai → selesai, durasi; draf: "Berjalan sejak tahap 1"), kolom "SLA & proses" Riwayat Bongkaran, dan teks WA. Ringkasan lama memakai kolom `finished_at`.
- **Dashboard Kualitas Harian**: tiap produk yang sudah diuji menampilkan garis waktu "Pasca penerimaan {tgl jam} → uji harian {tgl jam}" dan lencana "selang {durasi}" antara uji pasca penerimaan acuan dan uji kualitas harian terakhir.

### 9.14l Kartu Status Pengiriman LO dengan logo produk
- Daftar LO di Plan & Tracking LO berupa kartu (gaya "Status Pengiriman Terakhir"): kotak logo produk putih di kiri (`LogoProduk`, SVG di `src/assets/produk/`, dipangkas ke gambar & dioptimasi svgo), nomor LO + volume (KL), "Planning {tanggal}" + chip shift, SO · supply point, status (titik berdenyut untuk Planned / On Delivery) dan "Realisasi {tanggal, jam}" hijau bila sudah dibongkar. Kartu oranye = SO/LO belum terbit; biru = baru disimpan. Laptop: 2 kolom.
- Motion ringan: kartu muncul berurutan (`.kartu-lo`, fade + naik 8 px, jeda 45 ms per kartu), angkat 2 px saat hover, mengecil sedikit saat ditekan, logo membesar 4% saat hover, panah bergeser; semuanya mati saat reduced motion.
- Logo yang sama dipakai di kepala Detail LO. Produk tanpa logo memakai kode produk berwarna.

### 9.14m Totalizer: manual (security) + digital akhir shift (kepala shift)
- Form per shift dua langkah, disubmit per nozzle:
  1. **Totalisator manual** (security; pengawas/ABH sebagai cadangan): angka meter mekanik + **foto wajib** yang dicap tanggal-jam, nama SPBU, nozzle & produk (`compressImage({ cap })`); waktu submit (`manualAt`) dan nama (`manualOleh`) tercatat.
  2. **Digital akhir shift** (kepala shift; pengawas/ABH cadangan): hanya angka akhir. Awal = akhir digital shift sebelumnya (terkunci, ikon gembok); bila shift sebelumnya kosong, awal diisi sendiri. Saat akhir disubmit dan catatan shift berikutnya sudah ada, awal shift berikutnya ikut diperbarui.
- Tab awal mengikuti peran (security → manual, kepala shift → digital); peran lain melihat dengan keterangan siapa yang mengisi.
- **Pembanding**: penjualan digital (akhir − awal) vs penjualan manual (manual shift ini − manual shift sebelumnya) per nozzle; selisih > `rules.batasTotalisatorL` (default 5 L, diatur Admin Aplikasi) → kartu bercincin merah "Periksa ulang angka & foto". Riwayat Totalizer menampilkan kolom Manual & Selisih vs manual serta foto manual.
- Catatan lama (awal/akhir digital + foto opsional) tetap terbaca.

### 9.14n Tanda "Revised by Developer"
- Setiap UPDATE oleh super admin (Admin Aplikasi) yang mengubah isi data riwayat dicap database: trigger `bbm_0_revisi_dev` (fungsi `bbm_private.bbm_revisi_dev`) menulis `revisiDev = { at, oleh: 'Developer', kali }` ke kolom `data` (absen, air, closing, daily, grounding, gts, jadwal, ops, petty, so, takar, totalizer, wbs), `data` + `summary` (reports), atau `meta` (plans). Peran lain tidak dapat menghapus/memalsukan tanda (selalu dikembalikan ke nilai lama). Nama `bbm_0_…` agar berjalan sebelum trigger penjaga lain; kunci laporan tertutup mengabaikan `revisiDev`.
- Tampilan: lencana ungu "Revised by Developer" di setiap daftar riwayat `RecordTable` (otomatis lewat `revisiDari`), kartu LO; baris keterangan lengkap (waktu revisi & jumlah) di Detail LO, Finish bongkaran, detail insiden, petty cash, WBS, dan totalizer.
- Migrasi: `supabase/migrations/20261025120000_bbm_revisi_dev_dan_jaga_aturan.sql` (juga berisi kunci Aturan Pemeriksaan).

### 9.14o Kualitas Pasca Penerimaan: kartu dropdown berlogo, uji terlewat tetap bisa
- Satu kartu dropdown per produk dengan `LogoProduk` (sama seperti Tracking LO), lencana jumlah belum diuji, status (n terlewat / belum diuji / lengkap) dan panah; isi dibuka-tutup dengan animasi grid-rows. Produk yang punya penerimaan belum diuji terbuka otomatis.
- Isi kartu: uji terakhir, daftar penerimaan belum diuji (tombol "Uji sekarang" untuk yang terlewat), 3 penerimaan terakhir yang sudah diuji.
- Daftar = penerimaan 7 hari terakhir **ditambah semua penerimaan yang belum diuji berapa pun umurnya**, sehingga penerimaan terlewat tidak hilang dan tetap dapat diuji. Form uji menampilkan catatan "uji terlambat"; tanggal & jam uji dicatat otomatis saat hasil dikirim.

### 9.14p Closing bongkaran, Simpan sementara, bagikan hasil density
- **Closing** (`sudahClosing`, `TTD_CLOSING` di `sop.ts`): laporan selesai/anomali baru berstatus Closing setelah ditandatangani **pengawas dan ABH**. Sebelum itu: Finish menampilkan "Belum closing" + banner; Tracking LO tetap **Delivered** (Closed hanya setelah closing); Riwayat Bongkaran "Selesai · belum closing" / "Menunggu TTD pengawas & ABH". Slot TTD closing hanya dapat diisi pengawas/ABH (UI `bolehTtd`, database `bbm_reports_kunci`: hanya slot yang belum ditandatangani, hanya peran abh/pengawas). **Export BA tetap tersedia sebelum closing** (mis. kepala shift). Berlaku di semua tampilan: Berita Acara ("Selesai · belum closing" / "Closing"), footer form ("menunggu TTD pengawas & ABH" / "Closing, data terkunci"), Dashboard LO (Closed = "TTD pengawas & ABH"), notifikasi daftar Riwayat (jumlah laporan menunggu TTD). Ringkasan tanpa catatan `ttdKurang` **tidak** dianggap closing.
- **Simpan sementara**: tombol di setiap tahap (14 tahap) menyimpan draf saat itu juga lalu membuka modal (Sheet): status simpan, tahap n dari 14, lengkap/belum lengkap (alasan), jumlah tahap lengkap, tombol "Keluar, lanjut nanti" / "Lanjut mengisi"; gagal → "Coba lagi".
- **Density kompartemen**: kartu "Bagikan hasil uji density" (`density-bagikan.tsx`): pratinjau teks WA, **Export foto** (kolase foto density bercap waktu, MT/produk, hasil per kompartemen; lembar progres) dan **Kirim ke WhatsApp** (lembar berbagi HP berisi foto + teks; tanpa berbagi file: foto diunduh, teks dibuka di WhatsApp & disalin).

### 9.14q Input nomor SO & LO manual (Tahap 2)
- Pilihan **Pilih dari Plan** / **Input manual** (`Choice`) di kartu "Nomor SO & LO". Manual: ketik nomor SO, nomor LO (bisa lebih dari satu, `TagInput`), pilih produk (mengisi tangki, Ship To per produk & daftar nozzle totalisator); volume DO diisi sesuai dokumen. Disimpan sebagai `data.soManual` (+ `summary.soManual`, label "manual" di Riwayat Bongkaran).
- Peringatan: LO sudah dipakai laporan bongkaran lain (merah); LO ada di Plan Pengiriman (amber, sebaiknya pilih dari Plan). Input manual tidak mengubah status Tracking LO.
- Validasi tahap: manual wajib SO, minimal satu LO, dan produk; mode Plan tetap wajib pilih SO & LO.

### 9.14r Pilih kompartemen & kolom BA
- Tahap 2 "Kompartemen yang dibongkar": tombol ketuk 1-6 (bisa lebih dari satu, terurut). Melepas kompartemen yang sudah berisi data (deepstick, segel, density) meminta konfirmasi.
- Berita Acara (`slotKompartemen` di `sop.ts`): data diletakkan di kolom/baris "Kompartemen N" sesuai NOMOR kompartemen, bukan urutan input. Nomor di luar 1-6 atau ganda mengisi kolom kosong berurutan. BA lama ikut benar saat diunduh ulang.

### 9.14s Lapor Kejadian & Temuan
- Menu "Laporan Insiden & Near miss" berganti nama menjadi **Lapor Kejadian** (HSSE, judul halaman, riwayat "Riwayat Lapor Kejadian", kartu dashboard, pintasan Lapor).
- Pintasan **Riwayat pelaporan** di atas menu Lapor Kejadian: jumlah laporan & yang belum selesai, ditambah chip per jenis (oranye bila ada yang terbuka) yang membuka riwayat langsung tersaring (`/laporan/insiden?jenis=`).
- Jenis baru **Temuan** (`jenis: 'temuan'`, ikon pindai): kondisi/tindakan tidak sesuai standar dari inspeksi, patroli, atau pengamatan. Kategori: kondisi tidak aman, tindakan tidak aman, kelengkapan safety, kebersihan, pelayanan/SOP, lingkungan, lainnya. Alur form, tindak lanjut, status, dan riwayat sama dengan insiden/near miss.

### 9.14t Submit kualitas harian & kirim WA terpisah; peringatan memori HP
- Form **Density Harian** dan **Water Content Harian** cukup di-submit ("Kirim hasil uji" / "Kirim hasil pemeriksaan") lalu ke halaman Terkirim. Foto disimpan sementara di HP (IndexedDB, 3 hari) untuk laporan WA.
- Menu **Kualitas Harian**: dropdown "Kirim laporan ke grup WA" berisi **Lapor Kualitas Harian**, **Lapor Water Content**, **Lapor Semua** (`/kualitas/kirim?jenis=density|air|semua`). Pilihan yang datanya belum di-submit terkunci dengan alasannya.
- **Peringatan memori HP** (`peringatan-ruang.tsx`, di atas setiap halaman): dicek tiap pindah halaman lewat `navigator.storage.estimate()`; sisa < 300 MB oranye "Memori HP menipis", < 100 MB merah "Memori HP hampir habis". Bisa ditutup sampai aplikasi dibuka ulang (muncul lagi bila memburuk ke kritis).

### 9.14u Tindak lanjut & close Lapor Kejadian
- **ABH, pengawas, kepala shift, dan security** menindaklanjuti dan menutup laporan (`PERAN_TINDAK_LANJUT`; dijaga juga oleh trigger `bbm_jaga_insiden`). Peran lain melapor dan memantau saja; stop penyaluran tetap dapat ditutup semua anggota. Fitur pilih PIC & target selesai dihapus; catatan PIC laporan lama tetap tampil di riwayat.
- Dua tombol di detail laporan yang belum Closed: **Tindak lanjut** (catatan wajib, lampiran opsional, status Ditindaklanjuti) dan **Close laporan** (penyelesaian minimal 10 karakter + foto bukti atau berita acara; stop penyaluran: jam penyaluran kembali).
- Inbox: laporan yang belum closed tampil lewat pengingat menu "Lapor Kejadian" (item PIC dihapus).
- Tile Insiden / Near miss / Temuan / Kerusakan membuka **daftar laporan jenis itu** (`/insiden/daftar/:jenis`), bukan langsung form: tombol "Lapor … baru", chip Belum closed / Closed / Terbuka / Ditindaklanjuti beserta jumlahnya, dan kartu laporan (umur laporan atau tanggal & penutup). Kamera Lapor tetap langsung ke form.
- Label status "Selesai" diganti **Closed** (pill, filter riwayat, stepper).

### 9.14v Bongkaran paralel (1 MT, beberapa produk)
- Input Bongkaran: tombol **Bongkaran paralel (1 MT, 2 produk)** membuat 2 draf dengan `data.grupMt` sama; di dalam form, **Tambah produk (MT sama)** menambah produk berikutnya (atau mengubah bongkaran biasa menjadi paralel lewat kartu "MT ini membawa produk lain?").
- Data administrasi MT (`grup-mt.ts`: nopol & foto MT, driver, pengangkut, Sold To, tanggal/jam datang & keluar depot, safety, foto dokumen LO, buku tera, safety) diisi sekali; setiap simpan otomatis yang mengubahnya menyalin ke laporan lain dalam grup yang masih draft (latar, tanpa lembar proses). Data per produk (SO/LO, tangki, kompartemen, ATG, deepstick, density, TTD) tetap per laporan.
- Panel **Bongkaran paralel · n produk** di atas form: daftar produk dengan tahapnya, pindah antar produk tanpa konfirmasi keluar. Foto administrasi yang dihapus tidak dihapus dari penyimpanan (dipakai laporan lain). Daftar Bongkaran Berjalan menandai "Paralel ·".

### 9.14w Penyesuaian tahap bongkaran & notifikasi anomali
- Urutan tahap 6–7: **6 Deepstick Tangki Pendam (Sebelum)**, **7 Segel Kompartemen**. Tahap 10 cukup **1 foto sampel minyak** (kunci foto `sampel_atas` dipertahankan untuk laporan lama).
- Tombol utama tiap tahap bernama **Submit** (mode baca tetap "Berikutnya").
- Tahap 13: isian jam selesai bongkar & jam baca ATG dihapus; keduanya **tercatat otomatis saat tahap 13 di-submit** (nilai pertama dipertahankan). Aturan "tunggu sebelum baca ATG" tidak lagi divalidasi dan dihapus dari Pengaturan. Bagian pembacaan berjudul **Pembacaan berdasarkan P-Insyst**, dengan foto wajib **Layar Tank form Tank Delivery P-Insyst** (`pinsyst_tank`).
- Submit tahap yang lengkap tetapi melewati batas pemeriksaan silang (`anomaliInput` di `sop.ts`: tabel kalibrasi ATG, deepstick vs ATG, T2 buku tera, transport loss, P-Insyst vs ATG, dipping sesudah) memunculkan pop up **"Periksa kembali data yang Anda isi"** (Periksa lagi / Data sudah benar; tidak memblokir).
- Submit tahap 14 merekap semua selisih berindikasi anomali (`anomaliAkhir`, termasuk transport loss di bawah -0,15% kapasitas & density) dalam pop up **"Terdapat selisih berindikasi anomali"** sebelum masuk Finish.

### 9.14d Pengajuan Anggaran (petty cash)
- Disebut **Pengajuan Anggaran** (ikon tangan & koin) untuk peran selain ABH & Admin/Cashier; seluruh personil kecuali ABH dapat mengajukan.
- Alur: pengajuan → persetujuan 1 Admin/Cashier → persetujuan akhir ABH → **Create Settlement** oleh pengaju (foto struk pembelian + foto barang, nominal belanja; status "Menunggu Settlement") → realisasi Admin/Cashier dengan akun COA → **Cetak voucher petty cash** (PDF) dengan filter rentang tanggal pengajuan, berisi daftar realisasi ber-COA, total & terbilang, tanda tangan, dan halaman lampiran foto struk & barang per pengajuan.
- **Stop penyaluran**: setelah memilih produk, centang **nozzle yang berhenti** per produk (otomatis tercentang semua, bisa dilepas); nozzle tampil di ringkasan & riwayat.

### 9.15 Laporan SO Bulanan (Report > Stock Opname)
- Pilih periode (tanggal 1 s.d. akhir bulan) lalu **Generate 1 klik**: PDF atau Excel sesuai format SO.
- Sebelum generate tampil **cek kelengkapan**: daftar *wajib* (merah, harus dipenuhi dulu) dan *saran* (amber), masing-masing dengan tautan ke halaman pengisiannya, serta rangkuman data per tanggal tarikan.

## 10. Status & makna warna

| Makna | Warna / nada | Contoh |
|---|---|---|
| Sesuai / beres / tersimpan | tertiary / emerald (hijau) `success` | Sesuai, Segel sesuai, Lolos uji, APAR Baik |
| Aksi / info utama / aktif | primary (biru) | Tab aktif, tautan, hari ini, progress |
| Menunggu (bukan salah) | secondary (cyan) | LO Planned / Alih supply, D15 belum ada |
| Perlu perhatian (pengingat) | amber | Plan besok belum dibuat, kaleng akan dibuang, isi ulang ≤ 30 hari, belum diperiksa bulan ini |
| Anomali / wajib / gagal | error (merah) | Anomali density, di bawah batas tera, Wajib diisi, Tidak sesuai, temuan APAR, isi ulang lewat |
| Netral / belum ada | neutral (abu) | Belum ada sampel, Draft, LO Proses, unit Belum diperiksa |

**Status LO** (label & nada): Proses (neutral), OS (info), Planned (cyan), On Delivery (primary), Alih Supply (cyan), Deleted (error), Delivered (primary), Closed (success, terkunci).

Aturan: status **tidak pernah hanya warna**. Selalu ada teks dan, bila penting, ikon.

---

## 11. Aturan konten, aksesibilitas, HP spesifikasi rendah

**Konten**
- Bahasa Indonesia baku-santai, kalimat pendek. Tanpa em-dash (`—`); pakai koma atau titik dua.
- Angka: ribuan titik, desimal koma (`16.000 L`, `0,7450`, `+0,07%`). Density 4 desimal. Satuan selalu tampil.
- Tanggal: `8 Okt 2026`; panjang: `Kamis, 8 Oktober 2026`. Jam 24 jam `HH:MM`.

**Aksesibilitas**
- Target sentuh ≥ 44 px; teks input 16 px; fokus terlihat (garis biru 2 px).
- Kontras teks ≥ 4,5 : 1; teks di atas kaca harus tetap terbaca di bawah sinar matahari. Teks minimal **12 px**; label kecil memakai `on-surface-variant` (`#424656`), bukan `outline`.
- Tautan kecil di kartu ("Dashboard ›", "Total 3 LO ›") memakai `touch-44` agar area sentuhnya tetap 44 px.
- **Placeholder angka** tidak boleh mirip nilai asli (mis. `0,7450`): kosongkan kolom, contoh ditulis sebagai teks bantu di bawahnya ("Contoh: 0,7450 (4 desimal)").
- Semua ikon tanpa teks punya `aria-label`; tabel punya header; meter punya nilai; pilihan Baik/Tidak berupa radiogroup.

**HP spesifikasi rendah**
- Kartu tanpa blur; blur hanya di header laptop, dan header pun padat di layar sentuh. Bottom sheet tanpa blur. Orb latar diam, tanpa animasi.
- Halaman selain Dashboard & menu Input dimuat saat dibuka (lazy). Pustaka vendor dipisah ke chunk sendiri (`react`, `radix`, `supabase` di `vite.config.ts`) agar tetap tercache antar rilis; jsPDF/JSZip/html2canvas hanya dimuat saat ekspor. Foto dikompres (maks 1280 px, JPEG 0,72) sebelum diunggah.
- Data dari perangkat lain dimuat ulang saat aplikasi tampil lagi, saat online, saat halaman terkait dibuka, dan tiap 60 detik.
- Hindari: video latar, animasi terus-menerus, bayangan berlapis banyak, gambar besar dekoratif.

---

## 12. Cara memasang desain baru ke kode

| Yang diganti | File |
|---|---|
| Warna, font, ukuran teks, spasi, radius, efek kaca, sheet, gerak | `src/index.css` (blok `:root`, `@theme inline`, `@utility glass-*`, `.sheet-content`, `@media`) |
| Font | `package.json` (`@fontsource-variable/*`) + `@import` di atas `src/index.css` |
| Tombol, input, select, pill, kartu, sheet, toast, tab | `src/components/ui/*.tsx` |
| Header, dock, latar orb | `src/components/shell/*.tsx` |
| Kartu menu, tabel riwayat, filter, slot foto, kaleng, tanda tangan | `src/components/bongkaran/*.tsx` |
| QR & pemindai APAR | `src/components/apar/qr.tsx` |
| Isi & urutan layar (termasuk kartu Dashboard) | `src/pages/*.tsx` |
| Nama menu, judul halaman, rute | `src/lib/nav.ts`, `src/App.tsx` |
| Warna produk | `src/lib/produk.ts` |
| Logo & ikon | `public/` |

Langkah aman:
1. Ganti nilai token di `src/index.css` dulu (sebagian besar perubahan tampilan cukup di sini, karena komponen memakai nama peran: `bg-primary`, `text-on-surface`, `glass-2`, dll.).
2. Baru ubah bentuk komponen di `src/components/ui/`.
3. Jalankan `npm run dev` lalu cek di lebar 360 px dan 1280 px; `npm run build` dan `npm run lint` harus lulus.
4. Jangan ubah nama token yang sudah dipakai; tambah token baru bila perlu.

---

## 13. Prompt siap pakai untuk tool desain AI

Salin, lalu ganti bagian `[GAYA BARU]`:

```
Redesign aplikasi mobile web "FLOQ" (Fuel Logistics Operations & Quality) untuk petugas SPBU Pertamina.
Bahasa Indonesia. Layar utama HP 390 px, juga layar laptop 1280 px. Font Inter, angka tabular.

Gaya baru: [GAYA BARU, mis. "material modern, kartu putih solid, aksen biru Pertamina #0050CB,
kontras tinggi untuk di bawah sinar matahari, sudut 12px, tanpa efek kaca"].

Pertahankan struktur:
- Dock bawah 4 menu: Dashboard, Input, Laporan, Profil. Header atas: logo / tombol kembali, judul, nama SPBU, inisial user.
- Dashboard (hanya data, tanpa tombol input), urutan:
  1) kartu operasional (tanggal + pill shift berjalan);
  2) Status Bongkaran Pekan Ini (7 kotak hari: ikon status centang/segitiga/strip/titik tiga, titik oranye = plan kirim, ketuk = detail);
  3) Bongkaran Hari Ini (diterima, transport loss, discharge loss L & %, daftar produk dropdown, SLA request MS2 & gate out);
  4) Rencana vs Realisasi per produk (bar dua lapis);
  5) Kualitas Harian (D15) per produk;
  6) Kaleng Sample (kartu per produk, 3 kaleng kiri terbaru kanan terlama, D15 sample mobil tangki vs D15 depot,
     waktu bongkar, No SO, No LO, mobil tangki; slot kosong; pop up detail uji);
  7) LO Tracking (6 status berwarna);
  8) Proteksi Kebakaran (jumlah APAR terpasang/cadangan/APAB, APAR baik, ada temuan, belum bulan ini, isi ulang lewat).
- Menu Input: bar wajib Stok Awal Shift + 5 kartu (Input Bongkaran, Plan Pengiriman, Kualitas Harian,
  Uji Kualitas Pasca Penerimaan, APAR & APAB) dengan status hidup dan lencana merah bila perlu dikerjakan.
- Menu Laporan: 7 kartu (Catatan Persediaan BBM, Berita Acara, Riwayat Pembongkaran MT, Riwayat Tracking LO,
  Riwayat Kualitas Harian, Riwayat Uji Takaran, Riwayat Inspeksi APAR); riwayat = tabel di laptop, kartu di HP.
- Form bongkaran 14 langkah dalam 3 fase (Bongkaran, Quality, Quantity) + Finish, setiap langkah ada foto wajib;
  buku tera: Tinggi T2, Kapasitas, Kepekaan (L/mm); tanda tangan lewat pop up dengan kotak panduan.
- Plan Pengiriman: tabel LO (tgl kirim, SO, LO, produk, volume, shift, supply point, MS2, status); halaman Edit SO & LO berbentuk tabel (Nomor SO lalu Nomor LO & status tiap LO, tanpa segel, maks. 8.000 L per LO), simpan kembali ke Tracking LO. Langkah 2 bongkaran: tombol "Ubah nomor LO / pindah station" pada LO terpilih (bottom sheet: nomor LO baru, centang pindah station + supply point baru); tersimpan ke Plan sehingga Tracking LO ikut berubah.
- APAR & APAB: dashboard (ringkas kondisi, per area, daftar unit), inspeksi per unit (butir Baik/Tidak + foto wajib),
  data utama (pulau, area, unit), label QR siap cetak, halaman unit dari QR (data, kondisi terakhir, riwayat).
Warna status: hijau = sesuai, biru = aksi/aktif, cyan = menunggu, amber = pengingat, merah = anomali.
Warna produk: Pertalite hijau, Pertamax biru, Pertamax Turbo merah, Biosolar kuning, Pertamina Dex teal.
Aturan: target sentuh 44px, teks input 16px, kontras 4.5:1, pop up berlatar padat, format angka Indonesia
(16.000 L; 0,7450), ringan untuk HP Android murah.
Buat layar: Dashboard, detail tanggal kalender, detail Kaleng Sample, Menu Input, Form bongkaran langkah 3,
Plan Pengiriman, Kualitas Harian, Dashboard APAR, Inspeksi APAR, Label QR, Menu Laporan,
Riwayat Pembongkaran MT (HP & laptop).
```
