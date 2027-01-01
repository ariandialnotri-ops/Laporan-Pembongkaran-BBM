import { useId } from 'react'
import { ILUSTRASI, ILUSTRASI_DEFS, type NamaIlustrasi } from './ilustrasi-data'
import { cn } from '@/lib/utils'

export type { NamaIlustrasi }

/**
 * Ikon menu bergaya ilustrasi 3D: objek bergradien di atas tile abu, lencana navy di pojok.
 * Id gradien diberi awalan unik per ikon agar beberapa ikon di satu halaman tidak saling bentrok.
 * Isi SVG adalah konstanta milik aplikasi (bukan masukan pengguna).
 */
export function IkonIlustrasi({ nama, className }: { nama: NamaIlustrasi; className?: string }) {
  const p = `il${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const isi = (ILUSTRASI_DEFS + ILUSTRASI[nama]).replace(/id="(\w+)"/g, `id="${p}$1"`).replace(/url\(#(\w+)\)/g, `url(#${p}$1)`)
  return <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className={cn('size-14 shrink-0', className)} dangerouslySetInnerHTML={{ __html: isi }} />
}
