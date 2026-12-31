import { useState } from 'react'
import type { FotoLokal } from '@/components/bongkaran/foto-lokal'
import { compressImage, genId } from '@/lib/image'

/** Batas foto per bagian di form petty cash. */
export const MAKS_FOTO_PETTY = 6

/** Daftar foto satu bagian form (kamera/galeri, maks. `maks`). Foto yang gagal dibaca dilewati dan dilaporkan. */
export function useFotoList(onPesan: (pesan: string | null) => void, maks = MAKS_FOTO_PETTY) {
  const [fotos, setFotos] = useState<FotoLokal[]>([])
  const [busy, setBusy] = useState(false)
  const tambah = async (files: File[]) => {
    const dipakai = files.slice(0, maks - fotos.length)
    const baru: FotoLokal[] = []
    let gagal = 0
    setBusy(true)
    for (const f of dipakai) {
      try {
        const blob = await compressImage(f)
        baru.push({ id: genId('f'), blob, url: URL.createObjectURL(blob) })
      } catch {
        gagal++
      }
    }
    setFotos((x) => [...x, ...baru])
    setBusy(false)
    const lebih = files.length - dipakai.length
    onPesan(
      [gagal && `${gagal} foto tidak dapat dibaca. Pilih foto JPG/PNG lain atau ambil ulang dengan kamera.`, lebih > 0 && `Maksimal ${maks} foto; ${lebih} foto terakhir tidak ditambahkan.`].filter(Boolean).join(' ') || null,
    )
  }
  const hapus = (id: string) => {
    const t = fotos.find((f) => f.id === id)
    if (t) URL.revokeObjectURL(t.url)
    setFotos((x) => x.filter((f) => f.id !== id))
  }
  return { fotos, busy, tambah, hapus }
}
