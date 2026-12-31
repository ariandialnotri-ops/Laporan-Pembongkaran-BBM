/**
 * Alur SOP pembongkaran BBM: tipe data, definisi tahapan, validasi tiap
 * tahap, dan perhitungan kuantitas/kualitas untuk Berita Acara.
 */
import { tidakWajar, type Pic, type Verifikasi } from '@/lib/verifikasi'
import type { RevisiDev } from '@/lib/revisi'
import type { AbsensiSetting } from '@/lib/absen'
import { density15, normalizeDensity, type Density15 } from '@/lib/density'
import { nowHm, todayIso } from '@/lib/date'
import { parseAngka } from '@/lib/format'
import { genId } from '@/lib/image'
import { shiftKey, type Shift } from '@/lib/shift'
import { getTank, TANKS, volumeFromLevel, type Tank, type VolumeResult } from '@/lib/tank'
import type { AparUnit } from '@/lib/apar'

export interface Photo {
  id: string
  name: string
  at: string
  /** Lokasi di Supabase Storage (mode server). */
  path?: string
  /** Isi foto; selalu ada di mode lokal, di mode server hanya untuk foto yang baru diambil. */
  dataUrl?: string
}
export type Photos = Record<string, Photo[]>

export type ReportStatus = 'draft' | 'selesai' | 'anomali'

export interface Compartment {
  id: string
  no: string
  /** Tinggi T2 mobil tangki (mm) dari buku tera MT: acuan deepstick. */
  tinggiTera: string
  /** Kapasitas kompartemen (L) dari buku tera, dipakai menghitung selisih liter. */
  kapasitas: string
  /** Kepekaan dari buku tera MT (liter per mm): selisih liter = kepekaan x selisih mm. */
  kepekaan: string
  /** Data lama (versi sebelumnya): kepekaan mm per liter dan tinggi T2 terpisah. */
  kepekaanMmL?: string
  tinggiT2?: string
  dipAktual: string
  noSegel: string
}

export interface DensityTest {
  id: string
  kompartemenId: string
  densityObs: string
  suhu: string
}

export interface AtgReading {
  tinggi: string
  volume: string
  suhu: string
}

export interface TeraApproval {
  nama: string
  jabatan: string
  alasan: string
  waktu: string
  snapshot: { no: string; selisihMm: number | null }[]
}

/** Totalisator satu nozzle selama pembongkaran (penjualan selama bongkar). */
export interface Totalisator {
  nozzleId: string
  nozzle: string
  awal: string
  akhir: string
}

export type SignerKey = 'penerima' | 'security' | 'supir' | 'pengawas' | 'abh'
export interface Signature {
  nama: string
  /** PNG dataURL tanda tangan; kosong bila belum ditandatangani. */
  img: string
  at: string
}

export interface SubmitPersetujuan {
  nama: string
  at: string
  catatan?: string
}
export interface KembaliBa {
  peran: 'pengawas' | 'abh'
  nama: string
  alasan: string
  at: string
}
export interface PersetujuanBa {
  pengawas?: SubmitPersetujuan
  abh?: SubmitPersetujuan
  kembali?: KembaliBa[]
}

export const SIGNERS: { key: SignerKey; label: string; wajib: boolean }[] = [
  { key: 'penerima', label: 'Kepala Shift', wajib: true },
  { key: 'security', label: 'Security', wajib: true },
  { key: 'supir', label: 'Supir Tangki', wajib: true },
  { key: 'pengawas', label: 'Pengawas', wajib: true },
  { key: 'abh', label: 'Area Business Head', wajib: true },
]

export interface ReportData {
  planId: string
  noSO: string
  loIds: string[]
  noLOs: string[]
  /** SO & LO diketik manual (tidak dari Plan), mis. SO/LO belum diinput di Plan Pengiriman. */
  soManual?: boolean
  /** Bongkaran paralel: laporan lain dari MT yang sama memakai id grup ini (lihat grup-mt.ts). */
  grupMt?: string
  tanggalDatang: string
  jamDatang: string
  nopol: string
  namaDriver: string
  /** Laporan lama memakai Sold To; laporan baru Ship To. */
  soldTo: string
  shipTo: string
  produk: string
  /** Laporan lama: jumlah DO x liter per DO. */
  jumlahDO: string
  /** Volume DO/LO yang diterima (liter). */
  volumeDO: string
  /** Nomor segel dari data LO lama (sebelum segel dihapus dari Tracking LO); kosong untuk LO baru. */
  segelLO: string[]
  perusahaanPengangkut: string
  densityObsDepot: string
  suhuObsDepot: string
  density15Depot: string
  tanggalKeluar: string
  jamKeluar: string
  compartments: Compartment[]
  tankId: string
  atgBefore: AtgReading
  safetyApar: boolean
  safetyArde: boolean
  safetyAtribut: boolean
  segelSesuai: boolean
  dipBeforeMm: string
  airNihil: boolean | null
  teraApproval: TeraApproval | null
  sampelSesuai: boolean
  densityTests: DensityTest[]
  fillportSesuai: boolean
  jamSelesaiBongkar: string
  /** Laporan lama: jam baca ATG. Tidak diinput lagi (waktu tiap tahap tercatat otomatis di waktuTahap). */
  jamBacaAtg: string
  /** Stok akhir: volume dari Tank Delivery Report (acuan discharge loss & Berita Acara). Laporan lama: ATG/P-Insyst lengkap dengan tinggi & suhu. */
  atgAfter: AtgReading
  /** Stok awal: volume dari Tank Delivery Report, diisi di tahap akhir (acuan discharge loss). Laporan lama: kosong, memakai ATG sebelum bongkar. */
  pinsystAwal?: AtgReading
  /** Waktu tiap tahap diselesaikan (ISO), dicatat otomatis oleh aplikasi saat tahap di-submit. */
  waktuTahap?: Partial<Record<StepId, string>>
  /** Akun yang pertama kali menyelesaikan tiap tahap. */
  picTahap?: Partial<Record<StepId, Pic>>
  penjualanSelamaBongkar: string
  /** Penerimaan real menurut P-Insyst (L), pembanding penerimaan ATG. */
  penerimaanPinsyst?: string
  totalisator: Totalisator[]
  dipAfterMm: string
  ttd: Partial<Record<SignerKey, Signature>>
  /** Persetujuan BA oleh pengawas & ABH (halaman Persetujuan BA) dan riwayat pengembalian ke kepala shift. */
  persetujuan?: PersetujuanBa
  /** Uji kualitas pasca penerimaan: sampel tangki pendam setelah bongkar selesai (jam diatur petugas). */
  sample2Jam?: Sample2Jam | null
  noBA: string
  namaPetugas: string
  namaPengawas: string
  catatan: string
}

export interface Report {
  id: string
  createdAt: number
  updatedAt: number
  status: ReportStatus
  finishedAt: number | null
  createdBy: string | null
  photos: Photos
  data: ReportData
}

export type LoStatus = 'os' | 'planned' | 'delivery' | 'alih' | 'deleted' | 'delivered' | 'closed'

