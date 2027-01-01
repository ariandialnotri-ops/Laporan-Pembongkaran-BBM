import type { TtdUji } from '@/lib/takar'

/** Isi form tanda tangan uji (belum ada waktu tanda tangan). */
export interface TtdUjiForm {
  petugasImg: string
  securityNama: string
  securityImg: string
}

export const ttdUjiAwal = (namaSecurity = ''): TtdUjiForm => ({ petugasImg: '', securityNama: namaSecurity, securityImg: '' })

/** Pesan kesalahan bila tanda tangan belum lengkap; null bila lengkap. */
export function cekTtdUji(t: TtdUjiForm): string | null {
  if (!t.petugasImg) return 'Tanda tangan petugas uji wajib.'
  if (!t.securityNama.trim()) return 'Isi nama security SPBU yang menyaksikan pengembalian minyak.'
  if (!t.securityImg) return 'Tanda tangan security SPBU wajib (saksi pengembalian minyak ke tangki).'
  return null
}

export function simpanTtdUji(t: TtdUjiForm, petugas: string): TtdUji {
  const at = new Date().toISOString()
  return {
    petugas: { nama: petugas.trim(), img: t.petugasImg, at },
    security: { nama: t.securityNama.trim(), img: t.securityImg, at },
  }
}
