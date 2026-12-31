/**
 * Struktur menu HERMES per peruntukan: Dashboard, Operation, Delivery, HSSE, Finance, Report.
 * Satu sumber untuk sidebar, bar bawah, dan halaman ikhtisar tiap grup; item difilter
 * menurut hak akses peran (roles.ts) dan fasilitas SPBU.
 */
import { Presentation,
  Archive,
  TrendingDown,
  Ban,
  Banknote,
  Beaker,
  BookOpenCheck,
  ChartNoAxesCombined,
  BrushCleaning,
  ClipboardList,
  Cylinder,
  Droplet,
  Droplets,
  FileDown,
  FileSpreadsheet,
  FileText,
  FireExtinguisher,
  FlaskConical,
  Fuel,
  Gauge,
  HandCoins,
  History,
  Megaphone,
  ReceiptText,
  Route,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  TestTube,
  TestTubes,
  Truck,
  TrendingUp,
  Users,
  UserRoundCheck,
  Wrench,
  ScanLine,
  Wallet,
  Waves,
  Zap,
  type LucideIcon,
  ClipboardCheck,
  MessagesSquare,
  ShoppingCart,
  ChartColumn,
  FileClock,
} from 'lucide-react'
import { useStokShift } from '@/components/bongkaran/stok-gate'
import type { NamaIlustrasi } from '@/components/ui/ikon-ilustrasi'
import { kondisiSemua, hasilCek } from '@/lib/apar'
import { semuaHenti } from '@/lib/bongkar-jendela'
import { useApp } from '@/lib/app-state'
import { qqRecordId, type AparRecord } from '@/lib/daily'
import { todayIso } from '@/lib/date'
import { labelSlot, slotKini } from '@/lib/gts'
import { lewatBatas } from '@/lib/harian'
import { formKategori, formTampil } from '@/lib/ops'
import { namaModulPetty } from '@/lib/petty'
import { loStatus, planBesokKurang } from '@/lib/plan'
import { sampleMenunggu } from '@/lib/sample'
import { sudahClosing } from '@/lib/sop'
import { menungguPeran } from '@/lib/persetujuan'
import { shiftLabel } from '@/lib/shift'
import { takarStatus } from '@/lib/takar'

export type GrupKey = 'dashboard' | 'executive' | 'operation' | 'delivery' | 'hsse' | 'finance' | 'report'

export interface ItemMenu {
  /** Tujuan tautan (boleh berisi query, mis. /ops?grup=lingkungan). */
  to: string
  /** Path untuk cek hak akses & penanda aktif. */
  path: string
  icon: LucideIcon
  /** Ikon ilustrasi 3D di kartu menu (bila ada); ikon garis tetap dipakai di daftar & sidebar. */
  ilustrasi?: NamaIlustrasi
  title: string
  desc: string
  status: string
  /** Perlu dikerjakan: badge oranye. */
  badge?: number
  /** Nada status kartu menu (lihat MenuCard): bawaan pengingat bila ada badge. */
  nada?: 'ok' | 'pengingat' | 'anomali'
  /** Informasi (sedang berjalan): badge hijau. */
  info?: number
}

export interface GrupMenu {
  key: GrupKey
  label: string
  /** Label ringkas untuk bar bawah (bila label panjang). */
  labelPendek?: string
  /** Halaman ikhtisar grup. */
  href: string
  icon: LucideIcon
  desc: string
  items: ItemMenu[]
  /** Fitur belum tersedia (Finance). */
  segera?: boolean
}

