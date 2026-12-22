/**
 * NFR (Non Fuel Retail) SPBU: POS pelumas/LPG (bayar tunai), stok & penerimaan barang, sales hasil
 * unggah dari BOS, dan tracking izin prinsip tenant NFR & BAK (Berita Acara Kesepakatan).
 * Semua disimpan sebagai catatan (lib/catatan.ts): nfr_produk, nfr_trx, nfr_stok, nfr_bos, izin.
 */
import type { Backend } from '@/lib/backend/types'
import type { Catatan } from '@/lib/catatan'
import { todayIso } from '@/lib/date'

export type KategoriNfr = 'pelumas' | 'lpg' | 'lainnya'
export const KATEGORI_NFR: { key: KategoriNfr; label: string }[] = [
  { key: 'pelumas', label: 'Pelumas' },
  { key: 'lpg', label: 'LPG' },
  { key: 'lainnya', label: 'Lainnya' },
]
export const labelKategori = (k: string) => KATEGORI_NFR.find((x) => x.key === k)?.label ?? 'Lainnya'

export interface ProdukNfr {
  nama: string
  kategori: KategoriNfr
  /** Kode barang di BOS (opsional), untuk mencocokkan data sales BOS. */
  kode: string
  satuan: string
  /** Harga jual per satuan (Rp). */
  harga: number
  aktif: boolean
  /** HPP/COGS per satuan dari BOS (Rp), opsional. */
  hpp?: number
}

export interface ItemNfr {
  produkId: string
  nama: string
  kategori: KategoriNfr
  qty: number
  /** Harga per satuan saat transaksi (Rp); penerimaan/opname: 0. */
  harga: number
}

/** Satu transaksi penjualan POS (bayar tunai). */
export interface TrxNfr {
  items: ItemNfr[]
  total: number
  bayar: 'tunai'
  /** Uang diterima & kembalian (tunai). */
  diterima: number
  kembali: number
  kasir: string
  jam: string
  batal?: { oleh: string; alasan: string; at: string }
}

/** Penerimaan barang (stok bertambah) atau stock opname (stok fisik menggantikan stok sistem). */
export interface StokNfr {
  jenis: 'terima' | 'opname'
  items: ItemNfr[]
  /** Penerimaan: no. DO/faktur & pemasok. */
  noDok: string
  pemasok: string
  petugas: string
  jam: string
  catatan: string
}

/** Sales NFR satu tanggal hasil unggah file BOS. */
export interface BarisBos {
  kode: string
  nama: string
  kategori: string
  qty: number
  nilai: number
}
export interface BosHari {
  baris: BarisBos[]
  file: string
  diunggah: string
  oleh: string
}

