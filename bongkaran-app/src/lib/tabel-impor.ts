/**
 * Membaca tabel dari file unggahan (Excel .xlsx atau CSV/TXT) menjadi baris sel teks/angka,
 * lalu menebak kolom (tanggal, kode, nama barang, kategori, qty, nilai) dari judul kolom.
 * Dipakai untuk unggah sales NFR dari BOS. File .xls lama (biner) tidak didukung: simpan ulang sebagai .xlsx/CSV.
 */
import JSZip from 'jszip'
import { parseAngka } from '@/lib/format'

export type Sel = string | number | null
export interface Lembar {
  nama: string
  baris: Sel[][]
}

const attr = (el: Element, n: string) => el.getAttribute(n) ?? ''

/** Indeks kolom dari referensi sel ("C12" -> 2). */
function kolom(ref: string) {
  const huruf = ref.replace(/\d+/g, '')
  let n = 0
  for (const c of huruf) n = n * 26 + (c.charCodeAt(0) - 64)
  return n - 1
}

async function bacaXlsx(buf: ArrayBuffer): Promise<Lembar[]> {
  const zip = await JSZip.loadAsync(buf)
  const xml = async (p: string) => {
    const f = zip.file(p)
    return f ? new DOMParser().parseFromString(await f.async('text'), 'application/xml') : null
  }
  const shared: string[] = []
  const ss = await xml('xl/sharedStrings.xml')
  if (ss) for (const si of Array.from(ss.getElementsByTagName('si'))) shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '').join(''))

  // Format tanggal: numFmtId 14–22 bawaan, atau format kustom berisi d/m/y.
  const tglFmt = new Set<number>([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47])
  const gaya: number[] = []
  const st = await xml('xl/styles.xml')
  if (st) {
    for (const nf of Array.from(st.getElementsByTagName('numFmt'))) if (/[dmy]/i.test(attr(nf, 'formatCode').replace(/\[[^\]]*\]|"[^"]*"/g, ''))) tglFmt.add(Number(attr(nf, 'numFmtId')))
    const xfs = st.getElementsByTagName('cellXfs')[0]
    if (xfs) for (const xf of Array.from(xfs.getElementsByTagName('xf'))) gaya.push(Number(attr(xf, 'numFmtId')))
  }

  const wb = await xml('xl/workbook.xml')
  const rels = await xml('xl/_rels/workbook.xml.rels')
  const target = new Map<string, string>()
  if (rels) for (const r of Array.from(rels.getElementsByTagName('Relationship'))) target.set(attr(r, 'Id'), attr(r, 'Target'))
  const sheets = wb ? Array.from(wb.getElementsByTagName('sheet')) : []
  const out: Lembar[] = []
  for (const sh of sheets) {
    const rid = sh.getAttribute('r:id') ?? sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? ''
    let t = target.get(rid) ?? ''
    t = t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`
    const doc = await xml(t)
    if (!doc) continue
    const baris: Sel[][] = []
    for (const row of Array.from(doc.getElementsByTagName('row'))) {
      const r = Number(attr(row, 'r')) - 1
      const isi: Sel[] = []
      for (const c of Array.from(row.getElementsByTagName('c'))) {
        const i = kolom(attr(c, 'r'))
        const tipe = attr(c, 't')
        const v = c.getElementsByTagName('v')[0]?.textContent ?? ''
        let nilai: Sel = null
        if (tipe === 's') nilai = shared[Number(v)] ?? ''
        else if (tipe === 'inlineStr') nilai = Array.from(c.getElementsByTagName('t')).map((x) => x.textContent ?? '').join('')
        else if (tipe === 'str' || tipe === 'e') nilai = v
        else if (tipe === 'b') nilai = v === '1' ? 'TRUE' : 'FALSE'
        else if (v !== '') {
          const n = Number(v)
          const s = Number(attr(c, 's') || 0)
          nilai = tglFmt.has(gaya[s] ?? -1) && n > 20000 && n < 80000 ? serialKeIso(n) : n
        }
        isi[i] = nilai
      }
      baris[r >= 0 ? r : baris.length] = Array.from(isi, (x) => x ?? null)
    }
    out.push({ nama: attr(sh, 'name'), baris: Array.from(baris, (x) => x ?? []) })
  }
  return out
}

function serialKeIso(n: number) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400_000)
  return d.toISOString().slice(0, 10)
}

function bacaCsv(teks: string): Lembar[] {
  const t = teks.replace(/^﻿/, '')
  const baris1 = t.split(/\r?\n/, 1)[0] ?? ''
  const pemisah = [';', '\t', ','].sort((a, b) => baris1.split(b).length - baris1.split(a).length)[0]
  const rows: Sel[][] = []
  let row: Sel[] = []
  let sel = ''
  let kutip = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (kutip) {
      if (c === '"' && t[i + 1] === '"') {
        sel += '"'
        i++
      } else if (c === '"') kutip = false
      else sel += c
    } else if (c === '"') kutip = true
    else if (c === pemisah) {
      row.push(sel)
      sel = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(sel)
      rows.push(row)
      row = []
      sel = ''
    } else sel += c
  }
  if (sel !== '' || row.length) {
    row.push(sel)
    rows.push(row)
  }
  return [{ nama: 'CSV', baris: rows.filter((r) => r.some((x) => String(x ?? '').trim() !== '')) }]
}

export async function bacaFileTabel(file: File): Promise<Lembar[]> {
  const nama = file.name.toLowerCase()
  if (nama.endsWith('.xls')) throw new Error('File .xls (Excel lama) belum didukung. Buka di Excel lalu Simpan Sebagai .xlsx atau CSV.')
  if (nama.endsWith('.xlsx') || nama.endsWith('.xlsm')) return bacaXlsx(await file.arrayBuffer())
  return bacaCsv(await file.text())
}

// ---------- Pemetaan kolom ----------

export type KolomBos = 'tanggal' | 'kode' | 'nama' | 'kategori' | 'qty' | 'nilai'
export const KOLOM_BOS: { key: KolomBos; label: string; wajib: boolean }[] = [
  { key: 'tanggal', label: 'Tanggal', wajib: false },
  { key: 'kode', label: 'Kode barang', wajib: false },
  { key: 'nama', label: 'Nama barang', wajib: true },
  { key: 'kategori', label: 'Kategori', wajib: false },
  { key: 'qty', label: 'Qty', wajib: true },
  { key: 'nilai', label: 'Nilai penjualan (Rp)', wajib: true },
]

const POLA: Record<KolomBos, RegExp> = {
  tanggal: /^(tgl|tanggal|date|trans.*date|posting|tanggal transaksi)/i,
  kode: /(kode|sku|code|material|plu|item\s*no|item\s*id|article)/i,
  nama: /(nama|produk|product|barang|item|description|deskripsi|material desc)/i,
  kategori: /(kategori|category|group|grup|jenis|divisi|department|dept)/i,
  qty: /(qty|jumlah|kuantitas|quantity|vol|terjual|pcs|unit)/i,
  nilai: /(total|nilai|amount|rupiah|sales|penjualan|net|omzet|gross|harga total|subtotal)/i,
}

/** Baris judul: baris pertama (dari 15 teratas) dengan ≥ 3 sel teks yang cocok pola kolom. */
export function cariJudul(baris: Sel[][]) {
  let terbaik = 0
  let skor = -1
  for (let i = 0; i < Math.min(15, baris.length); i++) {
    const teks = baris[i].map((x) => String(x ?? '').trim()).filter((x) => x && isNaN(Number(x)))
    const s = teks.filter((x) => Object.values(POLA).some((p) => p.test(x))).length
    if (s > skor) {
      skor = s
      terbaik = i
    }
  }
  return terbaik
}

export function tebakKolom(judul: Sel[]): Partial<Record<KolomBos, number>> {
  const out: Partial<Record<KolomBos, number>> = {}
  const dipakai = new Set<number>()
  // Urutan: kolom yang paling khas dulu agar "nama barang" tidak menyerobot "kode barang".
  for (const k of ['tanggal', 'kode', 'qty', 'nilai', 'kategori', 'nama'] as KolomBos[]) {
    const i = judul.findIndex((x, j) => !dipakai.has(j) && POLA[k].test(String(x ?? '').trim()))
    if (i >= 0) {
      out[k] = i
      dipakai.add(i)
    }
  }
  return out
}

/** Nilai sel sebagai angka (sel angka, atau teks "1.250.000" / "1,5"). */
export function selAngka(x: Sel): number | null {
  if (typeof x === 'number') return x
  const s = String(x ?? '').replace(/rp\.?|\s/gi, '')
  return s ? parseAngka(s) : null
}

/** Nilai sel sebagai tanggal ISO (sel tanggal Excel, "2026-12-01", "01/12/2026", "1-12-26"). */
export function selTanggal(x: Sel): string | null {
  if (typeof x === 'number') return x > 20000 && x < 80000 ? serialKeIso(x) : null
  const s = String(x ?? '').trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s)
  if (m) {
    const th = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${th}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}
