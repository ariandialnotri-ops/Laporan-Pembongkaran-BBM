/**
 * Personil SPBU & jadwal shift bulanan. Daftar personil disimpan di pengaturan SPBU (settings.personil);
 * jadwal satu catatan per bulan di tabel bbm_jadwal (id "YYYY-MM"): roster[personil][tanggal] = kode.
 * Kode mengikuti format Timeshift (I, II, III, N1, 1a–1i, MS2–MS16, LS1–LS15, O); jamnya diambil dari
 * tabel KODE SHIFT di file yang diunggah, dengan tabel bawaan di bawah sebagai cadangan.
 */
import { currentShift, type Shift } from '@/lib/shift'
import type { Personil, Settings } from '@/lib/sop'

export const JABATAN = ['Pengawas', 'Kepala Shift', 'Operator', 'Kasir', 'Admin / Cashier', 'Security', 'Cleaning Service', 'Teknisi', 'Lainnya']

/** Kode sel jadwal (format Timeshift), mis. "I", "II", "N1", "LS5", "O". */
export type KodeJadwal = string

/** Jam kerja satu kode: "HH:MM". Tanpa jam = tidak bekerja (libur/cuti/izin). */
export interface KodeDef {
  mulai?: string
  selesai?: string
  ket: string
}
export type KodeDefs = Record<string, KodeDef>

const j = (mulai: string, selesai: string, ket?: string): KodeDef => ({ mulai, selesai, ket: ket ?? `${mulai} - ${selesai}` })
/** Tabel KODE SHIFT bawaan (sama dengan format Timeshift). */
export const KODE_BAWAAN: KodeDefs = {
  N1: j('08:00', '16:00', 'Normal office (08.00 - 16.00)'),
  I: j('06:00', '14:00', 'Shift 1 (06.00 - 14.00)'),
  II: j('14:00', '22:00', 'Shift 2 (14.00 - 22.00)'),
  III: j('22:00', '06:00', 'Shift 3 (22.00 - 06.00)'),
  O: { ket: 'Libur' },
  C: { ket: 'Cuti' },
  S: { ket: 'Sakit / izin' },
  '1a': j('05:00', '13:00'),
  '1b': j('06:00', '13:00'),
  '1c': j('06:00', '12:00'),
  '1d': j('07:00', '14:00'),
  '1e': j('07:00', '13:00'),
  '1f': j('07:00', '12:00'),
  '1g': j('07:00', '15:00'),
  '1h': j('07:00', '16:00'),
  '1i': j('08:00', '18:00'),
  MS2: j('09:00', '17:00', 'Middle (09.00 - 17.00)'),
  MS3: j('10:00', '18:00'),
  MS4: j('11:00', '19:00'),
  MS5: j('12:00', '20:00'),
  MS6: j('15:00', '23:00'),
  MS7: j('16:00', '00:00'),
  MS8: j('17:00', '01:00'),
  MS9: j('18:00', '02:00'),
  MS10: j('00:00', '08:00'),
  MS11: j('07:30', '19:00'),
  MS12: j('11:00', '18:00'),
  MS13: j('12:00', '18:00'),
  MS14: j('12:00', '19:00'),
  MS15: j('13:00', '20:00'),
  MS16: j('13:00', '21:00'),
  LS1: j('06:00', '18:00'),
  LS2: j('07:00', '19:00'),
  LS3: j('08:00', '20:00'),
  LS4: j('09:00', '21:00'),
  LS5: j('18:00', '06:00'),
  LS6: j('19:00', '07:00'),
  LS7: j('06:00', '22:00'),
  LS8: j('06:30', '22:30'),
  LS9: j('11:00', '21:00'),
  LS10: j('22:00', '08:00'),
  LS11: j('06:00', '16:00'),
  LS12: j('07:00', '17:00'),
  LS13: j('06:00', '20:00'),
  LS14: j('07:00', '22:00'),
  LS15: j('07:00', '15:00'),
}

/** Kode yang dapat dipilih saat mengubah sel secara manual (urutan ketuk). */
export const KODE_MANUAL: KodeJadwal[] = ['I', 'II', 'III', 'MS2', 'N1', 'O', 'C', 'S']

export interface JadwalData {
  /** roster[personilId][tanggal 1-31] = kode */
  roster: Record<string, Record<string, KodeJadwal>>
  /** Tabel KODE SHIFT dari file yang diunggah. */
  kode?: KodeDefs
  /** Asal jadwal bila diunggah dari Excel. */
  sumber?: { file: string; diunggah: number }
}