/** Menu untuk peran & SPBU aktif. Grup tanpa item yang boleh dibuka tidak ditampilkan. */
export function useMenu(): GrupMenu[] {
  const app = useApp()
  const stok = useStokShift()
  const s = app.settings
  const hariIni = todayIso()
  const terbuka = useRiwayatTerbuka()
  const bulan = `${hariIni.slice(0, 8)}01`

  const shiftNama = shiftLabel(stok.key.shift).split(' (')[0]
  const drafts = app.reports.filter((r) => r.status === 'draft').length
  const los = app.plans.flatMap((p) => p.los.map((lo) => loStatus(lo, app.usedLoIds)))
  const proses = los.filter((x) => x === 'proses').length
  const kirim = los.filter((x) => x === 'delivery').length
  const loAktif = app.plans.flatMap((p) => p.los).filter((lo) => !['closed', 'deleted'].includes(loStatus(lo, app.usedLoIds))).length
  const besok = planBesokKurang(app.plans)
  // Kualitas harian sekali sehari (shift 1, paling lambat 10:00).
  const diuji = app.daily.some((d) => d.kind === 'qq' && d.id === qqRecordId(hariIni, 1) && !!d.data.selesaiAt)
  const lewat10 = lewatBatas(`${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`)
  const sample = sampleMenunggu(app.reports)
  const unitApar = (s.apar?.length ?? 0) + (s.apab?.length ?? 0)
  const aparBelum = kondisiSemua(s, app.daily.filter((d): d is AparRecord => d.kind === 'apar'), stok.key.tanggal).filter((k) => !k.bulanIni).length
  const takarHariIni = app.daily.filter((d) => d.kind === 'takar' && d.tanggal === hariIni)
  const takarLewatHariIni = takarHariIni.filter((d) => d.kind === 'takar' && takarStatus(d.data.hasilMl) === 'lewat').length
  const insidenTerbuka = app.daily.filter((d) => d.kind === 'insiden' && d.data.jenis !== 'henti' && d.data.status !== 'selesai').length
  const hentiAktif = semuaHenti(app.daily, app.reports, app.settings).filter((x) => !x.h.selesai)
  const baBulan = app.reports.filter((r) => r.status !== 'draft' && r.tanggal >= bulan)
  const ttdKurang = baBulan.filter((r) => !sudahClosing(r)).length
  const baSaya = app.reports.filter((r) => menungguPeran(r, app.role)).length
  const aparTerakhir = app.daily.filter((d): d is AparRecord => d.kind === 'apar' && !!d.data.selesaiAt).sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]
  const temuanApar = aparTerakhir ? aparTerakhir.data.units.filter((u) => hasilCek(u).temuan.length).length : 0

  // Operasional SPBU: kartu perawatan & housekeeping di Operation, pantauan lingkungan di HSSE.
  const opsGrup = formTampil(app.role, s)
  const adaOpsOperasional = opsGrup.some((g) => g.judul !== 'Pantauan lingkungan')
  const adaOpsLingkungan = opsGrup.some((g) => g.judul === 'Pantauan lingkungan')

  const nTerbuka = Object.keys(terbuka).filter((p) => app.can(p)).length
  // Bongkaran bulan ini dengan transport loss (nilai negatif).
  const lossBulan = app.reports.filter((r) => r.status !== 'draft' && r.tanggal >= bulan && typeof r.transportLoss === 'number' && r.transportLoss < 0).length

  const grup: GrupMenu[] = [
    { key: 'dashboard', label: 'Dashboard', href: '/', icon: ChartNoAxesCombined, desc: 'Ringkasan operasional SPBU', items: [] },
    { key: 'executive', label: 'Executive Summary', labelPendek: 'Executive', href: '/executive', icon: Presentation, desc: 'Ringkasan seluruh dashboard & anomali per kategori, unduh PDF', items: [] },
    {
      key: 'operation',
      label: 'Operation',
      href: '/operation',
      icon: Fuel,
      desc: 'Stok, totalizer, kualitas harian (density & water content), bongkaran, uji takaran, perawatan & housekeeping',
      items: [
        {
          to: '/stok', ilustrasi: 'stok' as const,
          path: '/stok',
          icon: Fuel,
          title: 'Stok Awal Shift',
          desc: 'Wajib setiap awal shift, per produk',
          status: stok.tanpaTangki ? 'Database tangki belum diisi' : stok.missing ? `${shiftNama} belum diisi` : `${shiftNama} terisi`,
          badge: !stok.tanpaTangki && stok.missing ? 1 : 0,
        },
        {
          to: '/input/bongkar', ilustrasi: 'bongkar' as const,
          path: '/input/bongkar',
          icon: Truck,
          title: 'Input Bongkaran',
          desc: '14 tahap SOP saat mobil tangki tiba',
          status: drafts ? `${drafts} bongkaran belum selesai` : 'Tidak ada yang berjalan',
          info: drafts,
        },
        {
          to: '/kualitas', ilustrasi: 'kualitas' as const,
          path: '/kualitas',
          icon: FlaskConical,
          title: 'Kualitas Harian',
          desc: 'Density harian & water content harian (shift 1, maks. 10:00), kirim gabungan ke grup WA',
          status: diuji ? 'Density hari ini sudah diuji' : lewat10 ? 'Density terlewat (batas 10:00)' : 'Density belum diuji (batas 10:00)',
          badge: diuji ? 0 : 1,
          nada: diuji ? 'ok' : lewat10 ? 'anomali' : 'pengingat',
        },
        {
          to: '/sample', ilustrasi: 'pasca' as const,
          path: '/sample',
          icon: TestTube,
          title: 'Kualitas Pasca Penerimaan',
          desc: 'Wajib setelah setiap penerimaan BBM',
          status: sample.length ? `${sample.length} penerimaan belum diuji` : 'Semua penerimaan sudah diuji',
          badge: sample.length,
        },
        {
          to: '/kaleng', ilustrasi: 'kaleng' as const,
          path: '/kaleng',
          icon: Cylinder,
          title: 'Kaleng Sample',
          desc: 'Sample mobil tangki dari hasil pembongkaran, 3 terakhir per produk',
          status: `${app.reports.filter((r) => r.status === 'selesai').length} bongkaran selesai`,
        },
        {
          to: '/stop-penyaluran', ilustrasi: 'stop' as const,
          path: '/stop-penyaluran',
          icon: Ban,
          title: 'Stop Penyaluran',
          desc: 'Lapor penghentian penyaluran produk, jam penyaluran kembali, dashboard lama berhenti',
          status: hentiAktif.length ? `Berhenti: ${[...new Set(hentiAktif.flatMap((x) => x.h.produk))].join(', ')}` : 'Semua produk tersalurkan normal',
          badge: hentiAktif.length,
          nada: hentiAktif.length ? 'anomali' : 'ok',
        },
        {
          to: '/totalizer', ilustrasi: 'totalizer' as const,
          path: '/totalizer',
          icon: Gauge,
          title: 'Totalizer',
          desc: 'Totalisator manual + foto (security) dan digital akhir shift (kepala shift) per nozzle',
          status: (s.nozzles ?? []).length ? `${(s.nozzles ?? []).length} nozzle · manual & digital akhir shift` : 'Database nozzle belum diisi',
          nada: (s.nozzles ?? []).length ? 'ok' : 'pengingat',
        },
        {
          to: '/takaran', ilustrasi: 'takaran' as const,
          path: '/takaran',
          icon: Beaker,
          title: 'Uji Takaran',
          desc: 'Bejana 20 L per nozzle, opsi Preset & Manual',
          status: takarLewatHariIni ? `${takarLewatHariIni} hasil melebihi toleransi` : takarHariIni.length ? `${takarHariIni.length} hasil hari ini` : 'Belum ada uji hari ini',
          badge: takarLewatHariIni,
          nada: takarLewatHariIni ? 'anomali' : 'ok',
        },
        ...(adaOpsOperasional && formKategori(app.role, s, 'rawat').length
          ? [
              {
                to: '/ops?grup=operasional&kategori=rawat', ilustrasi: 'perawatan' as const,
                path: '/ops',
                icon: Wrench,
                title: 'Perawatan',
                desc: 'Kartu perawatan per tangki & peralatan, jadwal & kalender progres',
                status: 'Format laporan operasional SPBU',
              },
            ]
          : []),
        ...(adaOpsOperasional && formKategori(app.role, s, 'hk').length
          ? [
              {
                to: '/ops/kalender?kategori=hk', ilustrasi: 'hk' as const,
                path: '/ops/kalender',
                icon: BrushCleaning,
                title: 'Housekeeping',
                desc: 'Kalender progres bulanan; ketuk tanggal untuk mengisi checklist kebersihan per area',
                status: app.role === 'cs' ? 'Diisi Cleaning Service' : 'Diisi Cleaning Service, diparaf pengawas',
              },
            ]
          : []),
        {
          to: '/personil', ilustrasi: 'jadwal' as const,
          path: '/personil',
          icon: Users,
          title: 'Personil & Jadwal Shift',
          desc: 'Daftar personil SPBU, jadwal shift bulanan, dan siapa yang sedang bertugas',
          status: (s.personil ?? []).filter((p) => p.aktif).length ? `${(s.personil ?? []).filter((p) => p.aktif).length} personil aktif` : 'Daftar personil belum diisi',
          nada: (s.personil ?? []).some((p) => p.aktif) ? 'ok' : 'pengingat',
        },
        {
          to: '/briefing', ilustrasi: 'briefing' as const,
          path: '/briefing',
          icon: Megaphone,
          title: 'Briefing Pergantian Shift',
          desc: 'Peserta & paraf, materi, foto, checklist operator dan kebersihan; PDF dikirim ke grup WA',
          status: 'Diisi kepala shift tiap pergantian shift',
          nada: 'ok',
        },
        {
          to: '/performa', ilustrasi: 'performa' as const,
          path: '/performa',
          icon: TrendingUp,
          title: app.role === 'abh' ? 'Performance Personil' : 'Performance Saya',
          desc: app.role === 'abh' ? 'Kehadiran, ketepatan waktu, dan input data tiap personil per bulan' : 'Kehadiran, ketepatan waktu, dan input data Anda per bulan',
          status: app.role === 'abh' ? 'Semua personil' : 'Hanya Anda & ABH',
          nada: 'ok',
        },
        {
          to: '/asesmen', ilustrasi: 'asesmen' as const,
          path: '/asesmen',
          icon: ClipboardCheck,
          title: 'Asesmen SOP',
          desc: app.role === 'abh' ? 'Rekap nilai asesmen 25 soal SOP tiap personil per bulan' : '25 soal SOP SPBU sesuai jabatan, sebulan sekali, lulus ≥ 80',
          status: app.role === 'abh' ? 'Rekap semua personil' : 'Sekali per bulan',
          nada: 'ok',
        },
        {
          to: '/feedback', ilustrasi: 'feedback' as const,
          path: '/feedback',
          icon: MessagesSquare,
          title: '360 Feedback',
          desc: app.role === 'abh' ? 'Rekap penilaian anonim antar personil per bulan' : 'Nilai rekan, atasan, dan bawahan secara anonim tiap bulan',
          status: 'Nama penilai dirahasiakan',
          nada: 'ok',
        },
        {
          to: '/absen', ilustrasi: 'absensi' as const,
          path: '/absen',
          icon: ScanLine,
          title: 'Absensi Personil',
          desc: 'Absen masuk, istirahat & keluar cukup GPS di area SPBU, dengan peta posisi; rekap bulanan',
          status: typeof s.absensi?.lat === 'number' ? `Radius ${s.absensi.radius} m dari titik SPBU` : 'Lokasi absensi belum diatur',
          nada: typeof s.absensi?.lat === 'number' ? 'ok' : 'pengingat',
        },
      ],
    },
    {
      key: 'delivery',
      label: 'Delivery',
      href: '/delivery',
      icon: Route,
      desc: 'Plan pengiriman, tracking SO & LO, dan dashboard losses',
      items: [
        {
          to: '/plan', ilustrasi: 'plan' as const,
          path: '/plan',
          icon: ClipboardList,
          title: 'Plan & Tracking LO',
          desc: 'Permintaan MS2, nomor SO & LO per produk, dan tahap pengiriman sampai closed',
          status: besok ? 'Plan besok belum dibuat' : proses ? `${proses} LO belum terbit` : kirim ? `${kirim} LO sedang dikirim` : `${loAktif} LO aktif`,
          badge: (besok ? 1 : 0) + proses,
        },
        {
          to: '/losses', ilustrasi: 'bongkar' as const,
          path: '/losses',
          icon: TrendingDown,
          title: 'Dashboard Losses',
          desc: 'Transport loss & discharge loss bongkaran, ranking loss tertinggi per supir dan nopol MT',
          status: lossBulan ? `${lossBulan} bongkaran loss bulan ini` : 'Ranking supir & nopol MT',
          nada: lossBulan ? 'pengingat' : 'ok',
        },
      ],
    },
    {
      key: 'hsse',
      label: 'HSSE',
      href: '/hsse',
      icon: ShieldCheck,
      desc: 'Proteksi kebakaran, lapor kejadian, pantauan lingkungan, guard patrol (sampling penyaluran subsidi, whistleblowing)',
      items: [
        {
          to: '/apar', ilustrasi: 'apar' as const,
          path: '/apar',
          icon: FireExtinguisher,
          title: 'Inspeksi APAR & APAB',
          desc: 'Pindai QR di unit, checklist & foto',
          status: !unitApar ? 'Data utama unit belum diisi' : aparBelum ? `${aparBelum} dari ${unitApar} unit belum bulan ini` : 'Semua unit sudah bulan ini',
          badge: aparBelum,
          nada: !unitApar || aparBelum ? 'pengingat' : 'ok',
        },
        {
          to: '/insiden/baru', ilustrasi: 'kejadian' as const,
          path: '/insiden/baru',
          icon: ShieldAlert,
          title: 'Lapor Kejadian',
          desc: 'Insiden, near miss, temuan, dan kerusakan peralatan',
          status: insidenTerbuka ? `${insidenTerbuka} laporan belum closed` : 'Tidak ada laporan terbuka',
          badge: insidenTerbuka,
          nada: insidenTerbuka ? 'anomali' : 'ok',
        },
        {
          to: '/temuan', ilustrasi: 'kejadian' as const,
          path: '/temuan',
          icon: UserRoundCheck,
          title: 'Temuan & PIC',
          desc: 'Temuan pengawas dan ABH, PIC tindak lanjut, dan verifikasinya',
          status: app.role === 'abh' || app.role === 'pengawas' ? 'Kirim temuan ke satu, beberapa, atau seluruh personil' : 'Temuan yang ditugaskan kepada Anda',
          nada: 'ok',
        },
        {
          to: '/grounding', ilustrasi: 'grounding' as const,
          path: '/grounding',
          icon: Zap,
          title: 'Pengukuran Grounding',
          desc: 'Tahanan pentanahan tangki, dispenser, panel, penangkal petir & fasilitas (≤ 5 Ω)',
          status: 'Titik ukur otomatis dari data SPBU',
        },
        {
          to: '/patrol', ilustrasi: 'patrol' as const,
          path: '/patrol',
          icon: ScanEye,
          title: 'Guard Patrol System',
          desc: 'Sampling penyaluran subsidi dan whistleblowing system',
          status: app.can('/gts') ? `Slot sampling berjalan ${labelSlot(slotKini().slot)}` : 'Whistleblowing system',
        },
        ...(adaOpsLingkungan
          ? [
              {
                to: '/ops?grup=lingkungan', ilustrasi: 'sumur' as const,
                path: '/ops',
                icon: Waves,
                title: 'Sumur Pantau & Oil Catcher',
                desc: 'Pantauan lingkungan harian',
                status: 'Harian, foto bila ada temuan',
              },
            ]
          : []),
      ],
    },
    {
      key: 'finance',
      label: 'Finance',
      href: '/finance',
      icon: Wallet,
      desc: 'Closing shift (setoran tepat), petty cash / pengajuan anggaran, POS & sales NFR (pelumas, LPG), izin tenant & BAK',
      items: [
        {
          to: '/finance/closing', ilustrasi: 'closing' as const,
          path: '/finance/closing',
          icon: Banknote,
          title: 'Closing Shift',
          desc: 'Hitung buta setoran tiap akhir shift (format One Touch), penjualan dari totalizer, laporan WhatsApp',
          status: 'Kepala shift, setiap akhir shift',
        },
        {
          to: '/finance/petty', ilustrasi: 'petty' as const,
          path: '/finance/petty',
          icon: HandCoins,
          title: namaModulPetty(app.role),
          desc: app.role === 'abh' ? 'Persetujuan akhir pengajuan pengadaan & reimburse' : 'Pengajuan pengadaan barang/jasa atau reimburse, lalu Create Settlement (struk & foto barang)',
          status: 'Persetujuan Admin/Cashier lalu ABH',
        },
        {
          to: '/nfr/pos',
          path: '/nfr/pos',
          icon: ShoppingCart,
          title: 'POS Pelumas & LPG',
          desc: 'Kasir penjualan tunai pelumas & LPG, stok, penerimaan barang, stock opname',
          status: 'Stok berkurang otomatis tiap penjualan',
        },
        {
          to: '/nfr/sales',
          path: '/nfr/sales',
          icon: ChartColumn,
          title: 'Sales NFR',
          desc: 'Unggah sales dari BOS (Excel/CSV), rekap harian, mingguan, bulanan & produk terlaris',
          status: 'Data BOS & POS aplikasi',
        },
        {
          to: '/nfr/izin',
          path: '/nfr/izin',
          icon: FileClock,
          title: 'Izin Tenant & BAK',
          desc: 'Masa berlaku izin prinsip tenant NFR & BAK, status dan progres pengajuan perpanjangan',
          status: 'Pengingat email H-90, H-60, H-30',
        },
        ...(['admin', 'abh'].includes(app.role)
          ? [
              {
                to: '/finance/petty/realisasi', ilustrasi: 'realisasi' as const,
                path: '/finance/petty/realisasi',
                icon: ReceiptText,
                title: 'Realisasi Petty Cash',
                desc: 'Admin/Cashier: pilih akun COA, catat nota, bayar reimburse, unduh voucher realisasi',
                status: 'Voucher per tanggal realisasi',
              },
            ]
          : []),
      ],
    },
    {
      key: 'report',
      label: 'Report',
      href: '/laporan',
      icon: FileText,
      desc: 'Arsip laporan, arsip foto, stock opname, export file, dan berita acara',
      items: [
        { to: '/laporan/riwayat', ilustrasi: 'riwayat' as const, path: '/laporan/riwayat', icon: History, title: 'Arsip', desc: 'Bongkaran, kualitas, APAR, uji takaran, insiden', status: nTerbuka ? `${nTerbuka} laporan belum closing` : temuanApar ? `${temuanApar} temuan APAR perlu ditindaklanjuti` : 'Semua sudah closing', badge: nTerbuka + temuanApar },
        { to: '/laporan/so', ilustrasi: 'so' as const, path: '/laporan/so', icon: ClipboardList, title: 'Laporan Stock Opname', desc: 'BA Laporan Bulanan: SO tangki, totalisator, arus minyak, penerimaan, tera, cash opname', status: 'Excel BA per bulan' },
        { to: '/laporan/export', ilustrasi: 'export' as const, path: '/laporan/export', icon: FileDown, title: 'Export File', desc: 'Catatan persediaan BBM & laporan operasional (Excel)', status: 'Excel & PDF' },
        { to: '/laporan/arsip', ilustrasi: 'arsip' as const, path: '/laporan/arsip', icon: Archive, title: 'Arsip Foto', desc: 'Foto bukti per bulan & per modul. Unduh ZIP sebelum foto lama terhapus otomatis pada cut-off tanggal 5.', status: 'Unduh ZIP per bulan' },
        {
          to: '/laporan/ba', ilustrasi: 'ba' as const,
          path: '/laporan/ba',
          icon: BookOpenCheck,
          title: 'Berita Acara',
          desc: 'BA pembongkaran: unduh dan status persetujuan',
          status: ttdKurang ? `${ttdKurang} belum closed bulan ini` : `${baBulan.length} BA bulan ini`,
        },
        {
          to: '/persetujuan/ba',
          path: '/persetujuan/ba',
          icon: ClipboardCheck,
          title: 'Persetujuan BA',
          desc: 'Verifikasi Pengawas & persetujuan ABH, tanda tangan lalu submit',
          status: baSaya ? `${baSaya} menunggu tanda tangan Anda` : 'Tidak ada yang menunggu',
          badge: baSaya,
        },
      ],
    },
  ]

  return grup
    .map((g) => ({ ...g, items: g.items.filter((i) => app.can(i.path) && (i.path !== '/laporan/riwayat' || riwayatItems(app.can).length > 0)) }))
    .filter((g) => (g.key === 'dashboard' ? app.can('/') : g.key === 'executive' ? app.can('/executive') : g.items.length > 0))
}