export interface PlanLo {
  id: string
  /** Kosong selama permintaan masih diproses depot. */
  noLO: string
  produk: string
  /** Volume liter. */
  volume: number
  status: LoStatus
  /** Nomor segel per produk sesuai dokumen LO. */
  segel: string[]
  /** Shift permintaan untuk produk ini (boleh beda antar produk dalam satu permintaan). */
  shift?: '' | '1' | '2' | '3'
  /** Supply point LO ini bila berbeda dari plan (setelah alih supply). */
  supplyPoint?: string
  noLOLama?: string
  supplyPointLama?: string
  /** Plan lama: jumlah DO. */
  jumlahDO?: number
}

/** Satu catatan perubahan plan/LO (waktu submit & perubahan, ditampilkan di detail Tracking LO). */
export interface JejakPlan {
  /** Epoch ms. */
  waktu: number
  oleh: string
  jenis: 'buat' | 'so' | 'lo' | 'status' | 'ubah'
  teks: string
  /** LO yang berubah; kosong = berlaku untuk seluruh permintaan (SO, tanggal kirim). */
  loId?: string
  /** Status baru (jenis "status"). */
  status?: LoStatus
}

export interface Plan {
  id: string
  createdAt: number
  /** Tanggal kirim. */
  tanggal: string
  ms2Tanggal: string
  ms2Jam: string
  /** Shift permintaan minyak lewat MS2 (hanya shift 1 & 2). */
  ms2Shift: '' | '1' | '2' | '3'
  poSap: string
  shipTo: string
  supplyPoint: string
  /** Kosong sampai depot menerbitkan SO. */
  noSO: string
  /** Plan lama: satu produk per SO. */
  produk: string
  /** Plan lama: Sold To. */
  soldTo: string
  los: PlanLo[]
  /** Arsip submit & perubahan (terbaru di akhir). */
  riwayat?: JejakPlan[]
  /** Tanda revisi oleh super admin, dicap database (lihat lib/revisi). */
  revisiDev?: RevisiDev
}

export const SUPPLY_POINTS = ['IT Surabaya', 'FT Madiun', 'FT Boyolali']

/** Ringkasan per laporan untuk daftar, beranda, dan penanda LO terpakai. */
export interface Sample2Jam {
  tanggal: string
  jam: string
  densityObs: string
  suhu: string
  petugas: string
  catatan: string
  savedAt: string
  /** Akun yang mengirim hasil, dan penjelasan bila angkanya janggal. */
  pic?: Pic
  verifikasi?: Verifikasi
}

/** Jeda minimal antara bongkar selesai dan pengambilan sampel tangki pendam. */
export const SAMPLE_JEDA_MENIT = 120

export interface Sample2JamResult {
  d15: Density15 | null
  /** Selisih terhadap D15 dokumen depot. */
  selisih: number | null
  ok: boolean | null
  /** Menit sejak bongkar selesai. */
  jedaMenit: number | null
}

export interface ReportSummary {
  id: string
  createdAt: number
  updatedAt: number
  status: ReportStatus
  createdBy: string | null
  tanggal: string
  jam: string
  nopol: string
  produk: string
  noSO: string
  noLOs: string[]
  soManual?: boolean
  grupMt?: string
  loIds: string[]
  doneCount: number
  volumeDO: number | null
  gainLoss: number | null
  densityAnomaly: boolean
  /** Klasifikasi shift dari jam datang MT. */
  shift: Shift | null
  tanggalShift: string
  tankId: string
  stokAwal: number | null
  realStok: number | null
  /** Volume penerimaan aktual (ATG akhir - ATG awal + penjualan selama bongkar). */
  terimaAktual: number | null
  /** Rata-rata density 15°C hasil uji di SPBU dan density 15°C dokumen depot. */
  d15: number | null
  d15Depot: number | null
  densityOk: boolean | null
  /** Field berikut tidak ada pada ringkasan lama. */
  jamSelesai?: string
  noBA?: string
  /** Penanda tangan yang belum tanda tangan. */
  ttdKurang?: SignerKey[]
  /** Ringkasan persetujuan BA: waktu submit pengawas/ABH dan pengembalian terakhir. */
  persetujuan?: { pengawasAt?: string; abhAt?: string; kembali?: KembaliBa }
  sample2Jam?: { tanggal: string; jam: string; d15: number | null; selisih: number | null; ok: boolean | null; pic?: { id: string | null; nama: string } } | null
  /** Untuk kartu kaleng sample: penerima/petugas uji, nomor kompartemen yang diuji, hasil uji air. */
  petugas?: string
  kompartemen?: string[]
  airNihil?: boolean | null
  segelOk?: boolean
  planId?: string
  namaDriver?: string
  /** Total selisih liter kompartemen (transport loss). */
  transportLoss?: number | null
  /** Discharge gain/loss dalam persen volume penerimaan (DO). */
  gainLossPct?: number | null
  /** Gate out depot (ISO tanggal + jam). */
  tanggalKeluar?: string
  jamKeluar?: string
  /** Waktu laporan ditutup (selesai/anomali); durasi proses = finishedAt − createdAt (mulai tahap 1). */
  finishedAt?: number | null
}

/** Tanda tangan lapangan di form bongkaran: kepala shift (penerima), security, supir MT. */
export const TTD_CLOSING: SignerKey[] = ['penerima', 'security', 'supir']
/** Tanda tangan persetujuan di halaman Persetujuan BA, berurutan: pengawas lalu ABH. */
export const TTD_PERSETUJUAN: SignerKey[] = ['pengawas', 'abh']

/**
 * Laporan bongkaran berstatus Closed: sudah selesai/anomali DAN sudah disubmit (ditandatangani) pengawas dan ABH.
 * Tanpa catatan tanda tangan (`ttdKurang`) laporan TIDAK dianggap closed.
 */
export function sudahClosing(r: Pick<ReportSummary, 'status' | 'ttdKurang'>) {
  return r.status !== 'draft' && Array.isArray(r.ttdKurang) && !r.ttdKurang.some((k) => TTD_PERSETUJUAN.includes(k))
}

/** Lama proses input bongkaran (menit) dari mulai tahap 1 sampai ditutup; draf dihitung sampai `sekarang`. */
export function lamaProses(r: Pick<ReportSummary, 'createdAt' | 'finishedAt' | 'status'>, sekarang?: number): number | null {
  const akhir = r.finishedAt ?? (r.status === 'draft' ? sekarang : undefined)
  if (!akhir || !r.createdAt || akhir < r.createdAt) return null
  return Math.round((akhir - r.createdAt) / 60000)
}

export interface Rules {
  densityTolerance: number
  teraToleranceMm: number
  atgSettleMinutes: number
  literPerDO: number
  /** Batas pemeriksaan silang input bongkaran; melewati batas = peringatan (tidak memblokir). */
  /** Deepstick tangki pendam vs tinggi ATG (mm). */
  batasDipAtgMm: number
  /** Volume layar ATG vs volume tabel kalibrasi dari tinggi ATG (L). */
  batasAtgTabelL: number
  /** Volume deepstick vs volume ATG setelah bongkar (L). */
  batasDipAtgL: number
  /** Transport gain/loss (total kompartemen) yang perlu diperiksa ulang (L). Discharge gain/loss tidak diberi batas. */
  batasLossL: number
  /** Penerimaan P-Insyst vs penerimaan ATG (L); 0,5 = beda ≥ 1 L setelah dibulatkan. */
  batasPinsystL: number
  /** Penjualan totalisator digital vs manual per nozzle per shift (L). */
  batasTotalisatorL: number
}

