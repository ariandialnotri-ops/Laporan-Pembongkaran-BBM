import { useId } from 'react'
import { Camera, LoaderCircle, Smartphone, X } from 'lucide-react'
import { Pill } from '@/components/ui/pill'
import type { Photo } from '@/lib/sop'
import { cn } from '@/lib/utils'

/**
 * Slot foto evidence untuk satu item SOP: bisa lebih dari satu foto,
 * `capture` membuka kamera belakang di HP.
 */
export function PhotoSlot({
  label,
  photos,
  required = true,
  busy = false,
  disabled = false,
  srcOf,
  onAdd,
  onRemove,
  onBeforePick,
  sembunyiJudul = false,
}: {
  label: string
  photos: Photo[]
  required?: boolean
  busy?: boolean
  disabled?: boolean
  srcOf: (p: Photo) => string | undefined
  onAdd: (files: File[]) => void
  onRemove: (index: number) => void
  /** Dipanggil tepat sebelum kamera/galeri terbuka: saat itu halaman bisa dimatikan oleh sistem. */
  onBeforePick?: () => void
  /** Judul & penanda wajib hanya untuk pembaca layar (judul sudah ditampilkan oleh bagian form). */
  sembunyiJudul?: boolean
}) {
  const id = useId()
  const done = photos.length > 0
  return (
    <div className="flex flex-col gap-space-xs">
      <div className={cn('flex items-center justify-between gap-2', sembunyiJudul && 'sr-only')}>
        <span id={`${id}-label`} className="text-tag uppercase text-on-surface-variant">
          {label}
        </span>
        {required ? <Pill tone={done ? 'primary' : 'neutral'}>{done ? `${photos.length} foto` : 'Wajib'}</Pill> : <Pill>Opsional</Pill>}
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-4 gap-space-xs sm:grid-cols-5">
          {photos.map((p, i) => {
            const src = srcOf(p)
            return (
              <div key={p.id} className="glass-1 relative aspect-[3/4] overflow-hidden rounded-md">
                {src ? (
                  <img src={src} alt={`${label} ${i + 1}`} loading="lazy" decoding="async" className="size-full object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center text-on-surface-variant">
                    <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
                  </span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => onRemove(i)}
                    aria-label={`Hapus foto ${i + 1} ${label}`}
                    className="glass-3 absolute right-1 top-1 flex size-8 items-center justify-center rounded-full text-on-surface touch-44"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {!disabled && !done && (
        <span className="flex items-center gap-space-xs rounded-md bg-sky-50 px-space-sm py-1.5 text-xs font-medium text-sky-900">
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-sky-700 shadow-sm">
            <Smartphone className="hp-tegak size-4" />
          </span>
          Pegang HP tegak (vertikal) dan pastikan objek & angka terbaca jelas.
        </span>
      )}

      {!disabled && (
        <label
          htmlFor={id}
          className={cn(
            'inset-field flex cursor-pointer items-center justify-center gap-space-sm rounded-lg border-[1.5px] border-dashed border-outline-variant transition-colors duration-200 hover:border-primary focus-within:ring-2 focus-within:ring-primary/40',
            done ? 'h-14' : 'h-24 flex-col',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-surface-container-lowest text-primary shadow-sm">
            {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <Camera aria-hidden="true" className="size-5" />}
          </span>
          <span className="text-body-sm font-semibold text-on-surface-variant">
            {busy ? 'Memproses foto…' : done ? 'Tambah foto' : 'Ambil / Unggah Foto'}
          </span>
          <input
            id={id}
            aria-labelledby={`${id}-label`}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onClick={onBeforePick}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              if (files.length) onAdd(files)
              e.target.value = ''
            }}
          />
        </label>
      )}
    </div>
  )
}
