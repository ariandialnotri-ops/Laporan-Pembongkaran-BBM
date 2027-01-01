/**
 * Perhitungan Dashboard Losses (dipakai halaman Dashboard Losses dan Executive Summary): transport loss (di MT)
 * dan discharge loss (saat bongkar ke tangki) per supir atau per nopol MT. Hanya bongkaran yang sudah selesai.
 */
import type { ReportSummary } from '@/lib/sop'

export type JenisLoss = 'transport' | 'discharge'
export type DasarLoss = 'supir' | 'nopol'
export type UrutLoss = 'liter' | 'persen'

/** Batas nilai wajar: 5% dari volume DO; di atasnya hampir pasti salah input dan tidak ikut dihitung. */
export const BATAS_WAJAR = 0.05

/** Nama supir & nopol ditulis bebas: disamakan (huruf besar, spasi dirapikan) agar satu orang/MT tidak terpecah. */
export const kunciSupir = (s?: string) => (s ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
export const kunciNopol = (s?: string) => (s ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
/** Nopol dibaca dengan spasi baku: AG1234XY → AG 1234 XY. */
export const tampilNopol = (k: string) => k.replace(/^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(' '))

export const literBertanda = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { maximumFractionDigits: 0 })} L`
export const persenBertanda = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

export interface Trip {
  r: ReportSummary
  nilai: number
}

export interface GrupLoss {
  kunci: string
  label: string
  trips: Trip[]
  total: number
  rata: number
  terbesar: number
  volume: number
  pct: number | null
  nLoss: number
  terkait: string[]
  /** Loss per produk, loss terbesar dulu. */
  perProduk: { produk: string; total: number; n: number }[]
}

/** Nilai loss satu bongkaran: transport = selisih liter kompartemen MT vs buku tera; discharge = selisih ATG vs stok teoritis. */
export const nilaiLoss = (r: ReportSummary, jenis: JenisLoss) => (jenis === 'transport' ? r.transportLoss : r.gainLoss)

/** Bongkaran selesai pada rentang & produk, dipisah antara nilai wajar dan yang perlu dicek (> 5% DO). */
export function tripLoss(reports: ReportSummary[], cocok: (r: ReportSummary) => boolean, jenis: JenisLoss) {
  const semua = reports
    .filter((r) => r.status !== 'draft' && cocok(r))
    .flatMap((r): Trip[] => {
      const v = nilaiLoss(r, jenis)
      return typeof v === 'number' && Number.isFinite(v) ? [{ r, nilai: v }] : []
    })
  const wajar = (t: Trip) => !t.r.volumeDO || Math.abs(t.nilai) <= t.r.volumeDO * BATAS_WAJAR
  return { trips: semua.filter(wajar), tidakWajar: semua.filter((t) => !wajar(t)) }
}

/** Kelompokkan trip per supir/nopol, diurutkan dari loss terbesar (liter atau % dari DO). */
export function grupLoss(trips: Trip[], dasar: DasarLoss, urut: UrutLoss = 'liter'): GrupLoss[] {
  const peta = new Map<string, { trips: Trip[]; ejaan: Map<string, number> }>()
  for (const t of trips) {
    const kunci = dasar === 'supir' ? kunciSupir(t.r.namaDriver) : kunciNopol(t.r.nopol)
    const k = kunci || '(tanpa data)'
    const g = peta.get(k) ?? { trips: [] as Trip[], ejaan: new Map<string, number>() }
    g.trips.push(t)
    const asli = (dasar === 'supir' ? t.r.namaDriver : t.r.nopol)?.trim().replace(/\s+/g, ' ')
    if (asli) g.ejaan.set(asli, (g.ejaan.get(asli) ?? 0) + 1)
    peta.set(k, g)
  }
  const out = [...peta.entries()].map(([kunci, g]): GrupLoss => {
    const total = g.trips.reduce((n, t) => n + t.nilai, 0)
    const volume = g.trips.reduce((n, t) => n + (t.r.volumeDO ?? 0), 0)
    const terkait = [...new Set(g.trips.map((t) => (dasar === 'supir' ? tampilNopol(kunciNopol(t.r.nopol)) : kunciSupir(t.r.namaDriver))).filter(Boolean))]
    const pp = new Map<string, { total: number; n: number }>()
    for (const t of g.trips) {
      const x = pp.get(t.r.produk || '-') ?? { total: 0, n: 0 }
      x.total += t.nilai
      x.n++
      pp.set(t.r.produk || '-', x)
    }
    const perProduk = [...pp.entries()].map(([produk, x]) => ({ produk, ...x })).sort((a, b) => a.total - b.total)
    // Label: ejaan yang paling sering dipakai.
    const ejaan = [...g.ejaan.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    return {
      kunci,
      label: dasar === 'nopol' && kunci !== '(tanpa data)' ? tampilNopol(kunci) : (ejaan ?? kunci),
      trips: [...g.trips].sort((a, b) => a.nilai - b.nilai),
      total,
      rata: total / g.trips.length,
      terbesar: Math.min(...g.trips.map((t) => t.nilai)),
      volume,
      pct: volume ? (total / volume) * 100 : null,
      nLoss: g.trips.filter((t) => t.nilai < 0).length,
      terkait,
      perProduk,
    }
  })
  const nilaiUrut = (g: GrupLoss) => (urut === 'persen' ? (g.pct ?? 0) : g.total)
  return out.sort((a, b) => nilaiUrut(a) - nilaiUrut(b) || b.trips.length - a.trips.length)
}

/** Ringkasan angka utama satu jenis loss. */
export function ringkasLoss(trips: Trip[]) {
  const total = trips.reduce((n, t) => n + t.nilai, 0)
  const volume = trips.reduce((n, t) => n + (t.r.volumeDO ?? 0), 0)
  const nLoss = trips.filter((t) => t.nilai < 0).length
  const terburuk = trips.length ? trips.reduce((a, b) => (b.nilai < a.nilai ? b : a)) : null
  return { total, volume, pct: volume ? (total / volume) * 100 : null, n: trips.length, nLoss, terburuk }
}