export interface Settings {
  namaSpbu: string
  kodeSpbu: string
  alamatSpbu: string
  logoDataUrl: string
  namaPetugasDefault: string
  namaPengawasDefault: string
  pinPenanggungJawab: string
  namaAbhDefault: string
  namaSecurityDefault: string
  perusahaanPengangkut: string
  nozzles: Nozzle[]
  /** Data SPBU: jumlah pulau pompa (juga lokasi APAR) dan jumlah dispenser. */
  jumlahPulau: number
  jumlahDispenser: number
  dispensers: Dispenser[]
  /** Nomor Sold To SPBU (satu) dan Ship To per produk; mengisi otomatis form bongkaran & permintaan MS2. */
  soldTo: string
  shipTo: Record<string, string>
  /** Data utama area/lokasi APAR selain pulau pompa. */
  aparArea: string[]
  apar: AparUnit[]
  apab: AparUnit[]
  /** Fasilitas SPBU (modul Operasional); undefined = semua fasilitas ada. */
  fasilitas?: string[]
  /** Daftar personil SPBU (termasuk yang tidak punya akun aplikasi): modul Personil & Jadwal Shift. */
  personil?: Personil[]
  /** Titik lokasi, radius, dan token QR absensi personil. */
  absensi?: AbsensiSetting
  /** Lama foto bukti disimpan sebelum cut-off tanggal 5 (bulan, bawaan 3). */
  fotoSimpanBulan?: number
  /** Petty cash: plafon anggaran per bulan (0/kosong = tidak dibatasi). */
  pettyPlafon?: number
  /** Harga jual per liter per produk (closing shift: penjualan = liter totalizer × harga). */
  hargaProduk?: Record<string, number>
  rules: Rules
}

export interface Nozzle {
  id: string
  nama: string
  produk: string
  /** Unit dispenser tempat nozzle ini terpasang. */
  dispenserId?: string
  /** Nomor sertifikat tera metrologi. */
  teraNoSertifikat?: string
  /** Tanggal keluar sertifikat tera metrologi; berlaku maks. 1 tahun. */
  teraTanggal?: string
}

/** Unit dispenser (pompa) di SPBU. */
/** Personil SPBU. `aktif` false = tidak lagi bertugas (tetap di riwayat jadwal). */
export interface Personil {
  id: string
  /** Employee ID dari file jadwal (Timeshift). */
  nik?: string
  nama: string
  jabatan: string
  hp: string
  aktif: boolean
  /** Akun HERMES milik personil ini (absensi hanya untuk diri sendiri). */
  akunId?: string
}

export interface Dispenser {
  id: string
  /** Nomor/nama unit, mis. "Dispenser 1". */
  nama: string
  merk: string
  noSeri: string
  /** Pulau pompa tempat dispenser dipasang. */
  pulau: string
}

export const PRODUK_OPTIONS = ['Pertalite', 'Pertamax', 'Pertamax Turbo', 'Biosolar', 'Pertamina Dex']

export const DEFAULT_RULES: Rules = {
  densityTolerance: 0.003,
  teraToleranceMm: 10,
  atgSettleMinutes: 10,
  literPerDO: 8000,
  batasDipAtgMm: 10,
  batasAtgTabelL: 2,
  batasDipAtgL: 20,
  batasLossL: 50,
  batasPinsystL: 0.5,
  batasTotalisatorL: 5,
}

export type PhotoSlotDef = { key: string; label: string; optional?: boolean }
export interface StepDef {
  id: StepId
  title: string
  desc: string
  photos: PhotoSlotDef[]
}

export type StepId =
  | 'mt'
  | 'lo'
  | 'tera'
  | 'atg_before'
  | 'safety'
  | 'segel'
  | 'dip_before'
  | 'water'
  | 'dip_mt'
  | 'sampel'
  | 'density'
  | 'hose'
  | 'atg_after'
  | 'dip_after'

export const STEPS: StepDef[] = [
  {
    id: 'mt',
    title: 'Foto Mobil Tangki',
    desc: 'Foto mobil tangki bagian depan dengan nomor polisi terlihat jelas, lalu isi nomor polisinya.',
    photos: [{ key: 'mt_depan', label: 'Mobil tangki tampak depan (nopol terlihat)' }],
  },
  {
    id: 'lo',
    title: 'Dokumen LO & Data Bongkaran',
    desc: 'Foto dokumen LO, pilih SO & LO yang datang dari Plan, lalu isi data LO mobil tangki.',
    photos: [{ key: 'dok_lo', label: 'Dokumen LO mobil tangki' }],
  },
  {
    id: 'tera',
    title: 'Buku Tera Mobil Tangki',
    desc: 'Foto buku tera MT, isi tinggi T2, kapasitas, dan kepekaan tiap kompartemen.',
    photos: [{ key: 'buku_tera', label: 'Buku tera mobil tangki' }],
  },
  {
    id: 'atg_before',
    title: 'ATG Sebelum Pembongkaran',
    desc: 'Foto layar ATG sebelum bongkar, isi ketinggian, volume, dan suhu (pembanding; stok awal Berita Acara diambil dari Tank Delivery Report di tahap akhir).',
    photos: [{ key: 'atg_before', label: 'Layar ATG sebelum pembongkaran' }],
  },
  {
    id: 'safety',
    title: 'Kelengkapan Safety',
    desc: 'APAR DCP minimal 9 kg tersedia di area bongkar, kabel arde terpasang, petugas memakai atribut safety.',
    photos: [{ key: 'safety', label: 'APAR, kabel arde & atribut safety petugas' }],
  },
  {
    id: 'dip_before',
    title: 'Deepstick Tangki Pendam (Sebelum)',
    desc: 'Foto hasil deepstick ketinggian minyak tangki pendam SPBU sebelum bongkar, isi ketinggian (mm).',
    photos: [{ key: 'dip_before', label: 'Deepstick tangki pendam sebelum bongkar' }],
  },
  {
    id: 'segel',
    title: 'Segel Kompartemen',
    desc: 'Foto segel kompartemen atas dan bawah, cocokkan nomornya dengan nomor segel di data LO.',
    photos: [{ key: 'segel', label: 'Segel kompartemen atas & bawah' }],
  },
  {
    id: 'water',
    title: 'Water Content Kompartemen MT',
    desc: 'Foto deepstick pasta air pada kompartemen MT. Wajib nihil (pasta tidak berubah warna).',
    photos: [
      { key: 'water', label: 'Deepstick pasta air kompartemen MT' },
      { key: 'draining', label: 'Proses draining', optional: true },
    ],
  },
  {
    id: 'dip_mt',
    title: 'Deepstick Kompartemen MT vs Buku Tera',
    desc: 'Isi ketinggian minyak tiap kompartemen hasil deepstick, dibandingkan dengan tinggi T2 buku tera.',
    photos: [{ key: 'dip_mt', label: 'Deepstick ketinggian minyak mobil tangki' }],
  },
  {
    id: 'sampel',
    title: 'Sampel Minyak Kompartemen',
    desc: 'Foto 1 sampel minyak kompartemen, pastikan warna dan kejernihannya sesuai produk.',
    // Satu sampel saja; kunci foto lama "sampel_atas" dipertahankan agar laporan lama tetap terbaca.
    photos: [{ key: 'sampel_atas', label: 'Sampel minyak' }],
  },
  {
    id: 'density',
    title: 'Kualitas Density',
    desc: 'Pilih kompartemen, isi density pengukuran & suhu. Density std. 15 °C dihitung otomatis dan dibandingkan dengan dokumen DO depot.',
    photos: [{ key: 'density', label: 'Pembacaan hidrometer & termometer', optional: true }],
  },
  {
    id: 'hose',
    title: 'Hose & Fillport',
    desc: 'Foto hose MT yang terpasang pada fillport tangki pendam yang sesuai produk.',
    photos: [{ key: 'hose_fillport', label: 'Hose MT terpasang pada fillport sesuai produk' }],
  },
  {
    id: 'atg_after',
    title: 'Tank Delivery Report',
    desc: 'Diamkan minimal 10 menit agar minyak stabil, lalu foto layar ATG dan Tank Delivery Report. Isi volume stok awal dan stok akhir dari Tank Delivery Report (acuan discharge loss & Berita Acara). Jam selesai bongkar tercatat otomatis.',
    photos: [
      { key: 'atg_after', label: 'Layar ATG setelah pengisian' },
      { key: 'pinsyst_tank', label: 'Tank Delivery Report' },
    ],
  },
  {
    id: 'dip_after',
    title: 'Dipping Manual Tangki Pendam (Sesudah)',
    desc: 'Foto dipping manual tangki pendam setelah pembongkaran, isi ketinggian (mm), lalu tanda tangan kepala shift, security, dan supir MT.',
    photos: [{ key: 'dip_after', label: 'Dipping tangki pendam setelah bongkar' }],
  },
]

