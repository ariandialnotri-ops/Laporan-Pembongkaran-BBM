/**
 * Briefing pergantian shift (Kepala Shift): satu catatan per tanggal & shift (tabel bbm_briefing, id
 * `${tanggal}_${shift}`). Isi mengikuti form Pertamina Retail: Form Briefing (peserta, materi, foto),
 * Checklist Briefing Operator (kehadiran, tepat waktu, seragam, penampilan) dan Checklist Kebersihan &
 * Perawatan di awal shift. Setelah PDF dikirim ke grup WhatsApp, foto dihapus dari penyimpanan; catatan
 * (bukti pelaporan di kalender) tetap ada.
 */
import type { Photo } from '@/lib/sop'

export type Cek = boolean | null

export const SERAGAM = [
  ['topi', 'Topi'],
  ['kemeja', 'Kemeja'],
  ['celana', 'Celana'],
  ['kaosKaki', 'Ks Kaki'],
  ['sepatu', 'Sepatu'],
  ['bukuSaku', 'BkSaku'],
] as const
export const PENAMPILAN = [
  ['rambut', 'Rambut'],
  ['muka', 'Muka'],
  ['kuku', 'Kuku'],
  ['badan', 'Bbadan'],
  ['mulut', 'Bmulut'],
] as const
export const POMPA = [
  ['nozzle', 'Nozzle'],
  ['badanDispenser', 'Badan dispenser'],
  ['display', 'Display'],
  ['selang', 'Selang Nozzle'],
] as const
export const PULAU = [
  ['lantai', 'Lantai pulau'],
  ['driveWay', 'Drive way'],
  ['laci', 'Laci'],
  ['tiang', 'Tiang kanopi'],
  ['lampu', 'Lampu'],
] as const

export const LABEL_PANJANG: Record<string, string> = {
  kaosKaki: 'Kaos kaki',
  bukuSaku: 'Buku saku',
  badan: 'Bau badan',
  mulut: 'Bau mulut',
}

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
  /** Keterangan checklist kebersihan. */
  ketBersih: string
}

export interface BriefingData {
  no: string
  dipimpin: string
  dicatat: string
  peserta: PesertaBriefing[]
  materi: string
  /** Element Pertamina Way yang dibahas. */
  pertaminaWay: string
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

export const semuaCek = [...SERAGAM, ...PENAMPILAN, ...POMPA, ...PULAU].map(([k]) => k)
export const cekKosong = (): Record<string, Cek> => Object.fromEntries(semuaCek.map((k) => [k, null]))

/** Status kalender: sudah dikirim ke WA, tersimpan (belum dikirim), atau belum ada. */
export type StatusBriefing = 'terkirim' | 'tersimpan' | 'belum'
export const statusBriefing = (d: BriefingData | undefined): StatusBriefing => (!d ? 'belum' : d.terkirimAt ? 'terkirim' : 'tersimpan')

/** Pesan isian yang belum lengkap (kosong = siap dibuat PDF). */
export function kurangBriefing(d: BriefingData, adaFoto: boolean) {
  const out: string[] = []
  if (!d.dipimpin.trim()) out.push('nama pemimpin briefing')
  if (!d.dicatat.trim()) out.push('nama pencatat')
  if (!d.peserta.some((p) => p.paraf)) out.push('paraf peserta (minimal satu)')
  if (!d.materi.trim()) out.push('ringkasan materi briefing')
  if (!adaFoto) out.push('foto briefing')
  const belum = d.operator.filter((o) => o.hadir === null || (o.hadir && [o.tepat, ...semuaCek.map((k) => o.cek[k])].some((v) => v === null)))
  if (belum.length) out.push(`checklist operator: ${belum.map((o) => o.nama).join(', ')}`)
  return out
}

/** Ringkasan untuk teks WhatsApp. */
export function teksWaBriefing(d: BriefingData, info: { spbu: string; tanggal: string; shift: string }) {
  const hadir = d.operator.filter((o) => o.hadir)
  const telat = hadir.filter((o) => o.tepat === false)
  const tidakSesuai = hadir.filter((o) => semuaCek.some((k) => o.cek[k] === false))
  const L = [
    '*BRIEFING PERGANTIAN SHIFT*',
    info.spbu,
    `📅 ${info.tanggal} · ${info.shift}`,
    `No. ${d.no}`,
    `Dipimpin: ${d.dipimpin} · Dicatat: ${d.dicatat}`,
    `Peserta: ${d.peserta.filter((p) => p.paraf).length} orang`,
  ]
  if (d.operator.length) L.push(`Operator hadir ${hadir.length}/${d.operator.length}${telat.length ? ` · terlambat: ${telat.map((o) => o.nama).join(', ')}` : ''}`)
  if (tidakSesuai.length) L.push(`Belum sesuai standar: ${tidakSesuai.map((o) => o.nama).join(', ')}`)
  if (d.pertaminaWay.trim()) L.push(`Pertamina Way: ${d.pertaminaWay.trim()}`)
  L.push('', '*Materi:*', d.materi.trim())
  return L.join('\n')
}
