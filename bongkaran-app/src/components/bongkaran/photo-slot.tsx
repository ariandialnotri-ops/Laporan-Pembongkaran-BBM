import { useId } from 'react'
import { Camera, LoaderCircle, X } from 'lucide-react'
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
        <span id={`${id}-label`} className="text-body-md font-semibold text-on-surface">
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

      {!disabled && (
        <label
          htmlFor={id}
          className={cn(
            'flex min-h-14 cursor-pointer items-center justify-between gap-space-sm rounded-md border-[1.5px] p-space-sm focus-within:ring-2 focus-within:ring-primary',
            done ? 'border-emerald-300 bg-emerald-50' : 'border-dashed border-outline-variant bg-surface-container-lowest',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <span className="min-w-0 flex-1 text-body-sm text-on-surface-variant">{done ? `${photos.length} foto tersimpan` : 'Pegang HP tegak. Objek dan angka harus terbaca jelas.'}</span>
          <span className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full glass-1 px-4 text-body-md font-semibold text-primary">
            {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <Camera aria-hidden="true" className="size-5" />}
            {busy ? 'Memproses' : done ? 'Tambah' : 'Foto'}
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