/** HSSE > Guard Patrol System: sampling penyaluran subsidi (security) dan whistleblowing (semua peran). */
export function patrolItems(can: (p: string) => boolean): ItemMenu[] {
  const items: ItemMenu[] = [
    {
      to: '/gts', ilustrasi: 'patrol' as const,
      path: '/gts',
      icon: ScanEye,
      title: 'Sampling Penyaluran Subsidi',
      desc: 'Sampling JBT/JBKP tiap 2 jam: kolase foto EDC, struk, kendaraan + laporan WhatsApp',
      status: `Slot berjalan ${labelSlot(slotKini().slot)}`,
    },
    {
      to: '/wbs', ilustrasi: 'wbs' as const,
      path: '/wbs',
      icon: Megaphone,
      title: 'Whistleblowing System',
      desc: 'Laporkan pelanggaran secara rahasia',
      status: 'Hanya dibaca ABH, boleh anonim',
    },
  ]
  return items.filter((i) => can(i.path))
}

/**
 * Data yang belum closing per halaman riwayat (notifikasi di daftar Arsip): bongkaran draft, uji pasca
 * penerimaan yang belum dilakukan, uji density harian yang belum selesai, insiden terbuka, penyaluran yang
 * masih berhenti, dan LO yang belum closed.
 */
