import { useState } from 'react'
import { addDays, todayIso } from '@/lib/date'
import { PemilihPeriode } from '@/components/bongkaran/pemilih-periode'

export type DatePreset = 'today' | '7d' | 'month' | 'last' | '30d' | 'all' | 'custom'
export interface DateRange {
  preset: DatePreset
  /** "YYYY-MM-DD"; kosong = tanpa batas. */
  from: string
  to: string
}

const PRESETS: { key: DatePreset; label: string; pendek?: string }[] = [
  { key: 'today', label: 'Hari ini', pendek: '1H' },
  { key: '7d', label: '7 hari terakhir', pendek: '7H' },
  { key: '30d', label: '30 hari terakhir', pendek: '30H' },
  { key: 'month', label: 'Bulan ini', pendek: 'Bulan' },
  { key: 'last', label: 'Bulan lalu' },
  { key: 'all', label: 'Semua', pendek: 'Semua' },
  { key: 'custom', label: 'Pilih tanggal' },
]

export const presetLabel = (p: DatePreset) => PRESETS.find((x) => x.key === p)?.label ?? ''

export function rangeOf(preset: DatePreset, now = new Date()): DateRange {
  const today = todayIso(now)
  if (preset === 'today') return { preset, from: today, to: today }
  if (preset === '7d') return { preset, from: todayIso(addDays(now, -6)), to: today }
  if (preset === 'month') return { preset, from: `${today.slice(0, 8)}01`, to: todayIso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
  if (preset === '30d') return { preset, from: todayIso(addDays(now, -29)), to: today }
  if (preset === 'last') return { preset, from: todayIso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: todayIso(new Date(now.getFullYear(), now.getMonth(), 0)) }
  return { preset, from: '', to: '' }
}

export function inRange(iso: string, r: DateRange) {
  if (!iso) return r.preset === 'all'
  return (!r.from || iso >= r.from) && (!r.to || iso <= r.to)
}

/**
 * Untuk plan & LO: rentang terpilih, ditambah semua plan dengan tanggal kirim
 * setelah hari ini (plan besok dst. selalu tampil, kecuali rentang bebas).
 */
export function inRangeOrUpcoming(iso: string, r: DateRange, now = new Date()) {
  return inRange(iso, r) || (r.preset !== 'custom' && !!iso && iso > todayIso(now))
}

export function useDateRange(initial: DatePreset = 'month') {
  return useState<DateRange>(() => rangeOf(initial))
}

/** Filter tanggal arsip & laporan (bentuk yang sama dengan dashboard). */
export function DateFilter({ value, onChange, label = 'Filter tanggal', id }: { value: DateRange; onChange: (r: DateRange) => void; label?: string; id: string }) {
  return (
    <PemilihPeriode
      id={id}
      label={label}
      dipilih={value.preset === 'custom' ? null : value.preset}
      dari={value.from}
      sampai={value.to}
      opsi={PRESETS.filter((p) => p.key !== 'custom').map((p) => ({ key: p.key, label: p.label, pendek: p.pendek, dari: rangeOf(p.key).from, sampai: rangeOf(p.key).to }))}
      onPilih={(k) => onChange(rangeOf(k))}
      onRentang={(from, to) => onChange({ preset: 'custom', from, to })}
    />
  )
}