/**
 * Letak kompartemen pada kolom Berita Acara "Kompartemen 1..n": sesuai NOMOR kompartemen (bukan urutan input).
 * Nomor di luar 1..n, ganda, atau kosong mengisi kolom yang masih kosong secara berurutan.
 */
export function slotKompartemen<T extends { no: string }>(list: T[], n = 6): (T | undefined)[] {
  const slot: (T | undefined)[] = Array(n).fill(undefined)
  const sisa: T[] = []
  for (const c of list) {
    const k = Number(c.no.trim())
    if (Number.isInteger(k) && k >= 1 && k <= n && !slot[k - 1]) slot[k - 1] = c
    else sisa.push(c)
  }
  for (const c of sisa) {
    const i = slot.indexOf(undefined)
    if (i < 0) break
    slot[i] = c
  }
  return slot
}

export function newCompartment(no = ''): Compartment {
  return { id: genId('k'), no, tinggiTera: '', kapasitas: '', kepekaan: '', dipAktual: '', noSegel: '' }
}

/** Foto slot gabungan; laporan lama menyimpan foto di dua slot terpisah. */
export const LEGACY_PHOTO_SLOTS: Record<string, { key: string; label: string }[]> = {
  segel: [
    { key: 'segel_atas', label: 'Segel kompartemen atas' },
    { key: 'segel_bawah', label: 'Segel kompartemen bawah' },
  ],
  hose_fillport: [
    { key: 'hose', label: 'Hose terpasang' },
    { key: 'fillport', label: 'Fillport tangki pendam' },
  ],
}

export function slotHasPhoto(photos: Photos, key: string) {
  if ((photos[key] ?? []).length) return true
  const legacy = LEGACY_PHOTO_SLOTS[key]
  return !!legacy && legacy.every((l) => (photos[l.key] ?? []).length)
}

/** Lengkapi field yang belum ada pada laporan lama. */
export function normalizeReport(r: Report): Report {
  const d = r.data
  return {
    ...r,
    data: {
      ...d,
      shipTo: d.shipTo ?? d.soldTo ?? '',
      volumeDO: d.volumeDO ?? '',
      segelLO: d.segelLO ?? [],
      perusahaanPengangkut: d.perusahaanPengangkut ?? '',
      totalisator: d.totalisator ?? [],
      ttd: d.ttd ?? {},
      compartments: d.compartments.map((c) => {
        const base = { ...c, kapasitas: c.kapasitas ?? '', kepekaan: c.kepekaan ?? '', noSegel: c.noSegel ?? '' }
        // Draf versi sebelumnya: T2 menjadi acuan tunggal dan angka kepekaan dipakai sebagai pengali.
        // Laporan selesai tidak diubah agar angka Berita Acara tetap sama.
        if (r.status !== 'draft' || (!c.tinggiT2 && !c.kepekaanMmL)) return base
        const { tinggiT2, kepekaanMmL, ...rest } = base
        return { ...rest, tinggiTera: tinggiT2 || c.tinggiTera, kepekaan: c.kepekaan || kepekaanMmL || '' }
      }),
    },
  }
}

export function newDensityTest(kompartemenId = ''): DensityTest {
  return { id: genId('d'), kompartemenId, densityObs: '', suhu: '' }
}

export function blankReport(settings: Settings, createdBy: string | null): Report {
  const now = Date.now()
  return {
    id: genId('r'),
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    finishedAt: null,
    createdBy,
    photos: {},
    data: {
      planId: '',
      noSO: '',
      loIds: [],
      noLOs: [],
      tanggalDatang: todayIso(),
      jamDatang: nowHm(),
      nopol: '',
      namaDriver: '',
      // Sold To SPBU dari Profil > Sold To & Ship To.
      soldTo: settings.soldTo ?? '',
      shipTo: '',
      produk: '',
      jumlahDO: '',
      volumeDO: '',
      segelLO: [],
      perusahaanPengangkut: settings.perusahaanPengangkut || 'PERTAMINA PATRA NIAGA',
      densityObsDepot: '',
      suhuObsDepot: '',
      density15Depot: '',
      tanggalKeluar: '',
      jamKeluar: '',
      compartments: [newCompartment('1')],
      tankId: '',
      atgBefore: { tinggi: '', volume: '', suhu: '' },
      safetyApar: false,
      safetyArde: false,
      safetyAtribut: false,
      segelSesuai: false,
      dipBeforeMm: '',
      airNihil: null,
      teraApproval: null,
      sampelSesuai: false,
      densityTests: [],
      fillportSesuai: false,
      jamSelesaiBongkar: '',
      jamBacaAtg: '',
      atgAfter: { tinggi: '', volume: '', suhu: '' },
      pinsystAwal: { tinggi: '', volume: '', suhu: '' },
      waktuTahap: {},
      penjualanSelamaBongkar: '',
      totalisator: [],
      dipAfterMm: '',
      ttd: {
        penerima: { nama: settings.namaPetugasDefault, img: '', at: '' },
        security: { nama: settings.namaSecurityDefault, img: '', at: '' },
        pengawas: { nama: settings.namaPengawasDefault, img: '', at: '' },
        abh: { nama: settings.namaAbhDefault, img: '', at: '' },
      },
      noBA: '',
      namaPetugas: settings.namaPetugasDefault,
      namaPengawas: settings.namaPengawasDefault,
      catatan: '',
    },
  }
}

const has = (v: string | null | undefined) => v !== null && v !== undefined && v.trim() !== ''
const num = (v: string | null | undefined) => parseAngka(v ?? '')

