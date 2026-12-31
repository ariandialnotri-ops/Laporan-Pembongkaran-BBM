/**
 * Verifikasi isian sebelum disimpan, untuk mencegah salah ketik dan isian asal-asalan.
 * - tolak : angka tidak mungkin untuk produk itu (tidak bisa disimpan sampai diperbaiki).
 * - cek   : angka mungkin benar tetapi janggal; petugas wajib mengukur ulang & menulis penjelasan.
 * Setiap hasil disimpan bersama PIC input = akun yang sedang masuk (bukan nama yang diketik).
 */
import { density15, normalizeDensity } from '@/lib/density'
import { parseAngka } from '@/lib/format'

/** Penanggung jawab isian: akun yang menyimpan. */
export interface Pic {
  id: string | null
  nama: string
  peran: string
  at: string
}

export interface Verifikasi {
  /** Hal janggal yang diperingatkan saat menyimpan. */
  peringatan: string[]
  penjelasan: string
}

export interface HasilCek {
  tolak: string[]
  cek: string[]
}

/** Batas wajar suhu BBM (°C) dan density 15 °C per golongan: lebar, hanya menangkap salah ketik / tertukar produk. */
export const SUHU_WAJAR: [number, number] = [15, 45]
const GASOIL = /solar|dex/i
export const rentangDensity = (produk: string): [number, number] => (GASOIL.test(produk) ? [0.8, 0.89] : [0.7, 0.79])

const koma = (n: number, d = 4) => n.toFixed(d).replace('.', ',')

/** Density & suhu di luar batas wajar produk; kosong bila wajar atau belum lengkap. */
export function tidakWajar(produk: string, densityObs: string, suhu: string, sebutan = ''): string[] {
  const out: string[] = []
  const s = parseAngka(suhu)
  const ket = sebutan ? ` ${sebutan}` : ''
  if (s !== null && (s < SUHU_WAJAR[0] || s > SUHU_WAJAR[1])) out.push(`Suhu${ket} ${koma(s, 1)} °C tidak wajar (${SUHU_WAJAR[0]} sampai ${SUHU_WAJAR[1]} °C). Periksa termometer atau ketikan.`)
  const d = density15(densityObs, suhu)?.value ?? normalizeDensity(densityObs)
  const [a, b] = rentangDensity(produk)
  if (produk && d !== null && (d < a || d > b)) out.push(`Density${ket} ${koma(d)} tidak wajar untuk ${produk} (${koma(a, 2)} sampai ${koma(b, 2)}). Periksa ketikan atau produk yang diuji.`)
  return out
}

export interface PembandingDensity {
  label: string
  /** Density 15 °C acuan. */
  d15?: number | null
  densityObs?: string | null
  suhu?: string | null
}

/** Periksa satu pengukuran density terhadap acuan (toleransi) dan angka lain yang tidak boleh sama persis. */
export function cekDensity(x: { produk: string; densityObs: string; suhu: string; toleransi: number; acuan: PembandingDensity[]; kembar?: PembandingDensity[] }): HasilCek {
  const cek: string[] = []
  const d15 = density15(x.densityObs, x.suhu)?.value ?? null
  for (const a of x.acuan) {
    if (d15 === null || a.d15 === null || a.d15 === undefined) continue
    const s = Math.round((d15 - a.d15) * 10000) / 10000
    if (Math.abs(s) > x.toleransi + 1e-9) cek.push(`Density 15 °C ${koma(d15)} berbeda ${s > 0 ? '+' : '-'}${koma(Math.abs(s))} dari ${a.label} (${koma(a.d15)}), melebihi toleransi ±${koma(x.toleransi, 3)}.`)
  }
  for (const k of x.kembar ?? [])
    if (normalizeDensity(k.densityObs) !== null && normalizeDensity(k.densityObs) === normalizeDensity(x.densityObs) && parseAngka(k.suhu ?? '') === parseAngka(x.suhu))
      cek.push(`Density dan suhu sama persis dengan ${k.label}. Pastikan sampel ini benar-benar diukur, bukan menyalin angka.`)
  return { tolak: tidakWajar(x.produk, x.densityObs, x.suhu), cek }
}

/** Penjelasan asal-asalan ("ok", "aaaaaaa", "-----"): null bila layak. */
export function cekPenjelasan(teks: string, min = 10): string | null {
  const t = teks.trim()
  const huruf = t.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (t.length < min) return `Tulis penjelasan minimal ${min} huruf.`
  if (new Set(huruf).size < 4 || /(.)\1{4,}/.test(huruf) || !/[aiueo]/.test(huruf) || !/\s/.test(t)) return 'Penjelasan belum jelas. Tulis apa yang diperiksa dan hasilnya.'
  return null
}
