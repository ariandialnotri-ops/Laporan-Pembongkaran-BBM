/**
 * Arsip pump test: BBM yang dikeluarkan nozzle untuk pengujian (bukan penjualan), dari uji kualitas
 * harian (sampel density), uji kuantitas bejana di Q&Q, dan uji takaran 20 L. Dipakai untuk riwayat per
 * nozzle & produk dan rekap tera nozzle di BA stock opname.
 */
import { qqD15, type DailyRecord } from '@/lib/daily'
import { formatDensity, parseAngka } from '@/lib/format'
import { FOTO_TAKAR, fotoTakar, formatMl, opsiLabel, takarStatus, type TtdUji } from '@/lib/takar'
import type { Nozzle, Photo } from '@/lib/sop'
import { kunciPumpTest, type PumpTestShift } from '@/lib/totalizer'

export type JenisPumpTest = 'kualitas' | 'kuantitas' | 'takaran'
export const LABEL_PUMP_TEST: Record<JenisPumpTest, string> = { kualitas: 'Uji kualitas', kuantitas: 'Uji kuantitas (Q&Q)', takaran: 'Uji takaran' }

export interface BarisPumpTest {
  key: string
  tanggal: string
  shift: number
  jam: string
  jenis: JenisPumpTest
  /** Nama nozzle ('' bila tidak dicatat). */
  nozzle: string
  produk: string
  liter: number
  hasil: string
  /** Hasil di luar toleransi (takaran/bejana). */
  lewat: boolean
  petugas: string
  /** Catatan sumber (Q&Q harian atau uji takaran); beberapa baris uji kualitas berbagi satu catatan. */
  rekId: string
  /** Evidence foto catatan sumber, berlabel. */
  bukti: { label: string; p: Photo }[]
  ttd?: TtdUji
  /** Foto struk & pengembalian minyak sudah ada. */
  struk: boolean
  kembali: boolean
}

const QQ_BUKTI: { key: 'kualitasStruk' | 'kualitasKembali'; label: string }[] = [
  { key: 'kualitasStruk', label: 'Struk pump test' },
  { key: 'kualitasKembali', label: 'Pengembalian minyak ke tangki' },
]

/** Cocokkan nama nozzle catatan dengan data utama (uji takaran mengetik nomor nozzle). */
const kunciNozzle = (s: string) => s.trim().replace(/^nozzle\s*/i, '').toUpperCase()

export function barisPumpTest(daily: DailyRecord[], nozzles: Nozzle[]): BarisPumpTest[] {
  const namaDari = (id: string | undefined, nama: string | undefined) => nozzles.find((n) => n.id === id)?.nama ?? nama ?? ''
  const out: BarisPumpTest[] = []
  for (const d of daily) {
    if (d.kind === 'qq') {
      const bukti = QQ_BUKTI.flatMap((b) => (d.data.foto?.[b.key] ?? []).map((p) => ({ label: d.data.fotoProduk?.[p.id] ? `${b.label} · ${d.data.fotoProduk[p.id]}` : b.label, p })))
      const ev = { rekId: d.id, bukti, ttd: d.data.ttd, struk: !!d.data.foto?.kualitasStruk?.length, kembali: !!d.data.foto?.kualitasKembali?.length }
      for (const k of d.data.kualitas) {
        const l = parseAngka(k.pumpTest)
        if (!l) continue
        const d15 = qqD15(k).d15
        out.push({ key: `${d.id}.${k.id}`, tanggal: d.tanggal, shift: d.shift, jam: d.data.jam, jenis: 'kualitas', nozzle: namaDari(k.nozzleId, k.nozzle), produk: k.produk, liter: l, hasil: d15 ? `Density std. 15 °C ${formatDensity(d15.value)}` : '-', lewat: false, petugas: d.data.petugas, ...ev })
      }
      for (const k of d.data.kuantitas) {
        const l = parseAngka(k.pumpTest)
        if (!l) continue
        out.push({ key: `${d.id}.${k.id}`, tanggal: d.tanggal, shift: d.shift, jam: d.data.jam, jenis: 'kuantitas', nozzle: namaDari(k.nozzleId, k.nozzle), produk: k.produk, liter: l, hasil: formatMl(k.selisihMl), lewat: takarStatus(k.selisihMl) === 'lewat', petugas: d.data.petugas, ...ev })
      }
    } else if (d.kind === 'takar') {
      const nz = nozzles.find((n) => kunciNozzle(n.nama) === kunciNozzle(d.data.nozzle))
      out.push({ key: d.id, tanggal: d.tanggal, shift: d.shift, jam: d.data.jam, jenis: 'takaran', nozzle: nz?.nama ?? d.data.nozzle, produk: nz?.produk ?? d.data.produk, liter: 20, hasil: `${opsiLabel(d.data.opsi)} ${formatMl(d.data.hasilMl)}`, lewat: takarStatus(d.data.hasilMl) === 'lewat', petugas: d.data.petugas, rekId: d.id, bukti: FOTO_TAKAR.flatMap((f) => fotoTakar(d.data, f.key).map((p) => ({ label: f.label, p }))), ttd: d.data.ttd, struk: fotoTakar(d.data, 'struk').length > 0, kembali: fotoTakar(d.data, 'kembali').length > 0 })
    }
  }
  return out.sort((a, b) => (b.tanggal + b.jam).localeCompare(a.tanggal + a.jam))
}

/** Liter pump test per nozzle per tanggal (BA Rekap Tera Nozzle). Kunci: nama nozzle → tanggal → liter. */
export function rekapTeraNozzle(rows: BarisPumpTest[]) {
  const m = new Map<string, { nozzle: string; produk: string; perHari: Map<string, number>; total: number }>()
  for (const r of rows) {
    const k = `${r.nozzle}|${r.produk}`
    const x = m.get(k) ?? { nozzle: r.nozzle, produk: r.produk, perHari: new Map(), total: 0 }
    x.perHari.set(r.tanggal, (x.perHari.get(r.tanggal) ?? 0) + r.liter)
    x.total += r.liter
    m.set(k, x)
  }
  return [...m.values()].sort((a, b) => a.nozzle.localeCompare(b.nozzle, 'id', { numeric: true }) || a.produk.localeCompare(b.produk))
}

/** Liter pump test per tanggal, shift & produk: pengurang penjualan totalisator (penjualan bersih). */
export function pumpTestPerShift(daily: DailyRecord[], nozzles: Nozzle[]): PumpTestShift {
  const m: PumpTestShift = new Map()
  for (const r of barisPumpTest(daily, nozzles)) {
    const k = kunciPumpTest(r.tanggal, r.shift, r.produk)
    m.set(k, (m.get(k) ?? 0) + r.liter)
  }
  return m
}
