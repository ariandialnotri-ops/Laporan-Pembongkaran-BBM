/**
 * Membaca file jadwal shift format Timeshift (.xlsx): judul "BULAN <bulan> <tahun>", baris kepala
 * NO / EmployeeID / EmployeeName / Position / tanggal 1..31, satu baris per personil berisi kode shift,
 * dan tabel KODE SHIFT (kode : keterangan jam) di bawahnya.
 */
import JSZip from 'jszip'
import { JABATAN, KODE_BAWAAN, personilId, type JadwalData, type KodeDefs } from '@/lib/personil'
import type { Personil } from '@/lib/sop'

type Sel = string | number | null
export type Grid = Sel[][]

const BULAN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER']

/** Isi lembar pertama .xlsx sebagai grid baris × kolom (nilai mentah: teks atau angka). */
export async function gridXlsx(buf: ArrayBuffer): Promise<Grid> {
  const zip = await JSZip.loadAsync(buf)
  const xml = async (p: string) => {
    const f = zip.file(p)
    return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null
  }
  const wb = await xml('xl/workbook.xml')
  const rels = await xml('xl/_rels/workbook.xml.rels')
  const sheet = wb?.getElementsByTagName('sheet')[0]
  const rid = sheet?.getAttribute('r:id') ?? sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
  let target = 'worksheets/sheet1.xml'
  for (const r of Array.from(rels?.getElementsByTagName('Relationship') ?? [])) if (r.getAttribute('Id') === rid) target = r.getAttribute('Target') ?? target
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  const ws = await xml(path)
  if (!ws) throw new Error('Lembar kerja tidak ditemukan di file ini.')
  const ss = await xml('xl/sharedStrings.xml')
  const teks = Array.from(ss?.getElementsByTagName('si') ?? []).map((si) =>
    Array.from(si.getElementsByTagName('t'))
      .map((t) => t.textContent ?? '')
      .join(''),
  )
  const grid: Grid = []
  for (const c of Array.from(ws.getElementsByTagName('c'))) {
    const ref = c.getAttribute('r') ?? ''
    const m = /^([A-Z]+)(\d+)$/.exec(ref)
    if (!m) continue
    const col = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
    const row = Number(m[2]) - 1
    const t = c.getAttribute('t')
    const v = c.getElementsByTagName('v')[0]?.textContent
    let val: Sel = null
    if (t === 's') val = v != null ? (teks[Number(v)] ?? null) : null
    else if (t === 'inlineStr') val = c.getElementsByTagName('t')[0]?.textContent ?? null
    else if (t === 'str' || t === 'e') val = v ?? null
    else if (v != null && v !== '') val = Number(v)
    ;(grid[row] ??= [])[col] = val
  }
  return grid
}

const norm = (v: Sel) => String(v ?? '').trim().replace(/\s+/g, ' ')
const kunci = (v: Sel) => norm(v).toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Nomor seri tanggal Excel → YYYY-MM-DD. */
const seriKeIso = (n: number) => new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10)

/** Rapikan kode sel: huruf besar untuk N/MS/LS, dan salah ketik huruf I untuk angka 1 (mis. "LSI" -> "LS1"). */
export const kodeRapi = (v: string) => {
  const u = v.toUpperCase()
  if (/^(LS|MS|N)[0-9I]+$/.test(u)) return u.replace(/^(LS|MS|N)(.*)$/, (_, a: string, b: string) => a + b.replace(/I/g, '1'))
  return v
}

export interface BarisTimeshift {
  nik: string
  nama: string
  posisi: string
  /** tanggal 1-31 → kode */
  kode: Record<string, string>
}
export interface HasilTimeshift {
  bulan: string
  judul: string
  baris: BarisTimeshift[]
  kode: KodeDefs
  /** Kode di jadwal yang tidak ada di tabel KODE SHIFT maupun tabel bawaan. */
  tidakDikenal: string[]
}

const jamDari = (s: string) => {
  const m = /(\d{1,2})[.:](\d{2})\s*-\s*(\d{1,2})[.:](\d{2})/.exec(s)
  return m ? { mulai: `${m[1].padStart(2, '0')}:${m[2]}`, selesai: `${m[3].padStart(2, '0')}:${m[4]}` } : null
}