export function useRiwayatTerbuka(): Record<string, string> {
  const app = useApp()
  const hariIni = todayIso()
  const out: Record<string, string> = {}
  const drafts = app.reports.filter((r) => r.status === 'draft').length
  const belumClosing = app.reports.filter((r) => r.status !== 'draft' && !sudahClosing(r)).length
  const bongkar = [drafts && `${drafts} bongkaran belum selesai`, belumClosing && `${belumClosing} menunggu tanda tangan`].filter(Boolean)
  if (bongkar.length) out['/laporan/bongkaran'] = bongkar.join(' · ')
  const sample = sampleMenunggu(app.reports).length
  const qqSebagian = app.daily.filter((d) => d.kind === 'qq' && !d.data.selesaiAt && d.tanggal < hariIni).length
  const kual = [sample && `${sample} penerimaan belum diuji`, qqSebagian && `${qqSebagian} uji harian tidak diselesaikan`].filter(Boolean)
  if (kual.length) out['/laporan/kualitas'] = kual.join(' · ')
  const insiden = app.daily.filter((d) => d.kind === 'insiden' && d.data.jenis !== 'henti' && d.data.status !== 'selesai').length
  if (insiden) out['/laporan/insiden'] = `${insiden} laporan belum ditutup`
  const henti = semuaHenti(app.daily, app.reports, app.settings).filter((x) => !x.h.selesai).length
  if (henti) out['/laporan/henti'] = `${henti} penyaluran masih berhenti`
  const lo = app.plans.flatMap((p) => p.los).filter((x) => !['closed', 'deleted'].includes(loStatus(x, app.usedLoIds))).length
  if (lo) out['/plan'] = `${lo} LO belum closed`
  return out
}

