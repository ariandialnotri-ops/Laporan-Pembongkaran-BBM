import { FotoRingkas } from '@/components/bongkaran/form-ringkas'

/** Foto yang sudah diambil tetapi belum dikirim: disimpan di perangkat, diunggah saat form dikirim. */
export type FotoLokal = { id: string; blob: Blob; url: string }

/** Slot foto wajib dengan pratinjau; foto belum diunggah sampai form dikirim. */
export function FotoWajib({
  label,
  hint,
  fotos,
  busy,
  disabled,
  onAdd,
  onRemove,
  wajib = true,
  kamera = true,
  maks,
}: {
  /** false = opsional (label tanpa "wajib"). */
  wajib?: boolean
  /** true = hanya kamera belakang (bukti di tempat); false = tombol Kamera dan Galeri terpisah. */
  kamera?: boolean
  /** Batas jumlah foto; tombol tambah disembunyikan bila tercapai. */
  maks?: number
  label: string
  hint: string
  fotos: FotoLokal[]
  busy: boolean
  disabled: boolean
  onAdd: (files: File[]) => void
  onRemove: (id: string) => void
}) {
  return <FotoRingkas label={label} hint={hint} fotos={fotos} busy={busy} disabled={disabled} wajib={wajib} galeri={!kamera} banyak maks={maks} onAdd={onAdd} onRemove={onRemove} />
}

