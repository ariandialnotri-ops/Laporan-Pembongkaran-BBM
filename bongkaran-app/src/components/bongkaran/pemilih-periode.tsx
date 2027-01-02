import { useState } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { formatTanggalIso } from '@/lib/date'
import { kelasPil, kelasPilihan } from '@/lib/gaya-pilihan'
import { cn } from '@/lib/utils'

/** Rentang ringkas: "1 – 23 Okt 2026" bila sebulan, tahun ditulis sekali bila sama. */
export function RentangRingkas({ dari, sampai }: { dari: string; sampai: string }) {
  if (!dari && !sampai) return <>Semua tanggal</>
  if (!dari || !sampai) return <>{dari ? `Sejak ${formatTanggalIso(dari)}` : `Sampai ${formatTanggalIso(sampai)}`}</>
  if (dari === sampai) return <>{formatTanggalIso(dari)}</>
  const a = formatTanggalIso(dari).split(' ')
  const b = formatTanggalIso(sampai).split(' ')
  return <>{a[2] !== b[2] ? `${a.join(' ')} – ${b.join(' ')}` : a[1] === b[1] ? `${a[0]} – ${b.join(' ')}` : `${a[0]} ${a[1]} – ${b.join(' ')}`}</>
}

export interface OpsiPeriode<K extends string> {
  key: K
  label: string
  /** Teks pil (mis. "7H"). Tanpa ini opsi hanya ada di lembar kalender. */
  pendek?: string
  dari: string
  sampai: string
}

/**
 * Filter rentang tanggal satu baris: pil 7H, 30H, … langsung berlaku; ikon kalender membuka semua pilihan dan
 * tanggal sendiri. Rentang yang sedang tampil ditulis di bawahnya.
 */
export function PemilihPeriode<K extends string>({ id, label = 'Filter tanggal', dipilih, dari, sampai, opsi, maks, onPilih, onRentang, className }: { id?: string; label?: string; /** Kunci opsi aktif; null = tanggal sendiri. */ dipilih: K | null; dari: string; sampai: string; opsi: OpsiPeriode<K>[]; maks?: string; onPilih: (k: K) => void; onRentang: (dari: string, sampai: string) => void; className?: string }) {
  const [buka, setBuka] = useState(false)
  const [a, setA] = useState(dari)
  const [b, setB] = useState(sampai)
  const nama = opsi.find((o) => o.key === dipilih)?.label ?? 'Tanggal sendiri'
  return (
    <>
      <div className={cn('flex flex-col gap-1.5', className)}>
        <div role="radiogroup" aria-label={label} className="flex items-center gap-1.5">
          {opsi
            .filter((o) => o.pendek)
            .map((o) => (
              <button key={o.key} type="button" role="radio" aria-checked={o.key === dipilih} aria-label={o.label} onClick={() => onPilih(o.key)} className={cn(kelasPil(o.key === dipilih), 'min-w-0 flex-1 px-1.5')}>
                {o.pendek}
              </button>
            ))}
          <button type="button" aria-haspopup="dialog" aria-expanded={buka} aria-label={`${label}: ${nama}. Pilih tanggal`} onClick={() => (setA(dari), setB(sampai), setBuka(true))} className={cn(kelasPil(!opsi.some((o) => o.pendek && o.key === dipilih)), 'w-11 shrink-0 px-0')}>
            <CalendarDays aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
        <span className="tabular px-1 text-xs text-on-surface-variant" aria-live="polite">
          {nama === 'Semua' ? 'Semua tanggal' : <>{nama} · <RentangRingkas dari={dari} sampai={sampai} /></>}
        </span>
      </div>
      <Sheet open={buka} onOpenChange={setBuka} title="Pilih tanggal">
        <div className="flex flex-col gap-space-md pb-space-md">
          <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-space-xs">
            {opsi.map((o) => (
              <button key={o.key} type="button" role="radio" aria-checked={o.key === dipilih} onClick={() => (onPilih(o.key), setBuka(false))} className={cn(kelasPilihan(o.key === dipilih), 'min-h-16 justify-between text-left')}>
                <span className="flex min-w-0 flex-col">
                  {o.label}
                  <span className="tabular text-xs font-normal text-on-surface-variant">
                    <RentangRingkas dari={o.dari} sampai={o.sampai} />
                  </span>
                </span>
                {o.key === dipilih && <Check aria-hidden="true" className="size-5 shrink-0" />}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-space-sm border-t border-outline-variant/50 pt-space-md">
            <span className="text-body-md font-semibold text-on-surface">Tanggal sendiri</span>
            <div className="grid grid-cols-2 gap-space-sm">
              <Input id={id && `${id}-from`} type="date" aria-label="Dari tanggal" max={b || maks} value={a} onChange={(e) => setA(e.target.value)} />
              <Input id={id && `${id}-to`} type="date" aria-label="Sampai tanggal" min={a || undefined} max={maks} value={b} onChange={(e) => setB(e.target.value)} />
            </div>
            <Button size="lg" disabled={!a || !b || a > b} onClick={() => (onRentang(a, b), setBuka(false))}>
              Tampilkan
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  )
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const geser = (b: string, n: number) => {
  const d = new Date(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Filter bulan ("YYYY-MM"): mundur/maju satu ketukan, atau pilih bulan & tahun dari lembar bawah. */
export function PemilihBulan({ id, value, max, onChange, label = 'Bulan', className }: { id?: string; value: string; max?: string; onChange: (b: string) => void; label?: string; className?: string }) {
  const [buka, setBuka] = useState(false)
  const [tahun, setTahun] = useState(Number(value.slice(0, 4)))
  const teks = `${BULAN[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`
  const panah = 'flex size-11 shrink-0 items-center justify-center text-primary disabled:opacity-30'
  return (
    <>
      <div role="group" aria-label={label} className={cn('glass-1 flex h-11 items-center rounded-full', className)}>
        <button type="button" aria-label="Bulan sebelumnya" className={panah} onClick={() => onChange(geser(value, -1))}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button id={id} type="button" aria-haspopup="dialog" aria-expanded={buka} aria-label={`${label}: ${teks}. Ubah`} className="flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 text-body-md font-bold text-on-surface" onClick={() => (setTahun(Number(value.slice(0, 4))), setBuka(true))}>
          <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="truncate">{teks}</span>
        </button>
        <button type="button" aria-label="Bulan berikutnya" className={panah} disabled={!!max && value >= max} onClick={() => onChange(geser(value, 1))}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <Sheet open={buka} onOpenChange={setBuka} title="Pilih bulan">
        <div className="flex flex-col gap-space-sm pb-space-md">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Tahun sebelumnya" className={panah} onClick={() => setTahun(tahun - 1)}>
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <span className="tabular text-headline-md font-bold text-on-surface">{tahun}</span>
            <button type="button" aria-label="Tahun berikutnya" className={panah} disabled={!!max && tahun >= Number(max.slice(0, 4))} onClick={() => setTahun(tahun + 1)}>
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-space-xs">
            {BULAN.map((n, i) => {
              const b = `${tahun}-${String(i + 1).padStart(2, '0')}`
              return (
                <button key={n} type="button" role="radio" aria-checked={b === value} disabled={!!max && b > max} onClick={() => (onChange(b), setBuka(false))} className={cn(kelasPilihan(b === value), 'min-h-12 px-1 disabled:opacity-35')}>
                  {n}
                </button>
              )
            })}
          </div>
        </div>
      </Sheet>
    </>
  )
}