/** Uraikan grid file Timeshift. Melempar Error berbahasa Indonesia bila format tidak dikenali. */
export function bacaTimeshift(grid: Grid): HasilTimeshift {
  const iKepala = grid.findIndex((r) => r?.some((v) => ['EMPLOYEENAME', 'NAMA', 'NAMAKARYAWAN'].includes(kunci(v))))
  if (iKepala < 0) throw new Error('Baris kepala tidak ditemukan. Pastikan file memakai format Timeshift (kolom EmployeeID, EmployeeName, Position, tanggal).')
  const kepala = grid[iKepala]
  const cari = (...nama: string[]) => kepala.findIndex((v) => nama.includes(kunci(v)))
  const cNama = cari('EMPLOYEENAME', 'NAMA', 'NAMAKARYAWAN')
  const cNik = cari('EMPLOYEEID', 'NIK', 'ID')
  const cPos = cari('POSITION', 'POSISI', 'JABATAN')

  // Kolom tanggal: nilai tanggal Excel (angka seri) atau angka 1-31 di kanan kolom nama.
  const judul = grid
    .slice(0, iKepala)
    .flatMap((r) => r ?? [])
    .map(norm)
    .filter(Boolean)
  const mJudul = judul.map((t) => new RegExp(`(${BULAN.join('|')})\\s+(\\d{4})`, 'i').exec(t)).find(Boolean)
  const kolom: { c: number; hari: number }[] = []
  let bulan = mJudul ? `${mJudul[2]}-${String(BULAN.indexOf(mJudul[1].toUpperCase()) + 1).padStart(2, '0')}` : ''
  kepala.forEach((v, c) => {
    if (c <= Math.max(cNama, cPos) || typeof v !== 'number') return
    if (v > 20000) {
      const iso = seriKeIso(v)
      bulan ||= iso.slice(0, 7)
      if (iso.slice(0, 7) === bulan) kolom.push({ c, hari: Number(iso.slice(8)) })
    } else if (v >= 1 && v <= 31) kolom.push({ c, hari: v })
  })
  if (!bulan) throw new Error('Bulan jadwal tidak terbaca. Isi judul "BULAN <NAMA BULAN> <TAHUN>" atau tanggal di baris kepala.')
  if (!kolom.length) throw new Error('Kolom tanggal tidak ditemukan di baris kepala.')

  const baris: BarisTimeshift[] = []
  for (const r of grid.slice(iKepala + 1)) {
    const nama = norm(r?.[cNama])
    if (!nama) {
      if (baris.length) break
      continue
    }
    if (['CATATAN', 'KODESHIFT'].includes(kunci(nama))) break
    const kode: Record<string, string> = {}
    for (const k of kolom) {
      const v = kodeRapi(norm(r?.[k.c]))
      if (v) kode[String(k.hari)] = v
    }
    baris.push({ nik: cNik >= 0 ? norm(r?.[cNik]) : '', nama, posisi: cPos >= 0 ? norm(r?.[cPos]) : '', kode })
  }
  if (!baris.length) throw new Error('Tidak ada baris personil di bawah baris kepala.')

  // Tabel KODE SHIFT: setiap sel berisi kode diikuti keterangan di sel kanan berikutnya.
  const kode: KodeDefs = {}
  const iLegenda = grid.findIndex((r, i) => i > iKepala && r?.some((v) => kunci(v) === 'KODESHIFT'))
  if (iLegenda >= 0) {
    for (const r of grid.slice(iLegenda + 1)) {
      ;(r ?? []).forEach((v, c) => {
        const k = norm(v)
        if (!k || k.startsWith(':') || k.length > 6 || typeof v === 'number') return
        const ket = norm(r.slice(c + 1).find((x) => norm(x)) ?? null)
        if (!ket.startsWith(':')) return
        const isi = ket.replace(/^:\s*/, '')
        const jam = jamDari(isi)
        kode[k] = jam ? { ...jam, ket: isi } : { ket: /libur|off/i.test(isi) ? 'Libur' : isi }
      })
    }
  }
  const dipakai = new Set(baris.flatMap((b) => Object.values(b.kode)))
  const tidakDikenal = [...dipakai].filter((k) => !kode[k] && !KODE_BAWAAN[k]).sort()
  return { bulan, judul: judul.join(' · '), baris, kode, tidakDikenal }
}

const JABATAN_FILE: [RegExp, string][] = [
  [/PENGAWAS|SPV|SUPERVISOR/, 'Pengawas'],
  [/KA\.?\s*SHIFT|KEPALA\s*SHIFT|KASHIFT/, 'Kepala Shift'],
  [/ADMIN/, 'Admin / Cashier'],
  [/KASIR|CASHIER/, 'Kasir'],
  [/OPERATOR|OPT/, 'Operator'],
  [/^SEC|SECURITY|SATPAM/, 'Security'],
  [/^CS$|CLEANING/, 'Cleaning Service'],
  [/MEKANIK|TEKNISI/, 'Teknisi'],
]
export const jabatanDariFile = (pos: string) => JABATAN_FILE.find(([r]) => r.test(pos.toUpperCase()))?.[1] ?? JABATAN[JABATAN.length - 1]
const kunciNama = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export interface Pencocokan {
  baris: BarisTimeshift
  personil: Personil
  baru: boolean
}

/** Cocokkan baris file ke personil SPBU (EmployeeID, lalu nama). Personil yang belum ada dibuat baru. */
export function cocokkanPersonil(h: HasilTimeshift, daftar: Personil[]) {
  const hasil: Pencocokan[] = []
  const dipakai = new Set<string>()
  for (const b of h.baris) {
    const ada =
      (b.nik && daftar.find((p) => p.nik && p.nik === b.nik && !dipakai.has(p.id))) ||
      daftar.find((p) => kunciNama(p.nama) === kunciNama(b.nama) && !dipakai.has(p.id))
    if (ada) {
      dipakai.add(ada.id)
      hasil.push({ baris: b, personil: { ...ada, nik: b.nik || ada.nik, aktif: true }, baru: false })
    } else {
      hasil.push({ baris: b, personil: { id: personilId(), nik: b.nik || undefined, nama: b.nama, jabatan: jabatanDariFile(b.posisi), hp: '', aktif: true }, baru: true })
    }
  }
  const personil = [...daftar.map((p) => hasil.find((x) => x.personil.id === p.id)?.personil ?? p), ...hasil.filter((x) => x.baru).map((x) => x.personil)]
  const data: JadwalData = { roster: Object.fromEntries(hasil.map((x) => [x.personil.id, x.baris.kode])), kode: h.kode }
  return { hasil, personil, data }
}
