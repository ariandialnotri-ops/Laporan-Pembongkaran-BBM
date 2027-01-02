import { useRef, useState, type ReactNode } from 'react'
import { Camera, Check, Images, LoaderCircle, X } from 'lucide-react'
import type { FotoLokal } from '@/components/bongkaran/foto-lokal'
import { Input } from '@/components/ui/input'
import { kelasPilihan } from '@/lib/gaya-pilihan'
import { cn } from '@/lib/utils'

/** Bagian form ringkas (DESIGN.md "10 aturan UX"): satu kelompok isian dengan judul. */
export function Kelompok({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section aria-label={judul} className="flex flex-col gap-space-sm border-b border-outline-variant/50 pb-space-md last:border-0 last:pb-0">
      <h3 className="text-body-lg font-bold text-on-surface">{judul}</h3>
      {children}
    </section>
  )
}

/** Keterangan tersimpan di dalam halaman, tanpa pop-up yang harus ditutup. */
export function Tersimpan({ teks }: { teks: string | null }) {
  return (
    <div role="status">
      {teks && (
        <span className="flex items-center gap-1.5 rounded-md bg-emerald-50 px-space-sm py-2.5 text-body-md font-semibold text-emerald-900">
          <Check aria-hidden="true" className="size-4 shrink-0" />
          {teks}
        </span>
      )}
    </div>
  )
}

/** Label 14 px + kolom. */
export function Kolom({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-body-md font-semibold text-on-surface">
        {label}
      </label>
      {children}
    </div>
  )
}

/** Pilihan yang cukup diketuk (pengganti dropdown untuk pilihan sedikit). */
export function PilihanKetuk<T extends string>({ label, value, opsi, onChange }: { label: string; value: T | undefined; opsi: { value: T; label: string; selesai?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-space-xs">
      {opsi.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={kelasPilihan(o.value === value)}
        >
          {o.label}
          {o.selesai && <Check aria-label="selesai" className="size-4 text-emerald-800" />}
        </button>
      ))}
    </div>
  )
}

/** Data yang sudah diketahui aplikasi; nama petugas masih dapat diubah bila HP dipakai bergantian. */
export function DiisiOtomatis({ teks, id, label, nama, onNama, disabled }: { teks: string; id: string; label: string; nama: string; onNama: (v: string) => void; disabled?: boolean }) {
  const [ubah, setUbah] = useState(!nama.trim())
  return (
    <div className="flex flex-col gap-space-xs">
      <div className="flex items-center justify-between gap-space-sm">
        <span className="min-w-0 text-body-md text-on-surface-variant">
          <b className="block text-on-surface">Diisi otomatis</b>
          {teks}
          {nama.trim() && !ubah ? `, ${nama.trim()}` : ''}
        </span>
        {!ubah && !disabled && (
          <button type="button" className="min-h-11 shrink-0 px-1 text-body-md font-semibold text-primary" onClick={() => setUbah(true)}>
            Ubah nama
          </button>
        )}
      </div>
      {ubah && (
        <Kolom label={label} htmlFor={id}>
          <Input id={id} autoComplete="off" disabled={disabled} value={nama} onChange={(e) => onNama(e.target.value)} />
        </Kolom>
      )}
    </div>
  )
}

/** Foto dalam satu kotak: keterangan, tombol kamera (dan galeri bila diizinkan), pratinjau, dan hapus. */
export function FotoRingkas({ label, hint, fotos, busy, disabled, banyak, galeri, wajib = true, maks, onAdd, onRemove }: { label: string; hint?: string; fotos: FotoLokal[]; busy: boolean; disabled?: boolean; /** Boleh lebih dari satu foto. */ banyak?: boolean; /** Boleh juga dari galeri. */ galeri?: boolean; wajib?: boolean; maks?: number; onAdd: (f: File[]) => void; onRemove: (id: string) => void }) {
  const kamera = useRef<HTMLInputElement>(null)
  const pustaka = useRef<HTMLInputElement>(null)
  const ada = fotos.length > 0
  const penuh = maks !== undefined && fotos.length >= maks
  const kata = ada ? (banyak ? 'Tambah foto' : 'Ganti foto') : 'Ambil foto'
  const tombol = galeri ? [{ dariGaleri: false, Ikon: Camera, teks: 'Kamera', aria: 'Kamera' }, { dariGaleri: true, Ikon: Images, teks: 'Galeri', aria: 'Galeri' }] : [{ dariGaleri: false, Ikon: Camera, teks: ada ? (banyak ? 'Tambah' : 'Ganti') : 'Foto', aria: kata }]
  return (
    <div className={cn('flex flex-col gap-space-sm rounded-md border-[1.5px] p-space-sm', ada ? 'border-emerald-300 bg-emerald-50' : 'border-dashed border-outline-variant bg-surface-container-lowest')}>
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <span className="flex min-w-40 flex-1 flex-col">
          <span className={cn('flex items-center gap-1 text-body-md font-semibold', ada ? 'text-emerald-900' : 'text-on-surface')}>
            {ada && <Check aria-hidden="true" className="size-4 shrink-0" />}
            {label}
            {!wajib && <span className="font-normal text-on-surface-variant"> (opsional)</span>}
          </span>
          {penuh ? <span className="text-body-sm text-on-surface-variant">Sudah {maks} foto. Hapus satu untuk mengganti.</span> : !ada && hint && <span className="text-body-sm text-on-surface-variant">{hint}</span>}
        </span>
        {!penuh && (
          <span className="flex shrink-0 gap-space-xs">
            {tombol.map(({ dariGaleri, Ikon, teks, aria }, i) => (
              <button key={teks} type="button" aria-label={`${aria}: ${label}`} disabled={busy || disabled} onClick={() => (dariGaleri ? pustaka : kamera).current?.click()} className="flex min-h-11 items-center gap-1.5 rounded-full glass-1 px-4 text-body-md font-semibold text-primary disabled:opacity-50">
                {busy && i === 0 ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <Ikon aria-hidden="true" className="size-5" />}
                {teks}
              </button>
            ))}
          </span>
        )}
      </div>
      {ada && (
        <div className="flex flex-wrap gap-space-sm pt-1">
          {fotos.map((f) => (
            <span key={f.id} className="relative">
              <img src={f.url} alt={label} className="size-20 rounded-md bg-black object-cover" />
              <button type="button" aria-label={`Hapus foto ${label}`} disabled={disabled} onClick={() => onRemove(f.id)} className="absolute -right-2 -top-2 flex size-9 items-center justify-center rounded-full bg-on-surface text-white">
                <X aria-hidden="true" className="size-4" />
              </button>
            </span>
          ))}
        </div>
      )}
      {tombol.map(({ dariGaleri }) => (
        <input
          key={String(dariGaleri)}
          ref={dariGaleri ? pustaka : kamera}
          type="file"
          accept="image/*"
          capture={dariGaleri ? undefined : 'environment'}
          multiple={banyak}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) onAdd(files)
          }}
        />
      ))}
    </div>
  )
}

/** Satu tombol utama form, menempel di bawah layar di atas menu. */
export function BilahAksi({ catatan, children }: { catatan?: ReactNode; children: ReactNode }) {
  return (
    <div className="glass-3 sticky bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-20 flex flex-col gap-1.5 rounded-[26px] p-space-sm lg:bottom-4">
      {catatan && <span className="text-body-md text-on-surface-variant">{catatan}</span>}
      {children}
    </div>
  )
}