export type Produk = Catatan<ProdukNfr>
export type Trx = Catatan<TrxNfr>
export type Stok = Catatan<StokNfr>

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`
export const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
export const jamKini = () => new Date().toTimeString().slice(0, 5)

/** Semua catatan satu jenis tanpa batas 5000 baris: dibaca per 31 hari. */
export async function muatRentang<T>(backend: Backend, jenis: 'nfr_trx' | 'nfr_stok' | 'nfr_bos', dari: string, sampai: string) {
  const out: Catatan<T>[] = []
  let a = new Date(`${dari}T00:00:00`)
  const akhir = new Date(`${sampai}T00:00:00`)
  while (a <= akhir) {
    const b = new Date(a)
    b.setDate(b.getDate() + 30)
    const ke = b > akhir ? akhir : b
    out.push(...(await backend.listCatatan<T>(jenis, todayIso(a), todayIso(ke))))
    a = new Date(ke)
    a.setDate(a.getDate() + 1)
  }
  return out
}

export interface PosisiStok {
  produkId: string
  stok: number
  /** Tanggal opname terakhir (dasar hitungan), null bila belum pernah opname. */
  opname: string | null
  terima: number
  jual: number
}

/**
 * Stok sistem per produk = stok fisik opname terakhir + penerimaan sesudahnya − penjualan sesudahnya
 * (transaksi batal tidak dihitung). Tanpa opname: semua penerimaan − semua penjualan.
 * Urutan memakai waktu simpan (createdAt) agar transaksi di hari opname tetap tepat.
 */
export function hitungStok(produk: Produk[], stok: Stok[], trx: Trx[]): Map<string, PosisiStok> {
  const out = new Map<string, PosisiStok>()
  for (const p of produk) out.set(p.id, { produkId: p.id, stok: 0, opname: null, terima: 0, jual: 0 })
  const dasar = new Map<string, number>()
  const urut = [...stok].sort((a, b) => a.createdAt - b.createdAt)
  for (const s of urut) {
    if (s.data.jenis !== 'opname') continue
    for (const it of s.data.items) {
      const x = out.get(it.produkId)
      if (!x) continue
      x.stok = it.qty
      x.opname = s.tanggal
      x.terima = 0
      dasar.set(it.produkId, s.createdAt)
    }
  }
  for (const s of urut) {
    if (s.data.jenis !== 'terima') continue
    for (const it of s.data.items) {
      const x = out.get(it.produkId)
      if (!x || s.createdAt < (dasar.get(it.produkId) ?? 0)) continue
      x.stok += it.qty
      x.terima += it.qty
    }
  }
  for (const t of trx) {
    if (t.data.batal) continue
    for (const it of t.data.items) {
      const x = out.get(it.produkId)
      if (!x || t.createdAt < (dasar.get(it.produkId) ?? 0)) continue
      x.stok -= it.qty
      x.jual += it.qty
    }
  }
  return out
}

/** Tanggal paling awal yang perlu dibaca untuk menghitung stok (opname terakhir tertua). */
export function awalHitung(produk: Produk[], stok: Stok[]) {
  const terakhir = new Map<string, string>()
  for (const s of stok) if (s.data.jenis === 'opname') for (const it of s.data.items) if ((terakhir.get(it.produkId) ?? '') < s.tanggal) terakhir.set(it.produkId, s.tanggal)
  const aktif = produk.filter((p) => p.data.aktif)
  if (!aktif.length || aktif.some((p) => !terakhir.has(p.id))) return '2020-01-01'
  return aktif.map((p) => terakhir.get(p.id)!).sort()[0]
}

// ---------- Rekap periode (harian / mingguan / bulanan) ----------

export type Periode = 'harian' | 'mingguan' | 'bulanan'
export const PERIODE: { key: Periode; label: string }[] = [
  { key: 'harian', label: 'Harian' },
  { key: 'mingguan', label: 'Mingguan' },
  { key: 'bulanan', label: 'Bulanan' },
]

/** Kunci periode: harian = tanggal, mingguan = Senin minggu itu, bulanan = YYYY-MM. */
export function kunciPeriode(iso: string, p: Periode) {
  if (p === 'harian') return iso
  if (p === 'bulanan') return iso.slice(0, 7)
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return todayIso(d)
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const tglPendek = (iso: string) => `${Number(iso.slice(8, 10))} ${BULAN[Number(iso.slice(5, 7)) - 1]}`
export function labelPeriode(k: string, p: Periode) {
  if (p === 'bulanan') return `${BULAN[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`
  if (p === 'harian') return `${tglPendek(k)} ${k.slice(0, 4)}`
  const d = new Date(`${k}T00:00:00`)
  d.setDate(d.getDate() + 6)
  return `${tglPendek(k)} – ${tglPendek(todayIso(d))}`
}

/** Rentang tanggal awal laporan untuk periode (harian 31 hari, mingguan 12 minggu, bulanan 12 bulan). */
export function rentangBawaan(p: Periode, hari = todayIso()) {
  const d = new Date(`${hari}T00:00:00`)
  if (p === 'harian') d.setDate(d.getDate() - 30)
  else if (p === 'mingguan') d.setDate(d.getDate() - 7 * 11 - ((d.getDay() + 6) % 7))
  else {
    d.setDate(1)
    d.setMonth(d.getMonth() - 11)
  }
  return { dari: todayIso(d), sampai: hari }
}

export interface BarisRekap {
  kunci: string
  qty: number
  nilai: number
  /** Nilai per kategori. */
  kategori: Record<string, number>
}

export function rekapPeriode(baris: { tanggal: string; kategori: string; qty: number; nilai: number }[], p: Periode): BarisRekap[] {
  const m = new Map<string, BarisRekap>()
  for (const b of baris) {
    const k = kunciPeriode(b.tanggal, p)
    const x = m.get(k) ?? { kunci: k, qty: 0, nilai: 0, kategori: {} }
    x.qty += b.qty
    x.nilai += b.nilai
    x.kategori[b.kategori] = (x.kategori[b.kategori] ?? 0) + b.nilai
    m.set(k, x)
  }
  return [...m.values()].sort((a, b) => b.kunci.localeCompare(a.kunci))
}

export function produkTerlaris(baris: { nama: string; qty: number; nilai: number }[], n = 10) {
  const m = new Map<string, { nama: string; qty: number; nilai: number }>()
  for (const b of baris) {
    const k = b.nama.trim().toUpperCase()
    const x = m.get(k) ?? { nama: b.nama.trim(), qty: 0, nilai: 0 }
    x.qty += b.qty
    x.nilai += b.nilai
    m.set(k, x)
  }
  return [...m.values()].sort((a, b) => b.nilai - a.nilai).slice(0, n)
}

/** Tebak kategori dari nama barang BOS. */
export function tebakKategori(nama: string, kategoriFile = ''): string {
  const s = `${kategoriFile} ${nama}`.toLowerCase()
  if (/lpg|elpiji|bright\s*gas|gas\s*\d|5[.,]5\s*kg|12\s*kg|3\s*kg/.test(s)) return 'lpg'
  if (/pelumas|oli|lubri|fastron|enduro|mesran|prima\s*xp|meditran|rored|turalik|federal/.test(s)) return 'pelumas'
  return 'lainnya'
}

/** Satu baris daftar barang + stok (Stock On Hand) dari BOS. */
export interface BarisSoh {
  kode: string
  nama: string
  kategoriFile: string
  stok: number
  satuan: string
  hpp: number
}

/**
 * Baca file SOH BOS (kolom Item ID, Item Name, CategoryName, Stock, Base UOM, COGS/HPP).
 * Baris judul dicari otomatis; baris total/nama SPBU dilewati.
 */
export function bacaSoh(baris: (string | number | null)[][]): BarisSoh[] {
  const teks = (x: unknown) => String(x ?? '').trim()
  const j = baris.slice(0, 15).findIndex((r) => r.some((x) => /item\s*name|nama\s*barang/i.test(teks(x))) && r.some((x) => /^(stock|stok)/i.test(teks(x))))
  if (j < 0) throw new Error('Kolom "Item Name" dan "Stock" tidak ditemukan. Pastikan file adalah laporan Stock On Hand dari BOS.')
  const kepala = baris[j].map(teks)
  const cari = (re: RegExp) => kepala.findIndex((x) => re.test(x))
  const k = { kode: cari(/item\s*id|kode|sku/i), nama: cari(/item\s*name|nama\s*barang/i), kat: cari(/categ|kategori/i), stok: cari(/^(stock|stok)/i), sat: cari(/uom|satuan/i), hpp: cari(/cogs|hpp/i) }
  const angkaSel = (x: unknown) => (typeof x === 'number' ? x : Number(teks(x).replace(/\./g, '').replace(',', '.')) || 0)
  const out: BarisSoh[] = []
  for (const r of baris.slice(j + 1)) {
    const nama = teks(r[k.nama])
    const kode = k.kode >= 0 ? teks(r[k.kode]) : ''
    if (!nama || /^(grand\s*)?total$/i.test(nama)) continue
    out.push({ kode, nama, kategoriFile: k.kat >= 0 ? teks(r[k.kat]) : '', stok: angkaSel(r[k.stok]), satuan: (k.sat >= 0 ? teks(r[k.sat]) : '').toLowerCase() || 'pcs', hpp: k.hpp >= 0 ? angkaSel(r[k.hpp]) : 0 })
  }
  return out
}

// ---------- Izin prinsip tenant NFR & BAK ----------

export type JenisIzin = 'izin_prinsip' | 'bak'
export const JENIS_IZIN: { key: JenisIzin; label: string; pendek: string }[] = [
  { key: 'izin_prinsip', label: 'Izin Prinsip Tenant NFR', pendek: 'Izin Prinsip' },
  { key: 'bak', label: 'BAK (Berita Acara Kesepakatan)', pendek: 'BAK' },
]

export type StatusPengajuan = 'belum' | 'persiapan' | 'diajukan' | 'diproses' | 'disetujui' | 'ditolak'
export const STATUS_PENGAJUAN: { key: StatusPengajuan; label: string }[] = [
  { key: 'belum', label: 'Belum diajukan' },
  { key: 'persiapan', label: 'Persiapan dokumen' },
  { key: 'diajukan', label: 'Diajukan' },
  { key: 'diproses', label: 'Diproses' },
  { key: 'disetujui', label: 'Disetujui' },
  { key: 'ditolak', label: 'Ditolak' },
]
export const labelStatus = (k: string) => STATUS_PENGAJUAN.find((x) => x.key === k)?.label ?? 'Belum diajukan'

export interface ProgresIzin {
  tanggal: string
  status: StatusPengajuan
  catatan: string
  oleh: string
}

export interface IzinData {
  jenis: JenisIzin
  tenant: string
  usaha: string
  nomor: string
  /** Pihak/instansi yang menerbitkan atau menandatangani. */
  penerbit: string
  mulai: string
  /** Tanggal berakhir (juga disimpan di kolom tanggal). */
  berakhir: string
  pic: string
  status: StatusPengajuan
  progres: ProgresIzin[]
  catatan: string
  /** Data tenant (opsional, data lama tanpa kolom ini). */
  brand?: string
  hargaSewa?: number
  satuanSewa?: 'bulan' | 'tahun'
  sewaMulai?: string
  sewaAkhir?: string
  jenisTenant?: string
  tipeBrand?: TipeBrand
  kepemilikan?: string
  /** Tanggal berakhir dokumen pasangan: BAK (pada izin prinsip) atau izin prinsip (pada BAK). */
  berakhirLain?: string
}

export type TipeBrand = 'umkm' | 'lokal' | 'nasional' | 'internasional'
export const TIPE_BRAND: { key: TipeBrand; label: string }[] = [
  { key: 'umkm', label: 'UMKM' },
  { key: 'lokal', label: 'Lokal' },
  { key: 'nasional', label: 'Nasional' },
  { key: 'internasional', label: 'Internasional' },
]
export const JENIS_TENANT_SARAN = ['Minimarket', 'F&B / kafe / resto', 'ATM / perbankan', 'Bengkel / ganti oli', 'Cuci kendaraan', 'Toko retail', 'Laundry', 'Lainnya']

/** Lama sewa dalam bulan dari tanggal mulai–akhir (dibulatkan). */
export function lamaSewaBulan(mulai?: string, akhir?: string) {
  if (!mulai || !akhir || akhir < mulai) return null
  const a = new Date(`${mulai}T00:00:00`)
  const b = new Date(`${akhir}T00:00:00`)
  return Math.max(1, Math.round((b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() - a.getDate()) / 30))
}
export const teksLama = (bln: number) => (bln % 12 === 0 ? `${bln / 12} tahun` : bln > 12 ? `${Math.floor(bln / 12)} tahun ${bln % 12} bulan` : `${bln} bulan`)

export type Izin = Catatan<IzinData>

export const sisaHari = (berakhir: string, hari = todayIso()) => Math.round((Date.parse(`${berakhir}T00:00:00`) - Date.parse(`${hari}T00:00:00`)) / 86400_000)

/** Kondisi masa berlaku: berakhir (lewat), segera (≤ 90 hari), berlaku. */
export function kondisiIzin(i: IzinData, hari = todayIso()): { kode: 'berakhir' | 'segera' | 'berlaku'; sisa: number; teks: string } {
  const sisa = sisaHari(i.berakhir, hari)
  if (sisa < 0) return { kode: 'berakhir', sisa, teks: `Berakhir ${-sisa} hari lalu` }
  if (sisa === 0) return { kode: 'segera', sisa, teks: 'Berakhir hari ini' }
  if (sisa <= 90) return { kode: 'segera', sisa, teks: `${sisa} hari lagi` }
  return { kode: 'berlaku', sisa, teks: `${sisa} hari lagi` }
}
