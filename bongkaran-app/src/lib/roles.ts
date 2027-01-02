/**
 * Peran pengguna dan modul yang boleh dibuka. Satu tempat untuk menu dock, kartu menu
 * Input/Laporan, dan penjaga halaman. Aturan tulis di database (RLS) mengikuti tabel ini.
 */
export type Role = 'abh' | 'pengawas' | 'kashift' | 'security' | 'cs' | 'admin' | 'operator'

export const ROLES: { key: Role; label: string; desc: string }[] = [
  { key: 'abh', label: 'ABH', desc: 'Area Business Head: beberapa unit bisnis (SPBU), semua modul, anggota, pengaturan SPBU, data utama APAR' },
  { key: 'pengawas', label: 'Pengawas', desc: 'Pengajuan petty cash, laporan stock opname (BA bulanan), totalizer, harga jual, identitas SPBU (pulau pompa), data dispenser, nozzle & tera metrologi, database tangki, inspeksi APAR/APAB, kontrol kualitas harian (density & water content), bongkaran & TTD BA, stok awal, uji takaran, plan pengiriman & tracking SO/LO, data utama APAR/APAB & area, uji pasca penerimaan, dashboard monitoring, semua laporan' },
  { key: 'kashift', label: 'Kepala Shift', desc: 'Dashboard (sama dengan pengawas), briefing pergantian shift (PDF ke grup WA), closing shift (hitung buta + WhatsApp), totalizer awal/akhir shift, pengajuan petty cash, pengukuran grounding, stok awal, bongkaran, kontrol kualitas harian (density & water content), uji kualitas pasca penerimaan, uji takaran, tracking SO & LO, inspeksi APAR/APAB, kartu perawatan & pantauan lingkungan (Operasional SPBU)' },
  { key: 'security', label: 'Security', desc: 'Dashboard security (pembongkaran, tracking LO, kepatuhan sampling subsidi, laporan kejadian, petty cash security), totalizer awal/akhir shift, sampling penyaluran subsidi JBT/JBKP tiap 2 jam, inspeksi APAR/APAB, sumur pantau & oil catcher, pelaporan insiden / near miss, pengajuan petty cash' },
  { key: 'cs', label: 'Cleaning Service', desc: 'Satu-satunya pengisi checklist housekeeping harian; dashboard CS (progres & kepatuhan housekeeping, petty cash CS, laporan kejadian), pelaporan insiden / near miss, pengajuan petty cash' },
  { key: 'operator', label: 'Operator', desc: 'Absensi (GPS dalam radius SPBU), jadwal shift, kasir POS pelumas & LPG, pelaporan insiden / near miss, stop penyaluran, WBS' },
  { key: 'admin', label: 'Admin / Cashier', desc: 'Finance: persetujuan 1 petty cash, realisasi petty cash (pilih akun COA, nota, bayar reimburse, voucher realisasi), pengajuan petty cash, laporan stock opname (BA bulanan)' },
]

export const roleLabel = (r: Role | null | undefined) => ROLES.find((x) => x.key === r)?.label ?? '-'

/**
 * Halaman per peran. Akhiran "/" = semua halaman di bawahnya (mis. "/input/" untuk form bongkaran).
 * ABH tidak dibatasi.
 */
const AKSES: Record<Exclude<Role, 'abh'>, string[]> = {
  pengawas: [
    '/',
    '/input',
    '/input/bongkar',
    '/input/',
    '/stok',
    '/stok/',
    '/kualitas',
    '/kualitas/',
    '/air',
    '/air/',
    '/totalizer',
    '/totalizer/',
    '/sample',
    '/sample/',
    '/takaran',
    '/takaran/uji',
    '/plan',
    '/plan/baru',
    '/plan/so/',
    '/plan/lo/',
    '/losses',
    '/executive',
    '/apar',
    '/apar/inspeksi',
    '/apar/inspeksi/',
    '/apar/data',
    '/apar/data/area',
    '/apar/data/unit/',
    '/apar/label',
    '/apar/unit/',
    '/laporan',
    '/laporan/',
    '/pengaturan',
    '/pengaturan/sold-ship-to',
    '/pengaturan/identitas',
    '/pengaturan/fasilitas',
    '/pengaturan/dispenser',
    '/pengaturan/dispenser/',
    '/pengaturan/nozzle',
    '/pengaturan/nozzle/',
    '/pengaturan/tangki',
    '/pengaturan/drive',
    '/pengaturan/tangki/',
    '/siapkan',
    '/kaleng',
    '/finance',
    '/finance/',
    '/ops',
    '/ops/',
    '/grounding',
    '/grounding/',
    '/lapor', '/insiden/baru',
    '/insiden/baru/', '/insiden/daftar/',
    '/profil', '/profil/sandi', '/anggota',
    '/kalkulator',
  ],
  kashift: [
    '/',
    '/briefing',
    '/briefing/',
    '/input',
    '/input/bongkar',
    '/input/',
    '/stok',
    '/stok/',
    '/kualitas',
    '/kualitas/',
    '/air',
    '/air/',
    '/totalizer',
    '/totalizer/',
    '/laporan/totalizer',
    '/sample',
    '/sample/',
    '/takaran',
    '/takaran/uji',
    '/plan',
    '/plan/baru',
    '/plan/so/',
    '/losses',
    '/executive',
    '/apar',
    '/apar/inspeksi',
    '/apar/inspeksi/',
    '/apar/unit/',
    '/laporan',
    '/laporan/persediaan',
    '/laporan/bongkaran',
    '/laporan/ba',
    '/laporan/lo', '/laporan/lo/', '/plan/lo/',
    '/laporan/kualitas',
    '/laporan/kualitas/',
    '/laporan/air',
    '/laporan/tera',
    '/laporan/takaran',
    '/laporan/pump-test',
    '/laporan/so',
    '/laporan/so/',
    '/laporan/apar',
    '/finance',
    '/finance/',
    '/kaleng',
    '/ops',
    '/ops/',
    '/laporan/ops',
    '/grounding',
    '/grounding/',
    '/lapor', '/insiden/baru',
    '/insiden/baru/', '/insiden/daftar/',
    '/laporan/insiden',
    '/laporan/insiden/', '/laporan/henti',
    '/profil', '/profil/sandi',
    '/kalkulator',
  ],
  security: ['/', '/laporan/bongkaran', '/laporan/lo', '/laporan/lo/', '/plan', '/plan/lo/', '/finance', '/finance/petty', '/finance/petty/pengajuan', '/finance/petty/pengajuan/', '/finance/petty/settlement/', '/input', '/totalizer', '/totalizer/', '/laporan/totalizer', '/gts', '/gts/', '/laporan/gts', '/apar', '/apar/inspeksi', '/apar/inspeksi/', '/apar/unit/', '/ops', '/ops/', '/lapor', '/insiden/baru', '/insiden/baru/', '/insiden/daftar/', '/laporan/insiden', '/laporan/insiden/', '/laporan/henti', '/profil', '/profil/sandi'],
  admin: ['/', '/finance', '/finance/', '/laporan/totalizer', '/laporan/so', '/laporan/so/', '/lapor', '/insiden/baru', '/insiden/baru/', '/insiden/daftar/', '/laporan/insiden', '/laporan/insiden/', '/laporan/henti', '/profil', '/profil/sandi'],
  operator: ['/finance', '/lapor', '/insiden/baru', '/insiden/baru/', '/insiden/daftar/', '/laporan/insiden', '/laporan/insiden/', '/laporan/henti', '/profil', '/profil/sandi'],
  cs: ['/', '/finance', '/finance/petty', '/finance/petty/pengajuan', '/finance/petty/pengajuan/', '/finance/petty/settlement/', '/input', '/ops', '/ops/', '/lapor', '/insiden/baru', '/insiden/baru/', '/insiden/daftar/', '/laporan/insiden', '/laporan/insiden/', '/laporan/henti', '/profil', '/profil/sandi'],
}