/** Halaman riwayat (Report > Arsip). */
export function riwayatItems(can: (p: string) => boolean) {
  return RIWAYAT.filter((r) => can(r.path))
}

const RIWAYAT: { path: string; icon: LucideIcon; title: string; desc: string }[] = [
  { path: '/laporan/bongkaran', icon: Truck, title: 'Arsip Pembongkaran MT', desc: 'Nopol, volume, gain/loss, status' },
  { path: '/laporan/kualitas', icon: FlaskConical, title: 'Arsip Kualitas Harian', desc: 'Uji harian dan uji pasca penerimaan' },
  { path: '/laporan/totalizer', icon: Gauge, title: 'Arsip Totalizer', desc: 'Totalisator digital & manual per shift, penjualan per produk & nozzle, selisih digital vs manual' },
  { path: '/laporan/air', icon: Droplet, title: 'Arsip Water Content', desc: 'Air di dasar tangki pendam, sekali sehari (shift 1, maks. 10:00), tindakan' },
  { path: '/laporan/apar', icon: FireExtinguisher, title: 'Arsip Inspeksi APAR', desc: 'APAR, APAR cadangan, dan APAB' },
  { path: '/laporan/pump-test', icon: TestTubes, title: 'Arsip Pump Test', desc: 'Pump test uji kualitas, uji kuantitas & uji takaran per nozzle dan produk' },
  { path: '/laporan/takaran', icon: Beaker, title: 'Arsip Uji Takaran', desc: 'Bejana 20 L per nozzle, foto bercap waktu' },
  { path: '/laporan/insiden', icon: ShieldAlert, title: 'Arsip Lapor Kejadian', desc: 'Insiden, near miss, temuan, kerusakan, dan tindak lanjut' },
  { path: '/laporan/henti', icon: Ban, title: 'Arsip Stop Penyaluran', desc: 'Produk yang dihentikan sementara, jam berhenti sampai penyaluran kembali, lama berhenti' },
  { path: '/laporan/gts', icon: ScanEye, title: 'Arsip Sampling Penyaluran Subsidi', desc: 'Guard patrol: sampling JBT/JBKP per slot 2 jam, isian & kirim ulang teks WhatsApp' },
  { path: '/laporan/wbs', icon: Megaphone, title: 'Laporan WBS', desc: 'Whistleblowing system: rahasia, khusus ABH' },
  { path: '/plan', icon: Route, title: 'Plan & Tracking LO', desc: 'Status SO & LO dari permintaan MS2 sampai closed' },
  { path: '/grounding', icon: Zap, title: 'Arsip Pengukuran Grounding', desc: 'Tahanan pentanahan per titik, titik di atas batas & tindak lanjut' },
]

/** File yang dapat diunduh (Report > Export File). */
export const EXPORT: { path: string; icon: LucideIcon; title: string; desc: string }[] = [
  { path: '/laporan/persediaan', icon: FileSpreadsheet, title: 'Catatan Persediaan BBM', desc: 'Per produk, satu baris per shift · Excel atau PDF' },
  { path: '/laporan/ops', icon: Droplets, title: 'Laporan Operasional SPBU', desc: 'Kartu perawatan, housekeeping, sumur pantau, oil catcher, breakdown · Excel format asli & PDF' },
]
