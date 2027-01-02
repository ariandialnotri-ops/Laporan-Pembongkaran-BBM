import { PemilihPeriode } from '@/components/bongkaran/pemilih-periode'
import { addDays, formatTanggalIso, todayIso } from '@/lib/date'
import type { Periode } from '@/lib/kpi'

export type PresetPeriode = '7h' | '30h' | 'bulan' | 'bulanLalu' | '3bulan' | 'custom'
export interface PeriodeDashboard extends Periode {
  preset: PresetPeriode
}

const PRESET: { key: Exclude<PresetPeriode, 'custom'>; label: string; pendek?: string }[] = [
  { key: '7h', label: '7 hari terakhir', pendek: '7H' },
  { key: '30h', label: '30 hari terakhir', pendek: '30H' },
  { key: 'bulan', label: 'Bulan ini', pendek: 'Bulan' },
  { key: 'bulanLalu', label: 'Bulan lalu' },
  { key: '3bulan', label: '3 bulan terakhir', pendek: '3B' },
]

export function periodeDari(preset: Exclude<PresetPeriode, 'custom'>, now = new Date()): PeriodeDashboard {
  const hari = todayIso(now)
  const mundur = (n: number) => todayIso(addDays(now, -n))
  if (preset === '7h') return { preset, dari: mundur(6), sampai: hari }
  if (preset === '30h') return { preset, dari: mundur(29), sampai: hari }
  if (preset === 'bulanLalu') {
    const a = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    return { preset, dari: todayIso(a), sampai: todayIso(new Date(now.getFullYear(), now.getMonth(), 0)) }
  }
  if (preset === '3bulan') return { preset, dari: todayIso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), sampai: hari }
  return { preset, dari: `${hari.slice(0, 8)}01`, sampai: hari }
}

export const labelPeriode = (p: PeriodeDashboard) => (p.preset === 'custom' ? `${formatTanggalIso(p.dari)} – ${formatTanggalIso(p.sampai)}` : (PRESET.find((x) => x.key === p.preset)?.label ?? ''))

/** Filter tanggal dashboard (bentuk yang sama dengan arsip & laporan). */
export function PilihPeriode({ value, onChange, className }: { value: PeriodeDashboard; onChange: (p: PeriodeDashboard) => void; className?: string }) {
  return (
    <PemilihPeriode
      dipilih={value.preset === 'custom' ? null : value.preset}
      dari={value.dari}
      sampai={value.sampai}
      maks={todayIso()}
      opsi={PRESET.map((p) => ({ key: p.key, label: p.label, pendek: p.pendek, dari: periodeDari(p.key).dari, sampai: periodeDari(p.key).sampai }))}
      onPilih={(k) => onChange(periodeDari(k))}
      onRentang={(dari, sampai) => onChange({ preset: 'custom', dari, sampai })}
      className={className}
    />
  )
}

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/**
 * Kelompokkan nilai per tanggal menjadi batang grafik untuk periode: per hari (≤ 31 hari; label nama hari bila
 * ≤ 7 hari) atau per minggu (periode lebih panjang). Periode yang belum terjadi tidak ditampilkan.
 */
/** Grafik per hari sampai 14 hari; lebih panjang per pekan agar batang tetap lebar & terbaca di HP. */
export const HARIAN_MAKS = 14
export const jumlahHari = (p: Periode) => Math.round((Date.parse(`${p.sampai}T00:00:00`) - Date.parse(`${p.dari}T00:00:00`)) / 86400_000) + 1

export function kelompokPeriode(p: Periode, items: { tanggal: string; value: number }[]) {
  const akhir = p.sampai < todayIso() ? p.sampai : todayIso()
  const hari: string[] = []
  for (let t = p.dari; t <= akhir; t = todayIso(addDays(new Date(`${t}T00:00:00`), 1))) hari.push(t)
  const jumlah = new Map<string, number>()
  for (const x of items) if (x.tanggal >= p.dari && x.tanggal <= akhir) jumlah.set(x.tanggal, (jumlah.get(x.tanggal) ?? 0) + x.value)
  const tgl = (t: string) => new Date(`${t}T00:00:00`)
  if (hari.length <= HARIAN_MAKS)
    return hari.map((t) => ({ label: hari.length <= 7 ? HARI[tgl(t).getDay()] : String(Number(t.slice(8))), judul: formatTanggalIso(t), value: jumlah.get(t) ?? 0 }))
  const out: { label: string; judul: string; value: number }[] = []
  for (let i = 0; i < hari.length; i += 7) {
    const blok = hari.slice(i, i + 7)
    const a = tgl(blok[0])
    out.push({ label: `${a.getDate()} ${BLN[a.getMonth()]}`, judul: `${formatTanggalIso(blok[0])} – ${formatTanggalIso(blok[blok.length - 1])}`, value: blok.reduce((n, t) => n + (jumlah.get(t) ?? 0), 0) })
  }
  return out
}

/** Titik waktu yang sama dengan `kelompokPeriode` (per hari ≤ 14 hari, selain itu per pekan), dengan rentang tanggalnya. */
export function titikPeriode(p: Periode) {
  const akhir = p.sampai < todayIso() ? p.sampai : todayIso()
  const hari: string[] = []
  for (let t = p.dari; t <= akhir; t = todayIso(addDays(new Date(`${t}T00:00:00`), 1))) hari.push(t)
  const tgl = (t: string) => new Date(`${t}T00:00:00`)
  if (hari.length <= HARIAN_MAKS) return hari.map((t) => ({ dari: t, sampai: t, label: hari.length <= 7 ? HARI[tgl(t).getDay()] : String(Number(t.slice(8))), judul: formatTanggalIso(t) }))
  const out: { dari: string; sampai: string; label: string; judul: string }[] = []
  for (let i = 0; i < hari.length; i += 7) {
    const blok = hari.slice(i, i + 7)
    const a = tgl(blok[0])
    out.push({ dari: blok[0], sampai: blok[blok.length - 1], label: `${a.getDate()} ${BLN[a.getMonth()]}`, judul: `${formatTanggalIso(blok[0])} – ${formatTanggalIso(blok[blok.length - 1])}` })
  }
  return out
}