/** Halaman ikhtisar grup menu: boleh dibuka semua peran, isinya disaring per peran. */
const IKHTISAR = ['/terkirim', '/patrol', '/operation', '/delivery', '/hsse', '/laporan', '/laporan/riwayat', '/laporan/export', '/input']

export function bolehBuka(role: Role, path: string) {
  if (role === 'abh') return true
  // Laporan WBS hanya untuk ABH (pengawas pun tidak, meski boleh membuka semua /laporan/).
  if (path === '/laporan/wbs' || path.startsWith('/laporan/wbs/')) return false
  // WBS: setiap anggota boleh melapor.
  if (path === '/wbs' || path.startsWith('/wbs/')) return true
  // Personil & jadwal shift: semua anggota melihat; daftar & jadwal diubah pengawas/ABH.
  if (path === '/personil' || path.startsWith('/personil/')) return true
  // Absensi: semua anggota absen; rekap untuk pengawas, kepala shift, admin; lokasi oleh pengawas.
  if (path === '/absen') return true
  // Temuan & PIC: PIC melihat yang ditugaskan kepadanya; membuat temuan hanya ABH/pengawas.
  if (path === '/temuan/baru') return role === 'pengawas'
  if (path === '/temuan' || path.startsWith('/temuan/')) return true
  // Performance: setiap anggota melihat miliknya sendiri; hanya ABH melihat semua personil.
  if (path === '/performa') return true
  // Asesmen SOP & 360 feedback: semua peran (ABH melihat rekap).
  if (path === '/asesmen' || path === '/feedback') return true
  // NFR: POS pelumas/LPG untuk kasir; sales BOS & izin tenant untuk ABH, pengawas, admin (sales juga kepala shift).
  if (path === '/nfr/pos') return ['pengawas', 'kashift', 'admin', 'operator'].includes(role)
  if (path === '/nfr/sales') return ['pengawas', 'kashift', 'admin'].includes(role)
  if (path === '/nfr/izin') return ['pengawas', 'admin'].includes(role)
  // Persetujuan BA bongkaran: pengawas (verifikasi) dan ABH (persetujuan akhir).
  if (path === '/persetujuan/ba' || path.startsWith('/persetujuan/ba/')) return role === 'pengawas'
  if (path === '/absen/rekap') return ['pengawas', 'kashift', 'admin'].includes(role)
  if (path === '/absen/pengaturan' || path === '/absen/manual') return role === 'pengawas'
  // Stop penyaluran & riwayatnya: semua anggota dapat melapor, menindaklanjuti, dan menutup.
  if (path === '/stop-penyaluran' || path.startsWith('/stop-penyaluran/') || path === '/laporan/henti') return true
  if (IKHTISAR.includes(path) || path === '/inbox') return true
  // Realisasi petty cash (plafon, anggaran, voucher) hanya Admin/Cashier dan ABH.
  if (path === '/finance/petty/realisasi' || path.startsWith('/finance/petty/realisasi/')) return role === 'admin'
  return AKSES[role].some((p) => (p.endsWith('/') && p !== '/' ? path.startsWith(p) : path === p))
}

/** Halaman awal peran yang tidak punya Dashboard. */
export const berandaPeran = (role: Role) => (bolehBuka(role, '/') ? '/' : role === 'security' ? '/hsse' : role === 'cs' ? '/ops' : role === 'admin' ? '/finance' : role === 'operator' ? '/absen' : '/operation')
