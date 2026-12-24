/**
 * Briefing pergantian shift (Kepala Shift): satu catatan per tanggal & shift (tabel bbm_briefing, id
 * `${tanggal}_${shift}`). Isi mengikuti form Pertamina Retail: Form Briefing (peserta, materi, foto),
 * Checklist Briefing Petugas ringkas (operator, security, cleaning service: kehadiran, tepat waktu, seragam,
 * kerapian, dan kebersihan dispenser untuk operator). Setelah PDF dikirim ke grup WhatsApp, foto dihapus dari penyimpanan; catatan
 * (bukti pelaporan di kalender) tetap ada.
 */
import type { Photo } from '@/lib/sop'

export type Cek = boolean | null

/** Checklist ringkas per petugas; 'dispenser' hanya untuk Operator. */
export const CEK_PETUGAS = [
  ['seragam', 'Seragam'],
  ['kerapian', 'Kerapian'],
  ['dispenser', 'Dispenser'],
] as const
/** Butir rinci pada catatan lama, dirangkum ke checklist ringkas. */
const RINCIAN_LAMA: Record<string, string[]> = {
  seragam: ['topi', 'kemeja', 'celana', 'kaosKaki', 'sepatu', 'bukuSaku'],
  kerapian: ['rambut', 'muka', 'kuku', 'badan', 'mulut'],
  dispenser: ['nozzle', 'badanDispenser', 'display', 'selang', 'lantai', 'driveWay', 'laci', 'tiang', 'lampu'],
}

/** Jabatan yang masuk checklist petugas; kebersihan dispenser hanya untuk Operator. */
export const JABATAN_CHECKLIST = ['Operator', 'Security', 'Cleaning Service']
export const cekDispenser = (jabatan: string) => jabatan === 'Operator'

/** Materi rutin briefing, tinggal dicentang. Teks yang dicentang disimpan apa adanya di catatan. */
export const MATERI_RUTIN = [
  'Peragakan gestur pelayanan sesuai SOP, termasuk menunjukkan angka nol pada display dispenser, dan serahkan nota transaksi kepada pelanggan.',
  'Tawarkan pembayaran nontunai melalui aplikasi MyPertamina serta produk NFR (Enduro Express dan Kebab Turki).',
  'Terapkan 3S (Senyum, Salam, Sapa) dan layani pelanggan dengan ramah.',
  'Konfirmasikan nominal uang yang diterima dan uang kembalian kepada pelanggan.',
  'Pastikan atribut kerja lengkap dan rapi: seragam, topi, tas, dan bolpoin.',
  'Dilarang membawa HP dan perangkat elektronik lain ke area pulau pompa.',
  'Pastikan mesin kendaraan sudah dimatikan sebelum pengisian BBM.',
  'Lakukan pengisian BBM dengan hati-hati untuk mencegah tumpahan.',
  'Ucapkan terima kasih kepada pelanggan di akhir setiap pelayanan.',
  'Sampaikan promo MyPertamina yang sedang berlaku.',
  'Laksanakan penyaluran BBM subsidi (JBT/JBKP) sesuai SOP.',
]

export interface PesertaBriefing {
  id: string
  personilId?: string
  nama: string
  jabatan: string
  /** Paraf = peserta hadir dan ikut briefing. */
  paraf: boolean
}

export interface OperatorBriefing {
  id: string
  personilId?: string
  nama: string
  jabatan: string
  hadir: Cek
  tepat: Cek
  cek: Record<string, Cek>
  ket: string
  /** Keterangan kebersihan pada catatan lama. */
  ketBersih?: string
}

export interface BriefingData {
  no: string
  dipimpin: string
  dicatat: string
  peserta: PesertaBriefing[]
  /** Materi rutin yang dicentang (teksnya). */
  materiPoin?: string[]
  /** Catatan materi tambahan; laporan lama: seluruh materi diketik di sini. */
  materi: string
  /** Element Pertamina Way pada catatan lama; tidak diisi lagi. */
  pertaminaWay: string
  /** Checklist petugas: operator, security, cleaning service. */
  operator: OperatorBriefing[]
  foto: Photo[]
  /** Waktu PDF dikirim ke grup WhatsApp. */
  terkirimAt?: string
  /** Jumlah foto saat dikirim; foto sudah dihapus dari penyimpanan. */
  fotoTerkirim?: number
}