/**
 * Kepekaan buku tera MT (liter per mm, umumnya < 5): titik maupun koma dibaca sebagai desimal ("0.846" dan
 * "0,846" = 0,846), dan angka berawalan 0 tanpa pemisah ("0726") dibaca 0,726. Format angka biasa memperlakukan
 * titik dengan 3 digit sebagai pemisah ribuan, sehingga 0.846 terbaca 846 dan selisih 1 mm menjadi 846 L.
 */
export function parseKepekaan(v: string | null | undefined): number | null {
  let t = (v ?? '').trim().replace(/\s/g, '')
  if (!t) return null
  if (/^0\d+$/.test(t)) t = `0.${t.slice(1)}`
  else if ((t.match(/[.,]/g) ?? []).length === 1) t = t.replace(',', '.')
  else return parseAngka(t)
  const x = Number(t)
  return Number.isFinite(x) ? x : null
}
/** Kepekaan di atas ini (L/mm) hampir pasti salah ketik. */
export const KEPEKAAN_MAKS = 5

export interface CompartmentResult extends Compartment {
  selisihMm: number | null
  estLiter: number | null
  outOfLimit: boolean
}

export interface TotalisatorResult extends Totalisator {
  jual: number | null
}

export interface DensityResult extends DensityTest {
  kompartemenNo: string
  obs: number | null
  d15: Density15 | null
  selisih: number | null
  ok: boolean | null
}

export interface Derived {
  tank: Tank | null
  d15Depot: number | null
  depotCalc: Density15 | null
  compartments: CompartmentResult[]
  teraOutOfLimit: boolean
  densityResults: DensityResult[]
  densityAnomaly: boolean
  volumeDO: number | null
  /** Total selisih liter semua kompartemen (transport loss). */
  transportLoss: number | null
  /** Batas toleransi transport loss: -0,15% dari total kapasitas kompartemen. */
  transportLossLimit: number | null
  totalisator: TotalisatorResult[]
  terimaAktual: number | null
  shift: Shift | null
  tanggalShift: string
  stokAwal: number | null
  /** Volume ATG sebelum bongkar (tahap awal, pembanding). */
  stokAwalAtg: number | null
  /** Sumber stok awal discharge loss: P-Insyst (laporan baru) atau ATG (laporan lama). */
  sumberStokAwal: 'pinsyst' | 'atg'
  penjualan: number
  stokTeoritis: number | null
  realStok: number | null
  gainLoss: number | null
  gainLossPct: number | null
  dipBefore: VolumeResult | null
  dipAfter: VolumeResult | null
  atgBeforeTable: VolumeResult | null
  atgAfterTable: VolumeResult | null
  diterimaDip: number | null
  gainLossDip: number | null
  /** Pemeriksaan silang untuk mencegah salah baca/salah ketik (batas di Rules). */
  cek: CekSilang
  sample2Jam: Sample2JamResult | null
}

export interface CekSilang {
  /** Volume ATG − volume tabel dari tinggi ATG. */
  atgTabelBefore: number | null
  atgTabelAfter: number | null
  /** Tinggi deepstick − tinggi ATG (mm). */
  dipAtgMmBefore: number | null
  dipAtgMmAfter: number | null
  /** Volume deepstick − volume ATG (L). */
  dipAtgLBefore: number | null
  dipAtgLAfter: number | null
  /** Penerimaan P-Insyst − penerimaan ATG (L). */
  pinsyst: number | null
}

/** Menit dari bongkar selesai sampai sampel diambil (melewati tengah malam bila jam selesai < jam datang). */
export function sampleJeda(d: Pick<ReportData, 'tanggalDatang' | 'jamDatang' | 'jamSelesaiBongkar'>, tanggal: string, jam: string): number | null {
  if (!d.tanggalDatang || !d.jamSelesaiBongkar || !tanggal || !jam) return null
  const selesai = new Date(`${d.tanggalDatang}T${d.jamSelesaiBongkar}:00`)
  if (d.jamDatang && d.jamSelesaiBongkar < d.jamDatang) selesai.setDate(selesai.getDate() + 1)
  const ambil = new Date(`${tanggal}T${jam}:00`)
  const m = Math.round((ambil.getTime() - selesai.getTime()) / 60000)
  return Number.isFinite(m) ? m : null
}

