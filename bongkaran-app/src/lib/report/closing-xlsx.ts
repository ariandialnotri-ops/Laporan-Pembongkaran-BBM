/** Laporan closing shift (Excel & PDF): rekonsiliasi setoran, rincian uang fisik, non tunai, dan tanda tangan. */
import { labelSelisih, NON_FUEL, NON_TUNAI, PECAHAN, ringkasClosing, type ClosingRecord } from '@/lib/closing'
import { shiftLabel, type Shift } from '@/lib/shift'
import type { Settings } from '@/lib/sop'
import { Lembar, tulisXlsx, type Gaya } from './xlsx-tulis'

const H: Gaya = { b: true, border: true, align: 'center', fill: true }
const T: Gaya = { border: true }
const TC: Gaya = { border: true, align: 'center' }
const RP: Gaya = { border: true, fmt: 'akun' }
const TB: Gaya = { border: true, b: true }
const RPB: Gaya = { border: true, b: true, fmt: 'akun' }
const JUDUL: Gaya = { b: true, sz: 14, align: 'center' }
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

function lembar(rec: ClosingRecord, s: Settings): Lembar {
  const d = rec.data
  const r = ringkasClosing(d)
  const l = new Lembar('Closing').kolom({ A: 2, B: 34, C: 14, D: 16, E: 22 })
  l.merge('B2:E2', 'LAPORAN CLOSING SHIFT', JUDUL)
  l.set('B4', 'SPBU', { b: true }).set('C4', [s.namaSpbu, s.kodeSpbu].filter(Boolean).join(' · ') || '-')
  l.set('B5', 'Tanggal', { b: true }).set('C5', `${ddmmyyyy(rec.tanggal)}, ${shiftLabel(rec.shift as Shift)}`)
  l.set('B6', 'Kepala shift', { b: true }).set('C6', `${d.petugas || '-'} (dikirim ${d.jam})`)
  let b = 8
  const bagian = (judul: string, kolom: string[]) => {
    l.set(`B${b}`, judul, { b: true })
    if (kolom.length === 2) l.merge(`B${b + 1}:D${b + 1}`, kolom[0], H).set(`E${b + 1}`, kolom[1], H)
    else l.baris(`B${b + 1}`, kolom, H)
    b += 2
  }
  const jumlah = (k: string, v: number | null) => {
    l.merge(`B${b}:D${b}`, k, TB).set(`E${b}`, v ?? '-', v === null ? { ...TB, align: 'right' } : RPB)
    b++
  }
  const uang = (k: string, v: number) => {
    l.merge(`B${b}:D${b}`, k, T).set(`E${b}`, v, RP)
    b++
  }
  const polos = (k: string) => {
    l.merge(`B${b}:E${b}`, k, TC)
    b++
  }
  bagian('1. Penjualan BBM (totalizer bersih)', ['Produk', 'Liter', 'Harga/L', 'Jumlah'])
  for (const p of d.penjualan) {
    l.set(`B${b}`, `${p.produk}${p.pumpTest ? ` (pump test ${p.pumpTest.toLocaleString('id-ID')} L sudah dikurangi)` : ''}`, { ...T, wrap: true }).set(`C${b}`, p.liter, { ...T, fmt: 'dec2' }).set(`D${b}`, p.harga, { ...T, fmt: 'int' }).set(`E${b}`, p.rupiah ?? '-', RP)
    b++
  }
  if (!d.penjualan.length) polos(d.totalizerLengkap ? 'Tidak ada penjualan' : 'Totalizer belum lengkap')
  jumlah('Penjualan BBM', r.bbmLengkap ? r.bbm : null)
  b++
  const nonBbm = NON_FUEL.filter(([k]) => d.nonFuel[k])
  if (nonBbm.length) {
    bagian('2. Penjualan non BBM', ['Jenis', 'Jumlah'])
    for (const [k, n] of nonBbm) uang(n, d.nonFuel[k])
    jumlah('Penjualan non BBM', r.nonFuel)
    b++
  }
  bagian(`${nonBbm.length ? 3 : 2}. Non tunai`, ['Jenis', 'Jumlah'])
  const nt = NON_TUNAI.filter(([k]) => d.nonTunai[k])
  for (const [k, n] of nt) uang(n, d.nonTunai[k])
  if (!nt.length) polos('Tidak ada')
  jumlah('Total non tunai', r.nonTunai)
  b++
  bagian(`${nonBbm.length ? 4 : 3}. Uang fisik`, ['Pecahan', 'Jenis', 'Lembar/keping', 'Jumlah'])
  for (const [k, n, v, t] of PECAHAN.filter(([k]) => d.pecahan[k])) {
    l.set(`B${b}`, `Rp ${n}`, T).set(`C${b}`, t === 'l' ? 'Logam' : 'Kertas', TC).set(`D${b}`, d.pecahan[k], { ...TC, fmt: 'int' }).set(`E${b}`, d.pecahan[k] * v, RP)
    b++
  }
  jumlah('Fisik kas', d.cash)
  b++
  l.set(`B${b}`, 'Rekonsiliasi', { b: true })
  b++
  jumlah('Tunai seharusnya', r.bbmLengkap ? r.seharusnya : null)
  jumlah('Fisik kas diterima', d.cash)
  l.merge(`B${b}:D${b}`, 'Selisih', TB).set(`E${b}`, labelSelisih(r.selisih), { ...TB, align: 'right' })
  b += 2
  if (d.catatan) {
    l.merge(`B${b}:E${b}`, `Catatan: ${d.catatan}`, { wrap: true })
    b += 2
  }
  l.set(`B${b}`, 'Data dikunci setelah dikirim; dibuat otomatis oleh HERMES.', { italic: true })
  return l
}

export const closingXlsx = (rec: ClosingRecord, s: Settings): Promise<Blob> => tulisXlsx([lembar(rec, s)])
export async function closingPdf(rec: ClosingRecord, s: Settings): Promise<Blob> {
  const { lembarPdf } = await import('./lembar-pdf')
  return lembarPdf([lembar(rec, s)], `Closing ${ddmmyyyy(rec.tanggal)} ${shiftLabel(rec.shift as Shift)} · ${s.namaSpbu || 'SPBU'}`)
}
