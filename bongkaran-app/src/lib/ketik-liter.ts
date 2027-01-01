import { parseAngka } from '@/lib/format'

/**
 * Angka liter yang diketik: disimpan tanpa titik ribuan ("1255550,25"), ditampilkan bertitik ("1.255.550,25").
 * Titik yang baru diketik di ujung = koma desimal (papan angka HP berbahasa Inggris hanya punya titik).
 */
export function rapikanLiter(mentah: string, tampilLama: string): string {
  const s = mentah.replace(/[^\d.,]/g, '')
  const bulat = (x: string) => x.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  const baruDiUjung = /[.,]$/.test(s) && mentah.length > tampilLama.length
  if (baruDiUjung && !tampilLama.includes(',')) return bulat(s) ? `${bulat(s)},` : ''
  // Tempelan berformat Inggris: 1,255,550.25 atau 1255550.25
  const inggris = s.match(/^(\d{1,3}(?:,\d{3})+|\d{4,})\.(\d{1,2})$/)
  if (inggris) return `${bulat(inggris[1])},${inggris[2]}`
  const k = s.indexOf(',')
  if (k < 0) return bulat(s)
  return bulat(s.slice(0, k)) ? `${bulat(s.slice(0, k))},${s.slice(k + 1).replace(/\D/g, '').slice(0, 2)}` : ''
}

export function tampilLiter(nilai: string): string {
  const [i, d] = nilai.split(',')
  return i.replace(/\B(?=(\d{3})+$)/g, '.') + (d === undefined ? '' : `,${d}`)
}

/** Angka tersimpan (format lama beragam) → bentuk ketikan. */
export function literDariSimpan(s: string): string {
  const v = parseAngka(s)
  return v === null ? '' : (Number.isInteger(v) ? String(v) : v.toFixed(2)).replace('.', ',')
}