/** Semua angka turunan yang dipakai di form, Berita Acara, dan template WhatsApp. */
export function deriveReport(report: Report, rules: Rules): Derived {
  const d = report.data
  const d15Depot = normalizeDensity(d.density15Depot)

  const compartments = d.compartments.map((c) => {
    const tera = num(c.tinggiTera)
    const dip = num(c.dipAktual)
    const kapasitas = num(c.kapasitas)
    const mmPerL = num(c.kepekaanMmL ?? '')
    // Liter per mm: kepekaan buku tera; laporan lama: 1 / kepekaan mm per liter, atau kapasitas / tinggi.
    const kepekaan = parseKepekaan(c.kepekaan) || (mmPerL ? 1 / mmPerL : kapasitas !== null && tera ? kapasitas / tera : null)
    const selisihMm = tera !== null && dip !== null ? dip - tera : null // negatif = kurang dari T2
    // Sama dengan Berita Acara: kepekaan x selisih (mm). Contoh 0,3 L/mm x -5 mm = -1,5 L.
    const estLiter = selisihMm !== null && kepekaan !== null ? selisihMm * kepekaan : null
    const outOfLimit = selisihMm !== null && -selisihMm > rules.teraToleranceMm
    return { ...c, selisihMm, estLiter, outOfLimit }
  })

  const densityResults = d.densityTests.map((t) => {
    const comp = d.compartments.find((c) => c.id === t.kompartemenId)
    const res = density15(t.densityObs, t.suhu)
    const selisih = res && d15Depot !== null ? Math.round((res.value - d15Depot) * 10000) / 10000 : null
    const ok = selisih !== null ? Math.abs(selisih) <= rules.densityTolerance + 1e-9 : null
    return { ...t, kompartemenNo: comp ? comp.no : '-', obs: normalizeDensity(t.densityObs), d15: res, selisih, ok }
  })

  const jumlahDO = num(d.jumlahDO)
  const volumeDO = num(d.volumeDO ?? '') ?? (jumlahDO !== null ? jumlahDO * rules.literPerDO : null)
  // Acuan discharge loss: stok awal & akhir P-Insyst (Tank Delivery Report). Laporan lama tanpa stok awal
  // P-Insyst memakai ATG sebelum bongkar.
  const stokAwalAtg = num(d.atgBefore.volume)
  const stokAwalPinsyst = num(d.pinsystAwal?.volume ?? '')
  const stokAwal = stokAwalPinsyst ?? stokAwalAtg
  const totalisator = (d.totalisator ?? []).map((t) => {
    const awal = num(t.awal)
    const akhir = num(t.akhir)
    return { ...t, jual: awal !== null && akhir !== null ? akhir - awal : null }
  })
  const jualNozzle = totalisator.filter((t) => t.jual !== null)
  const penjualan = jualNozzle.length ? jualNozzle.reduce((n, t) => n + (t.jual ?? 0), 0) : (num(d.penjualanSelamaBongkar) ?? 0)
  const stokTeoritis = stokAwal !== null && volumeDO !== null ? stokAwal + volumeDO - penjualan : null
  const realStok = num(d.atgAfter.volume)
  const gainLoss = stokTeoritis !== null && realStok !== null ? realStok - stokTeoritis : null
  const gainLossPct = gainLoss !== null && volumeDO ? (gainLoss / volumeDO) * 100 : null

  const dipBefore = volumeFromLevel(d.tankId, d.dipBeforeMm)
  const dipAfter = volumeFromLevel(d.tankId, d.dipAfterMm)
  const diterimaDip =
    dipBefore?.volume !== undefined && dipAfter?.volume !== undefined ? dipAfter.volume - dipBefore.volume + penjualan : null

  const atgBeforeTable = volumeFromLevel(d.tankId, d.atgBefore.tinggi)
  const atgAfterTable = volumeFromLevel(d.tankId, d.atgAfter.tinggi)
  const terimaAktual = realStok !== null && stokAwal !== null ? realStok - stokAwal + penjualan : null
  const kurang = (a: number | null | undefined, b: number | null | undefined) => (a !== null && a !== undefined && b !== null && b !== undefined ? a - b : null)
  const vol = (r: VolumeResult | null) => (r && r.error === undefined ? r.volume : null)
  const cek: CekSilang = {
    atgTabelBefore: kurang(stokAwalAtg, vol(atgBeforeTable)),
    atgTabelAfter: kurang(realStok, vol(atgAfterTable)),
    dipAtgMmBefore: kurang(num(d.dipBeforeMm), num(d.atgBefore.tinggi)),
    dipAtgMmAfter: kurang(num(d.dipAfterMm), num(d.atgAfter.tinggi)),
    dipAtgLBefore: kurang(vol(dipBefore), stokAwalAtg),
    dipAtgLAfter: kurang(vol(dipAfter), realStok),
    pinsyst: kurang(num(d.penerimaanPinsyst ?? ''), terimaAktual),
  }

  const literComps = compartments.filter((c) => c.estLiter !== null)
  const kapasitasTotal = d.compartments.reduce((n, c) => n + (num(c.kapasitas) ?? 0), 0)
  const sk = shiftKey(d.tanggalDatang, d.jamDatang)

  return {
    tank: getTank(d.tankId),
    transportLoss: literComps.length ? literComps.reduce((n, c) => n + (c.estLiter ?? 0), 0) : null,
    transportLossLimit: kapasitasTotal ? kapasitasTotal * -0.0015 : null,
    totalisator,
    terimaAktual,
    shift: sk?.shift ?? null,
    tanggalShift: sk?.tanggal ?? d.tanggalDatang,
    d15Depot,
    depotCalc: density15(d.densityObsDepot, d.suhuObsDepot),
    compartments,
    teraOutOfLimit: compartments.some((c) => c.outOfLimit),
    densityResults,
    densityAnomaly: densityResults.some((r) => r.ok === false),
    volumeDO,
    stokAwal,
    stokAwalAtg,
    sumberStokAwal: stokAwalPinsyst !== null ? ('pinsyst' as const) : ('atg' as const),
    penjualan,
    stokTeoritis,
    realStok,
    gainLoss,
    gainLossPct,
    dipBefore,
    dipAfter,
    atgBeforeTable,
    atgAfterTable,
    cek,
    diterimaDip,
    gainLossDip: diterimaDip !== null && volumeDO !== null ? diterimaDip - volumeDO : null,
    sample2Jam: deriveSample(d, d15Depot, rules),
  }
}

function deriveSample(d: ReportData, d15Depot: number | null, rules: Rules): Sample2JamResult | null {
  const s = d.sample2Jam
  if (!s) return null
  const res = density15(s.densityObs, s.suhu)
  const selisih = res && d15Depot !== null ? Math.round((res.value - d15Depot) * 10000) / 10000 : null
  return {
    d15: res,
    selisih,
    ok: selisih !== null ? Math.abs(selisih) <= rules.densityTolerance + 1e-9 : null,
    jedaMenit: sampleJeda(d, s.tanggal, s.jam),
  }
}

export interface StepEval {
  complete: boolean
  issues: string[]
  anomaly: boolean
  needsApproval: boolean
}

