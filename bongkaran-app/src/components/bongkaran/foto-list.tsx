import type { Photo } from '@/lib/sop'
import { usePhotoSrc } from '@/lib/use-photo-src'

/** Foto tersimpan, ketuk untuk membuka ukuran penuh. */
export function FotoList({ fotos, alt }: { fotos: Photo[]; alt: string }) {
  const srcOf = usePhotoSrc(fotos)
  if (!fotos.length) return null
  return (
    <div className="flex flex-wrap gap-space-xs">
      {fotos.map((p) => {
        const src = srcOf(p)
        return src ? (
          <a key={p.id} href={src} target="_blank" rel="noreferrer">
            <img src={src} alt={alt} className="size-24 rounded-md object-cover" />
          </a>
        ) : (
          <span key={p.id} className="size-24 rounded-md bg-surface-container" />
        )
      })}
    </div>
  )
}
