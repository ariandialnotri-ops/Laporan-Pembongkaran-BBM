/**
 * Profil SPBU untuk Executive Summary: fasilitas (pulau, dispenser, nozzle, produk), man power, komposisi
 * BBK vs BBM dari volume diterima, masa berlaku tera metrologi nozzle, tank cleaning & kalibrasi tangki.
 */
import { berlakuSertifikat, statusSertifikat } from '@/lib/berlaku'
import { JABATAN } from '@/lib/personil'
import type { ReportSummary, Settings } from '@/lib/sop'
import { buatTank, tankName, type TankDef } from '@/lib/tank'

/** BBM = Pertalite (JBKP) & Biosolar (JBT); produk lain dihitung BBK (bahan bakar khusus/non-subsidi). */
export const PRODUK_BBM = ['Pertalite', 'Biosolar']
export const jenisBahanBakar = (p: string) => (PRODUK_BBM.some((x) => x.toLowerCase() === p.trim().toLowerCase()) ? 'BBM' : 'BBK')

/** "2022-05-20", "20.05.2022", "20/05/2022" → "2022-05-20"; selain itu null. */
export function isoDari(t: string | null | undefined) {
  if (!t) return null
  const s = t.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}

export interface Orang {
  id: string
  nama: string
  jabatan: string
  inisial: string
}

export interface TanggalTangki {
  /** Tangki dengan tanggal paling lama (paling mendesak). */
  terlama: { tanggal: string; tangki: string } | null
  tercatat: number
  total: number
}

export interface ProfilSpbu {
  pulau: number
  dispenser: number
  nozzle: number
  operator: number
  produk: string[]
  komposisi: { bbk: number; bbm: number } | null
  metrologi: { sampai: string | null; lewat: number; belum: number; total: number }
  cleaning: TanggalTangki
  kalibrasi: TanggalTangki
  /** Rincian per tangki: tanggal kalibrasi & tank cleaning terakhir (YYYY-MM-DD, null = belum diisi). */
  tangki: { id: string; nama: string; produk: string; kapasitas: number; kalibrasi: string | null; cleaning: string | null }[]
  /** Pulau pompa → dispenser → nozzle (nozzle tanpa dispenser dikumpulkan di "Belum ditautkan"). */
  pulauPompa: { nama: string; dispenser: { id: string; nama: string; merk: string; nozzle: { nama: string; produk: string }[] }[] }[]
  manPower: Orang[]
}