function evaluateStep(step: StepDef, report: Report, x: Derived, rules: Rules): StepEval {
  const d = report.data
  const issues = step.photos
    .filter((p) => !p.optional && !slotHasPhoto(report.photos, p.key))
    .map((p) => `Foto "${p.label}" belum diupload`)
  const nozzles = d.totalisator ?? []
  let anomaly = false
  let needsApproval = false

  switch (step.id) {
    case 'mt':
      if (!has(d.nopol)) issues.push('Isi nomor polisi mobil tangki')
      break
    case 'lo':
      if (d.soManual) {
        if (!has(d.noSO)) issues.push('Isi nomor SO')
        if (!d.noLOs.some((n) => n.trim())) issues.push('Isi minimal satu nomor LO')
        if (!has(d.produk)) issues.push('Pilih produk')
      } else if (!d.planId || d.loIds.length === 0) issues.push('Pilih SO dan LO dari Plan, atau isi manual')
      if (!has(d.tanggalDatang) || !has(d.jamDatang)) issues.push('Isi tanggal & jam kedatangan MT')
      if (!has(d.namaDriver)) issues.push('Isi nama lengkap driver')
      if (!has(d.shipTo)) issues.push('Isi nomor Ship To')
      if (!((x.volumeDO ?? 0) > 0)) issues.push('Isi volume DO (liter)')
      if (normalizeDensity(d.densityObsDepot) === null || num(d.suhuObsDepot) === null) issues.push('Isi density & temperature (OBS) depot')
      if (x.d15Depot === null) issues.push('Isi density at 15°C dari dokumen depot')
      // Salah ketik / tertukar produk ditolak saat pengisian; laporan yang sudah selesai tidak dinilai ulang.
      if (report.status === 'draft' && has(d.produk)) {
        issues.push(...tidakWajar(d.produk, d.densityObsDepot, d.suhuObsDepot, 'depot'))
        if (x.depotCalc && x.d15Depot !== null && Math.abs(x.depotCalc.value - x.d15Depot) > 0.003)
          issues.push(`Density 15 °C dokumen (${x.d15Depot.toFixed(4).replace('.', ',')}) tidak cocok dengan density dan suhu depot (hitungan ${x.depotCalc.value.toFixed(4).replace('.', ',')}). Periksa ketiga angka`)
      }
      if (d.compartments.length === 0 || d.compartments.some((c) => !has(c.no))) issues.push('Isi nomor kompartemen')
      if (!has(d.tanggalKeluar) || !has(d.jamKeluar)) issues.push('Isi tanggal & jam keluar MT dari depot')
      break
    case 'tera':
      if (d.compartments.some((c) => !((num(c.tinggiTera) ?? 0) > 0) || !((num(c.kapasitas) ?? 0) > 0) || !((parseKepekaan(c.kepekaan) ?? 0) > 0))) {
        issues.push('Isi tinggi T2, kapasitas, dan kepekaan (L/mm) dari buku tera MT untuk semua kompartemen')
      }
      if (d.compartments.some((c) => (parseKepekaan(c.kepekaan) ?? 0) > KEPEKAAN_MAKS)) {
        issues.push(`Kepekaan tidak wajar (> ${KEPEKAAN_MAKS} L/mm). Periksa buku tera, mis. 0,3 L/mm`)
      }
      break
    case 'atg_before':
      // SPBU tanpa database tangki: pilihan tangki belum ada, tahap tetap bisa diselesaikan.
      if (!d.tankId && TANKS.length) issues.push('Pilih tangki pendam')
      if ([d.atgBefore.tinggi, d.atgBefore.volume, d.atgBefore.suhu].some((v) => num(v) === null)) {
        issues.push('Isi ketinggian, volume, dan suhu pembacaan ATG')
      }
      if (nozzles.some((t) => num(t.awal) === null)) issues.push('Isi totalisator awal semua nozzle produk ini')
      break
    case 'safety':
      if (!d.safetyApar) issues.push('Konfirmasi APAR DCP min. 9 kg tersedia')
      if (!d.safetyArde) issues.push('Konfirmasi kabel arde terpasang')
      if (!d.safetyAtribut) issues.push('Konfirmasi petugas memakai atribut safety')
      break
    case 'segel':
      if (d.compartments.some((c) => !has(c.noSegel))) issues.push('Isi nomor segel tiap kompartemen')
      if (!d.segelSesuai) issues.push('Konfirmasi nomor segel sesuai dokumen LO')
      break
    case 'dip_before':
      if (num(d.dipBeforeMm) === null) issues.push('Isi ketinggian deepstick tangki pendam (mm)')
      break
    case 'water':
      if (d.airNihil === null) issues.push('Pilih hasil water content: nihil atau terdapat air')
      if (d.airNihil === false && !(report.photos.draining ?? []).length) {
        issues.push('Terdapat air: lakukan draining terlebih dahulu dan lampirkan foto draining')
      }
      break
    case 'dip_mt':
      if (d.compartments.some((c) => num(c.dipAktual) === null)) issues.push('Isi hasil deepstick semua kompartemen')
      else if (x.teraOutOfLimit && !d.teraApproval) {
        needsApproval = true
        issues.push(`Selisih dengan tinggi T2 buku tera melebihi ${rules.teraToleranceMm} mm, butuh izin penanggung jawab`)
      }
      break
    case 'sampel':
      if (!d.sampelSesuai) issues.push('Konfirmasi sampel minyak sesuai')
      break
    case 'density':
      if (x.d15Depot === null) issues.push('Density std. 15 °C depot belum diisi (tahap Dokumen LO)')
      if (x.densityResults.length === 0) issues.push('Tambahkan minimal satu pengukuran density')
      if (x.densityResults.some((r) => !r.kompartemenId || !r.d15)) issues.push('Lengkapi kompartemen, density, dan suhu pada setiap pengukuran')
      if (report.status === 'draft') for (const t of d.densityTests) issues.push(...tidakWajar(d.produk, t.densityObs, t.suhu))
      if (x.densityAnomaly) {
        anomaly = true
        issues.push(`Selisih density melebihi toleransi ${String(rules.densityTolerance).replace('.', ',')}, pembongkaran tidak dapat dilanjutkan`)
      }
      break
    case 'hose':
      if (!d.fillportSesuai) issues.push('Konfirmasi hose terpasang pada fillport yang sesuai produk')
      break
    case 'atg_after':
      // Jam selesai bongkar & waktu tiap tahap tidak diisi pengguna: dicatat otomatis saat tahap di-submit.
      if (num(d.pinsystAwal?.volume) === null) issues.push('Isi stok awal dari Tank Delivery Report')
      if (num(d.atgAfter.volume) === null) issues.push('Isi stok akhir dari Tank Delivery Report')
      if (nozzles.some((t) => num(t.akhir) === null)) issues.push('Isi totalisator akhir semua nozzle produk ini')
      else if (x.totalisator.some((t) => (t.jual ?? 0) < 0)) issues.push('Totalisator akhir tidak boleh lebih kecil dari totalisator awal')
      break
    case 'dip_after':
      if (num(d.dipAfterMm) === null) issues.push('Isi ketinggian dipping tangki pendam (mm)')
      for (const s of SIGNERS.filter((s) => TTD_CLOSING.includes(s.key))) {
        const t = d.ttd?.[s.key]
        // Nama supir mengikuti nama driver di dokumen LO bila belum diubah.
        if (!has(t?.nama || (s.key === 'supir' ? d.namaDriver : ''))) issues.push(`Isi nama ${s.label.toLowerCase()}`)
        else if (!t?.img) issues.push(`Tanda tangan ${s.label.toLowerCase()} belum ada`)
      }
      break
    default:
      break
  }
  return { complete: issues.length === 0, issues, anomaly, needsApproval }
}

