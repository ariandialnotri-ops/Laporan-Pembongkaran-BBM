import { useState, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { GlassCard } from '@/components/ui/glass-card'
import type { TingkatInsiden } from '@/lib/insiden'
import { cn } from '@/lib/utils'

/**
 * Potongan UI form pelaporan (lapor kejadian, stop penyaluran): bagian bernomor dengan judul berupa
 * pertanyaan, label kalimat biasa (bukan huruf kapital), pilihan cepat berupa chip, dan tingkat risiko
 * berwarna. Hanya tampilan; validasi & penyimpanan tetap di halaman.
 */

export function Bagian({ no, judul, sub, children, className }: { no: number; judul: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <GlassCard level={2} className={cn('flex flex-col gap-space-md p-space-md', className)}>
      <div className="flex items-start gap-space-sm">
        <span aria-hidden="true" className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-on-surface text-body-sm font-bold text-surface">
          {no}
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-body-lg font-bold leading-tight text-on-surface">{judul}</h2>
          {sub && <p className="text-body-sm text-on-surface-variant">{sub}</p>}
        </div>
      </div>
      {children}
    </GlassCard>
  )
}

/** Label kalimat biasa; isian opsional diberi keterangan abu, isian wajib tanpa tanda tambahan. */
export function Tanya({ label, htmlFor, opsional, hint, children, className }: { label: string; htmlFor?: string; opsional?: boolean; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-body-md font-semibold normal-case tracking-normal text-on-surface">
        {label}
        {opsional && <span className="font-normal text-on-surface-variant"> (opsional)</span>}
      </Label>
      {children}
      {hint ? <span className="text-body-sm text-on-surface-variant">{hint}</span> : null}
    </div>
  )
}

/** Pilihan tunggal berupa chip yang langsung terlihat semua (lebih cepat dari dropdown di HP). */
export function PilihChip({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-space-xs">
      {options.map((o) => {
        const aktif = value === o
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={aktif}
            onClick={() => onChange(o)}
            className={cn(
              'min-h-11 rounded-full px-4 text-body-sm font-semibold ring-1 transition-colors duration-150 active:scale-[0.97]',
              aktif ? 'bg-primary text-on-primary ring-primary' : 'bg-surface-container-lowest text-on-surface ring-outline-variant',
            )}
          >
            {o}
          </button>
        )
      })}
    </div>
  )
}

const RISIKO: { value: TingkatInsiden; label: string; titik: string; aktif: string }[] = [
  { value: 'rendah', label: 'Rendah', titik: 'bg-emerald-500', aktif: 'bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500' },
  { value: 'sedang', label: 'Sedang', titik: 'bg-amber-500', aktif: 'bg-amber-50 text-amber-900 ring-2 ring-amber-500' },
  { value: 'tinggi', label: 'Tinggi', titik: 'bg-error', aktif: 'bg-error-container text-on-error-container ring-2 ring-error' },
]

/** Tingkat risiko: tiga tombol berwarna (hijau / kuning / merah), warna selalu disertai teks. */
export function PilihRisiko({ value, onChange }: { value: TingkatInsiden; onChange: (v: TingkatInsiden) => void }) {
  return (
    <div role="radiogroup" aria-label="Tingkat risiko" className="grid grid-cols-3 gap-space-xs">
      {RISIKO.map((r) => {
        const aktif = value === r.value
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={aktif}
            onClick={() => onChange(r.value)}
            className={cn(
              'flex min-h-12 items-center justify-center gap-2 rounded-md text-body-md font-semibold transition-colors duration-150 active:scale-[0.97]',
              aktif ? r.aktif : 'bg-surface-container-lowest text-on-surface-variant ring-1 ring-outline-variant',
            )}
          >
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', r.titik)} />
            {r.label}
          </button>
        )
      })}
    </div>
  )
}

/** Nama pelapor: tampil ringkas bila sudah terisi dari akun; bisa diubah bila perlu. */
export function Pelapor({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [ubah, setUbah] = useState(() => !value.trim())
  if (ubah)
    return (
      <Tanya label="Nama pelapor" htmlFor={id}>
        <Input id={id} autoComplete="name" value={value} onChange={(e) => onChange(e.target.value)} />
      </Tanya>
    )
  const inisial = value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0]?.toUpperCase())
    .join('')
  return (
    <div className="flex items-center gap-space-sm">
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-body-sm font-bold text-on-primary-fixed">
        {inisial}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-sm text-on-surface-variant">Dilaporkan oleh</span>
        <span className="truncate text-body-md font-semibold text-on-surface">{value}</span>
      </span>
      <button type="button" onClick={() => setUbah(true)} className="min-h-11 rounded-full px-3 text-body-sm font-semibold text-primary active:bg-surface-container-low">
        Ubah
      </button>
    </div>
  )
}

/** Ya / tidak berukuran besar (mis. "Apakah penyaluran BBM berhenti?"). null = belum dijawab. */
export function PilihYaTidak({ value, onChange, label, ya, tidak }: { value: boolean | null; onChange: (v: boolean) => void; label: string; ya: string; tidak: string }) {
  const opsi: { v: boolean; teks: string; aktif: string }[] = [
    { v: false, teks: tidak, aktif: 'bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500' },
    { v: true, teks: ya, aktif: 'bg-error-container text-on-error-container ring-2 ring-error' },
  ]
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-space-xs">
      {opsi.map((o) => {
        const aktif = value === o.v
        return (
          <button
            key={String(o.v)}
            type="button"
            role="radio"
            aria-checked={aktif}
            onClick={() => onChange(o.v)}
            className={cn(
              'min-h-12 rounded-md px-3 text-body-md font-semibold transition-colors duration-150 active:scale-[0.97]',
              aktif ? o.aktif : 'bg-surface-container-lowest text-on-surface ring-1 ring-outline-variant',
            )}
          >
            {o.teks}
          </button>
        )
      })}
    </div>
  )
}