const inisial = (n: string) =>
  n
    .replace(/[^A-Za-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 || /[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

function tanggalTangki(tanks: TankDef[], ambil: (t: TankDef) => string | null): TanggalTangki {
  const ada = tanks.flatMap((t) => {
    const tanggal = isoDari(ambil(t))
    return tanggal ? [{ tanggal, tangki: `${tankName(t.tankNo)} ${t.produk}` }] : []
  })
  return { terlama: ada.sort((a, b) => a.tanggal.localeCompare(b.tanggal))[0] ?? null, tercatat: ada.length, total: tanks.length }
}

export function profilSpbu(d: { settings: Settings; tanks: TankDef[]; reports: ReportSummary[]; dari: string; sampai: string; hariIni: string }): ProfilSpbu {
  const s = d.settings
  const nozzles = s.nozzles ?? []
  const produk = [...new Set([...nozzles.map((n) => n.produk), ...d.tanks.map((t) => t.produk)].filter(Boolean))]
  let bbk = 0
  let bbm = 0
  for (const r of d.reports) {
    if (r.status === 'draft' || r.tanggal < d.dari || r.tanggal > d.sampai) continue
    const v = r.terimaAktual ?? r.volumeDO ?? 0
    if (jenisBahanBakar(r.produk || '') === 'BBM') bbm += v
    else bbk += v
  }
  const berlaku = nozzles.map((n) => ({ sampai: berlakuSertifikat(n.teraTanggal), st: statusSertifikat(n.teraTanggal, d.hariIni) }))
  const aktif = (s.personil ?? []).filter((p) => p.aktif)
  const urut = (j: string) => (JABATAN.indexOf(j) < 0 ? JABATAN.length : JABATAN.indexOf(j))
  return {
    pulau: s.jumlahPulau || 0,
    dispenser: s.dispensers?.length || s.jumlahDispenser || 0,
    nozzle: nozzles.length,
    operator: aktif.filter((p) => p.jabatan === 'Operator').length,
    produk,
    komposisi: bbk + bbm > 0 ? { bbk: Math.round(bbk), bbm: Math.round(bbm) } : null,
    metrologi: {
      sampai: berlaku.flatMap((x) => (x.sampai ? [x.sampai] : [])).sort()[0] ?? null,
      lewat: berlaku.filter((x) => x.st === 'lewat').length,
      belum: berlaku.filter((x) => x.st === 'belum').length,
      total: nozzles.length,
    },
    cleaning: tanggalTangki(d.tanks, (t) => t.tanggalCleaning ?? null),
    kalibrasi: tanggalTangki(d.tanks, (t) => t.tanggalKalibrasi),
    tangki: [...d.tanks]
      .sort((a, b) => Number(!/^\d+$/.test(a.tankNo)) - Number(!/^\d+$/.test(b.tankNo)) || a.tankNo.localeCompare(b.tankNo, 'id', { numeric: true }))
      .map((t) => ({ id: t.id, nama: tankName(t.tankNo), produk: t.produk, kapasitas: t.tabel.volumes.length ? buatTank(t).capacity : 0, kalibrasi: isoDari(t.tanggalKalibrasi), cleaning: isoDari(t.tanggalCleaning ?? null) })),
    pulauPompa: pulauPompa(s),
    manPower: [...aktif]
      .sort((a, b) => urut(a.jabatan) - urut(b.jabatan) || a.nama.localeCompare(b.nama))
      .map((p) => ({ id: p.id, nama: p.nama.replace(/\s+/g, ' ').trim(), jabatan: p.jabatan, inisial: inisial(p.nama) })),
  }
}

const angkaUrut = (a: string, b: string) => a.localeCompare(b, 'id', { numeric: true })
function pulauPompa(s: Settings): ProfilSpbu['pulauPompa'] {
  const nozzles = s.nozzles ?? []
  const nz = (id?: string) =>
    nozzles
      .filter((n) => (id ? n.dispenserId === id : !n.dispenserId || !(s.dispensers ?? []).some((d) => d.id === n.dispenserId)))
      .map((n) => ({ nama: n.nama, produk: n.produk }))
      .sort((a, b) => angkaUrut(a.nama, b.nama))
  const peta = new Map<string, ProfilSpbu['pulauPompa'][number]['dispenser']>()
  for (const d of [...(s.dispensers ?? [])].sort((a, b) => angkaUrut(a.nama, b.nama))) {
    const k = d.pulau?.trim() || 'Pulau belum diisi'
    peta.set(k, [...(peta.get(k) ?? []), { id: d.id, nama: d.nama, merk: d.merk, nozzle: nz(d.id) }])
  }
  const out = [...peta.entries()].sort((a, b) => angkaUrut(a[0], b[0])).map(([nama, dispenser]) => ({ nama, dispenser }))
  const lepas = nz()
  if (lepas.length) out.push({ nama: 'Nozzle belum ditautkan ke dispenser', dispenser: [{ id: '-', nama: '-', merk: '', nozzle: lepas }] })
  return out
}

const SINGKAT: Record<string, string> = { 'Kepala Shift': 'Ka. Shift', 'Admin / Cashier': 'Admin', 'Cleaning Service': 'CS' }
/** Jumlah man power per jabatan (urut jabatan), label singkat untuk kartu. */
export const rincianManPower = (orang: Orang[]) =>
  [...new Set(orang.map((o) => o.jabatan))].map((j) => ({ jabatan: j, label: SINGKAT[j] ?? j, n: orang.filter((o) => o.jabatan === j).length }))