/** Angka bertanda untuk pesan peringatan, mis. "+12,5 L". */
const tanda = (n: number, satuan: string, digit = 1) => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { maximumFractionDigits: digit })}${satuan}`
const lebihBatas = (v: number | null, batas: number): v is number => v !== null && Math.abs(v) > batas

/**
 * Input yang berindikasi anomali pada satu tahap (melewati batas pemeriksaan silang di Rules).
 * Tidak memblokir: dipakai untuk pop up "Periksa kembali data yang Anda isi" saat tahap di-submit.
 */
export function anomaliInput(stepId: StepId, report: Report, x: Derived, rules: Rules): string[] {
  const d = report.data
  const c = x.cek
  const out: string[] = []
  switch (stepId) {
    case 'tera':
      for (const k of d.compartments) {
        const kp = parseKepekaan(k.kepekaan)
        if (kp !== null && kp > KEPEKAAN_MAKS) out.push(`Kompartemen ${k.no || '-'}: kepekaan ${kp.toLocaleString('id-ID')} L/mm tidak wajar`)
      }
      break
    case 'atg_before':
      if (lebihBatas(c.atgTabelBefore, rules.batasAtgTabelL)) out.push(`Volume ATG tidak sesuai tinggi ATG (selisih ${tanda(c.atgTabelBefore, ' L')} dari tabel kalibrasi)`)
      break
    case 'dip_before':
      if (lebihBatas(c.dipAtgMmBefore, rules.batasDipAtgMm)) out.push(`Tinggi deepstick tangki pendam berbeda ${tanda(c.dipAtgMmBefore, ' mm', 0)} dengan tinggi ATG (batas ${rules.batasDipAtgMm} mm)`)
      break
    case 'dip_mt':
      for (const k of x.compartments) {
        if (k.outOfLimit) out.push(`Kompartemen ${k.no}: kurang ${tanda(k.selisihMm ?? 0, ' mm', 0)} dari T2 buku tera (batas ${rules.teraToleranceMm} mm)`)
        else if (lebihBatas(k.estLiter, rules.batasLossL)) out.push(`Kompartemen ${k.no}: selisih ${tanda(k.estLiter, ' L')} dari buku tera (batas ${rules.batasLossL} L)`)
      }
      if (lebihBatas(x.transportLoss, rules.batasLossL)) out.push(`Total transport gain/loss ${tanda(x.transportLoss, ' L')} (batas ${rules.batasLossL} L)`)
      break
    case 'atg_after':
      if (lebihBatas(c.pinsyst, rules.batasPinsystL)) out.push(`Penerimaan Tank Delivery Report berbeda ${tanda(c.pinsyst, ' L')} dengan stok akhir − stok awal`)
      break
    case 'dip_after':
      if (lebihBatas(c.dipAtgLAfter, rules.batasDipAtgL)) {
        out.push(`Volume dipping tangki pendam berbeda ${tanda(c.dipAtgLAfter, ' L')} dengan stok akhir (batas ${rules.batasDipAtgL} L)`)
      }
      break
    default:
      break
  }
  return out
}

/**
 * Rekap selisih berindikasi anomali seluruh bongkaran, untuk notifikasi saat tahap terakhir di-submit:
 * semua pemeriksaan silang per tahap, ditambah transport loss di bawah toleransi -0,15% kapasitas.
 */
export function anomaliAkhir(report: Report, x: Derived, rules: Rules): string[] {
  const out = STEPS.flatMap((s) => anomaliInput(s.id, report, x, rules))
  if (x.transportLoss !== null && x.transportLossLimit !== null && x.transportLoss < x.transportLossLimit) {
    out.push(`Transport loss ${tanda(x.transportLoss, ' L')} melebihi toleransi ${tanda(x.transportLossLimit, ' L')} (-0,15% kapasitas)`)
  }
  if (x.densityAnomaly) out.push('Selisih density melebihi toleransi')
  return out
}

export interface StepState extends StepDef, StepEval {
  locked: boolean
}

export interface Evaluation {
  derived: Derived
  steps: StepState[]
  doneCount: number
  allComplete: boolean
  /** Anomali density pada tahap yang sudah terbuka: proses berhenti. */
  densityAnomaly: boolean
}

/** Status tiap tahap + penguncian berurutan (tahap berikutnya terbuka setelah tahap sebelumnya lengkap). */
export function evaluateAll(report: Report, rules: Rules): Evaluation {
  const derived = deriveReport(report, rules)
  let blocked = false
  const steps = STEPS.map((step) => {
    const ev = evaluateStep(step, report, derived, rules)
    const locked = blocked
    if (!ev.complete) blocked = true
    return { ...step, ...ev, locked }
  })
  const densityStep = steps.find((s) => s.id === 'density')
  return {
    derived,
    steps,
    doneCount: steps.filter((s) => s.complete && !s.locked).length,
    allComplete: steps.every((s) => s.complete),
    densityAnomaly: derived.densityAnomaly && !densityStep?.locked,
  }
}

export function summarize(report: Report, ev: Evaluation): ReportSummary {
  const d = report.data
  const x = ev.derived
  const d15s = x.densityResults.map((r) => r.d15?.value).filter((v): v is number => typeof v === 'number')
  return {
    id: report.id,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    finishedAt: report.finishedAt,
    status: report.status,
    createdBy: report.createdBy,
    tanggal: d.tanggalDatang,
    jam: d.jamDatang,
    nopol: d.nopol,
    produk: d.produk,
    noSO: d.noSO,
    noLOs: d.noLOs,
    loIds: d.loIds,
    soManual: d.soManual || undefined,
    grupMt: d.grupMt || undefined,
    doneCount: ev.doneCount,
    volumeDO: ev.derived.volumeDO,
    gainLoss: ev.derived.gainLoss,
    densityAnomaly: ev.densityAnomaly,
    shift: x.shift,
    tanggalShift: x.tanggalShift,
    tankId: d.tankId,
    stokAwal: x.stokAwal,
    realStok: x.realStok,
    terimaAktual: x.terimaAktual,
    d15: d15s.length ? Math.round((d15s.reduce((n, v) => n + v, 0) / d15s.length) * 10000) / 10000 : null,
    d15Depot: x.d15Depot,
    densityOk: x.densityResults.length ? x.densityResults.every((r) => r.ok !== false) : null,
    jamSelesai: d.jamSelesaiBongkar,
    petugas: d.ttd?.penerima?.nama || d.namaPetugas,
    kompartemen: [...new Set(x.densityResults.map((r) => r.kompartemenNo).filter((n) => n && n !== '-'))],
    airNihil: d.airNihil,
    segelOk: d.segelSesuai,
    planId: d.planId,
    namaDriver: d.namaDriver,
    transportLoss: x.transportLoss,
    gainLossPct: x.gainLossPct,
    tanggalKeluar: d.tanggalKeluar,
    jamKeluar: d.jamKeluar,
    noBA: d.noBA,
    ttdKurang: SIGNERS.filter((s) => !d.ttd?.[s.key]?.img).map((s) => s.key),
    persetujuan: d.persetujuan
      ? { pengawasAt: d.persetujuan.pengawas?.at, abhAt: d.persetujuan.abh?.at, kembali: d.persetujuan.kembali?.[d.persetujuan.kembali.length - 1] }
      : undefined,
    sample2Jam:
      d.sample2Jam && x.sample2Jam
        ? { tanggal: d.sample2Jam.tanggal, jam: d.sample2Jam.jam, d15: x.sample2Jam.d15?.value ?? null, selisih: x.sample2Jam.selisih, ok: x.sample2Jam.ok, pic: d.sample2Jam.pic ? { id: d.sample2Jam.pic.id, nama: d.sample2Jam.pic.nama } : { id: null, nama: d.sample2Jam.petugas } }
        : null,
  }
}

export function suggestNoBA(settings: Settings, report: Report) {
  const d = new Date(`${report.data.tanggalDatang || todayIso()}T00:00:00`)
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][d.getMonth()]
  const nopol = (report.data.nopol || 'MT').replace(/\s+/g, '')
  return `BA-BONGKAR/${settings.kodeSpbu || 'SPBU'}/${nopol}/${roman}/${d.getFullYear()}`
}

export function effectiveRules(r: Partial<Record<keyof Rules, unknown>> | undefined): Rules {
  const out = { ...DEFAULT_RULES }
  for (const k of Object.keys(DEFAULT_RULES) as (keyof Rules)[]) {
    const v = r?.[k]
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
  }
  return out
}

export interface DurasiTahap {
  id: StepId
  title: string
  /** Waktu tahap di-submit (ISO); null bila belum. */
  selesai: string | null
  /** Lama pengerjaan (menit) sejak tahap sebelumnya selesai (tahap 1: sejak form dibuka). */
  menit: number | null
}

/** Lama pengerjaan tiap tahap dari waktu submit yang dicatat otomatis aplikasi. */
export function durasiTahap(report: Pick<Report, 'createdAt' | 'data'>) {
  const w = report.data.waktuTahap ?? {}
  let sebelum: number | null = report.createdAt || null
  const baris: DurasiTahap[] = STEPS.map((s) => {
    const t = w[s.id] ? Date.parse(w[s.id]!) : null
    const menit = t !== null && sebelum !== null ? Math.max(0, Math.round((t - sebelum) / 60000)) : null
    if (t !== null) sebelum = t
    return { id: s.id, title: s.title, selesai: w[s.id] ?? null, menit }
  })
  const akhir = baris.reduce<number | null>((m, b) => (b.selesai ? Math.max(m ?? 0, Date.parse(b.selesai)) : m), null)
  const total = akhir !== null && report.createdAt ? Math.max(0, Math.round((akhir - report.createdAt) / 60000)) : null
  return { baris, total, tercatat: baris.some((b) => b.selesai) }
}

/** "1 j 05 mnt" / "12 mnt". */
export const labelDurasi = (m: number | null) => (m === null ? '-' : m < 60 ? `${m} mnt` : `${Math.floor(m / 60)} j ${String(m % 60).padStart(2, '0')} mnt`)