export const idBriefing = (tanggal: string, shift: number) => `${tanggal}_${shift}`
/** Jam pergantian shift 1/2/3; briefing dimulai 15 menit sebelumnya. */
export const JAM_SHIFT: Record<number, string> = { 1: '06:00', 2: '14:00', 3: '22:00' }
export const jamBriefing = (shift: number) => {
  const [h, m] = (JAM_SHIFT[shift] ?? '06:00').split(':').map(Number)
  const t = (h * 60 + m - 15 + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
export const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
export const nomorBriefing = (tanggal: string, shift: number, kodeSpbu: string) =>
  `${tanggal.slice(8, 10)}${shift}/BPS-${kodeSpbu || 'SPBU'}/${ROMAWI[Number(tanggal.slice(5, 7)) - 1]}/${tanggal.slice(0, 4)}`

/** Butir checklist yang berlaku untuk satu jabatan. */
export const cekUntuk = (jabatan: string) => CEK_PETUGAS.map(([k]) => k as string).filter((k) => k !== 'dispenser' || cekDispenser(jabatan))
/** Nilai satu butir; catatan lama dirangkum: satu tidak sesuai = tidak, semua sesuai = ya. */
export function nilaiCek(o: Pick<OperatorBriefing, 'cek'>, k: string): Cek {
  const v = o.cek[k]
  if (v !== undefined && v !== null) return v
  const lama = (RINCIAN_LAMA[k] ?? []).filter((x) => x in o.cek).map((x) => o.cek[x])
  return lama.includes(false) ? false : lama.length && lama.every((x) => x === true) ? true : null
}

/** Status kalender: sudah dikirim ke WA, tersimpan (belum dikirim), atau belum ada. */
export type StatusBriefing = 'terkirim' | 'tersimpan' | 'belum'
export const statusBriefing = (d: BriefingData | undefined): StatusBriefing => (!d ? 'belum' : d.terkirimAt ? 'terkirim' : 'tersimpan')

/** Pesan isian yang belum lengkap (kosong = siap dibuat PDF). */
export function kurangBriefing(d: BriefingData, adaFoto: boolean) {
  const out: string[] = []
  if (!d.dipimpin.trim()) out.push('nama pemimpin briefing')
  if (!d.dicatat.trim()) out.push('nama pencatat')
  if (!d.peserta.some((p) => p.paraf)) out.push('paraf peserta (minimal satu)')
  if (!d.materiPoin?.length && !d.materi.trim()) out.push('materi briefing (centang minimal satu)')
  if (!adaFoto) out.push('foto briefing')
  const belum = d.operator.filter((o) => o.hadir === null || (o.hadir && [o.tepat, ...cekUntuk(o.jabatan).map((k) => nilaiCek(o, k))].some((v) => v === null)))
  if (belum.length) out.push(`checklist petugas: ${belum.map((o) => o.nama).join(', ')}`)
  return out
}

/** Ringkasan untuk teks WhatsApp. */
export function teksWaBriefing(d: BriefingData, info: { spbu: string; tanggal: string; shift: string }) {
  const hadir = d.operator.filter((o) => o.hadir)
  const telat = hadir.filter((o) => o.tepat === false)
  const tidakSesuai = hadir.filter((o) => cekUntuk(o.jabatan).some((k) => nilaiCek(o, k) === false))
  const L = [
    '*BRIEFING PERGANTIAN SHIFT*',
    info.spbu,
    `📅 ${info.tanggal} · ${info.shift}`,
    `No. ${d.no}`,
    `Dipimpin: ${d.dipimpin} · Dicatat: ${d.dicatat}`,
    `Peserta: ${d.peserta.filter((p) => p.paraf).length} orang`,
  ]
  const perJabatan = [...new Set(d.operator.map((o) => o.jabatan))].map((j) => `${j} ${hadir.filter((o) => o.jabatan === j).length}/${d.operator.filter((o) => o.jabatan === j).length}`)
  if (perJabatan.length) L.push(`Kehadiran: ${perJabatan.join(' · ')}`)
  if (telat.length) L.push(`Terlambat: ${telat.map((o) => o.nama).join(', ')}`)
  if (tidakSesuai.length) L.push(`Belum sesuai standar: ${tidakSesuai.map((o) => o.nama).join(', ')}`)
  if (d.pertaminaWay.trim()) L.push(`Pertamina Way: ${d.pertaminaWay.trim()}`)
  L.push('', '*Materi:*', ...(d.materiPoin ?? []).map((x, i) => `${i + 1}. ${x}`))
  if (d.materi.trim()) L.push(...(d.materiPoin?.length ? ['', '*Catatan tambahan:*'] : []), d.materi.trim())
  return L.join('\n')
}