export const defKode = (k: string | undefined, defs?: KodeDefs): KodeDef | undefined => (k ? (defs?.[k] ?? KODE_BAWAAN[k]) : undefined)
const keMenit = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
/** Rentang kerja (menit dari 00:00 tanggal jadwal; selesai bisa > 1440 bila lewat tengah malam). */
export function rentangKode(k: string | undefined, defs?: KodeDefs) {
  const d = defKode(k, defs)
  if (!d?.mulai || !d.selesai) return null
  const a = keMenit(d.mulai)
  let b = keMenit(d.selesai)
  if (b <= a) b += 1440
  return { a, b }
}
const jamTitik = (h?: string) => h?.replace(':', '.') ?? ''
const KELAS: [RegExp, string][] = [
  [/^III$/, 'bg-indigo-100 text-indigo-800'],
  [/^II$/, 'bg-amber-100 text-amber-800'],
  [/^(I|1[a-i])$/, 'bg-sky-100 text-sky-800'],
  [/^N/, 'bg-teal-100 text-teal-800'],
  [/^MS/, 'bg-violet-100 text-violet-800'],
  [/^LS/, 'bg-orange-100 text-orange-800'],
  [/^O$/, 'bg-surface-container-high text-on-surface-variant'],
  [/^C$/, 'bg-emerald-100 text-emerald-800'],
  [/^S$/, 'bg-red-100 text-red-800'],
]
/** Label & warna satu kode, mis. "II · 14.00-22.00". */
export function kodeInfo(k: string | undefined, defs?: KodeDefs) {
  if (!k) return undefined
  const d = defKode(k, defs)
  const kelas = KELAS.find(([r]) => r.test(k))?.[1] ?? 'bg-slate-100 text-slate-800'
  const nama = k === 'MS2' ? 'Middle (MS2)' : k
  const label = !d ? `${k} (kode tidak dikenal)` : d.mulai ? `${nama} · ${jamTitik(d.mulai)}-${jamTitik(d.selesai)}` : `${k} · ${d.ket}`
  return { kode: k, label, kelas, kerja: !!d?.mulai }
}

/** Jendela shift operasional (menit dari 00:00 tanggal operasional). */
const JENDELA: Record<Shift, [number, number][]> = { 1: [[360, 840]], 2: [[840, 1320]], 3: [[1320, 1800], [-120, 360]] }
/** Kode jadwal dihitung bertugas pada shift `s` bila jam kerjanya beririsan minimal 4 jam dengan shift itu. */
export function masukShift(k: string | undefined, s: Shift, defs?: KodeDefs) {
  const r = rentangKode(k, defs)
  if (!r) return false
  return JENDELA[s].some(([a, b]) => Math.min(b, r.b) - Math.max(a, r.a) >= 240)
}

/**
 * Ikut briefing pergantian shift `s`: kode jadwal beririsan ≥ 4 jam dengan shift itu dan mulai kerja
 * sebelum 4 jam pertama shift berakhir (mis. security 18:00 tidak ikut briefing shift 2 pukul 13:45,
 * tetapi ikut shift 3; security 06:00 ikut shift 1 dan masih bertugas saat briefing shift 2).
 */
export function ikutBriefing(k: string | undefined, s: Shift, defs?: KodeDefs) {
  const r = rentangKode(k, defs)
  if (!r) return false
  const [a, b] = JENDELA[s][0]
  return Math.min(b, r.b) - Math.max(a, r.a) >= 240 && r.a < a + 240
}

/** Jabatan yang otomatis masuk daftar peserta briefing dari jadwal shift. */
export const JABATAN_BRIEFING = ['Kepala Shift', 'Operator', 'Cleaning Service', 'Security']

/** Peserta briefing otomatis: kepala shift, operator, CS, security yang terjadwal di shift itu. */
export function pesertaBriefing(s: Pick<Settings, 'personil'>, jadwal: JadwalData | null | undefined, tanggal: string, shift: Shift): Personil[] {
  if (!jadwal) return []
  const hari = String(Number(tanggal.slice(8)))
  return (s.personil ?? []).filter((p) => p.aktif && JABATAN_BRIEFING.includes(p.jabatan) && ikutBriefing(jadwal.roster[p.id]?.[hari], shift, jadwal.kode))
}

export const personilAktif = (s: Pick<Settings, 'personil'>) => (s.personil ?? []).filter((p) => p.aktif)
export const personilId = () => `ps_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

/** Personil terjadwal pada shift `shift` tanggal operasional `tanggal`. */
export function bertugas(s: Pick<Settings, 'personil'>, jadwal: JadwalData | null | undefined, tanggal: string, shift: Shift): Personil[] {
  if (!jadwal) return []
  const hari = String(Number(tanggal.slice(8)))
  return (s.personil ?? []).filter((p) => masukShift(jadwal.roster[p.id]?.[hari], shift, jadwal.kode))
}

/** Shift berjalan sekarang & bulan jadwal yang memuatnya. */
export function shiftSekarang(now = new Date()) {
  const k = currentShift(now)
  return { ...k, bulan: k.tanggal.slice(0, 7) }
}
