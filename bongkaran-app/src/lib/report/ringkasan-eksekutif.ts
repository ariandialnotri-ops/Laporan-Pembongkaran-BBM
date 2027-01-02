/**
 * Executive Summary dashboard (PDF A4 horizontal): ringkasan seluruh dashboard pada periode terpilih —
 * scorecard status KPI, sorotan otomatis, angka bongkaran & losses, tabel KPI per modul dengan perubahan dan
 * garis tren, ranking losses per supir, serta daftar tindak lanjut. Semua digambar vektor (tajam saat dicetak).
 */
import { jsPDF } from 'jspdf'
import { capaianKpi, type Kpi, type StatusKpi } from '@/lib/kpi'
import type { GrupLoss } from '@/lib/losses'
import { BATAS_DISCHARGE_PCT, KATEGORI_ANOMALI, type Anomali, type KualitasProduk, type StatusAparUnit, type StopProduk } from '@/lib/anomali'
import { cekBatal, type Lapor } from '@/lib/ekspor'
import { rincianManPower, type ProfilSpbu } from '@/lib/profil-spbu'
import { kodeProduk, warnaProduk } from '@/lib/warna-produk'

type RGB = [number, number, number]
const NAVY: RGB = [11, 42, 107]
const BIRU: RGB = [30, 111, 224]
const HIJAU: RGB = [12, 163, 12]
const KUNING: RGB = [217, 144, 0]
const MERAH: RGB = [208, 59, 59]
const ABU: RGB = [90, 102, 128]
const ABU_MUDA: RGB = [154, 160, 166]
const TINTA: RGB = [27, 37, 55]
const GARIS: RGB = [213, 221, 234]
const LATAR: RGB = [244, 247, 251]
const PUTIH: RGB = [255, 255, 255]

const PW = 841.89
const PH = 595.28
const M = 36
const LEBAR = PW - M * 2
const BAWAH = PH - 44

const WARNA_STATUS: Record<StatusKpi, RGB> = { ok: HIJAU, pengingat: KUNING, anomali: MERAH, kosong: ABU_MUDA }
const LABEL_STATUS: Record<StatusKpi, string> = { ok: 'Capai target', pengingat: 'Mendekati target', anomali: 'Di bawah target', kosong: 'Belum ada data' }

export interface ModulRingkasan {
  judul: string
  kini: Kpi[]
  lalu: Kpi[] | null
}

export interface LossRingkasan {
  judul: string
  total: number
  pct: number | null
  n: number
  nLoss: number
  /** Supir dengan loss bersih terbesar (sudah diurutkan). */
  top: GrupLoss[]
}

export interface RingkasanInput {
  spbu: string
  periode: string
  dibuat: Date
  /** Logo HERMES (PNG dataURL). */
  logo?: string
  bongkar: { jumlah: number; volume: number; anomali: number; produk: { produk: string; volume: number; n?: number }[] }
  modul: ModulRingkasan[]
  losses: LossRingkasan[]
  anomali: Anomali[]
  produk: KualitasProduk[]
  apar: StatusAparUnit[]
  tren: { label: string; judul: string; value: number | null }[]
  stop: StopProduk[]
  profil: ProfilSpbu
}

export type NamaIkon = 'apar' | 'apab' | 'orang' | 'pompa' | 'nozzle' | 'pulau' | 'tetes' | 'lencana' | 'tangki' | 'meter' | 'pai' | 'jam'

/** Ikon vektor sederhana di dalam lingkaran berwarna lembut (pengganti label teks). */
function ikon(d: jsPDF, nama: NamaIkon, cx: number, cy: number, r: number, c: RGB, latar = true) {
  const lembut: RGB = [Math.round(c[0] + (255 - c[0]) * 0.86), Math.round(c[1] + (255 - c[1]) * 0.86), Math.round(c[2] + (255 - c[2]) * 0.86)]
  if (latar) {
    d.setFillColor(...lembut)
    d.circle(cx, cy, r, 'F')
  }
  const s = r * 0.62
  d.setFillColor(...c)
  d.setDrawColor(...c)
  d.setLineWidth(Math.max(0.7, r * 0.11))
  d.setLineCap('round')
  switch (nama) {
    case 'apar':
      d.roundedRect(cx - s * 0.32, cy - s * 0.45, s * 0.64, s * 1.35, s * 0.2, s * 0.2, 'F')
      d.rect(cx - s * 0.14, cy - s * 0.75, s * 0.28, s * 0.3, 'F')
      d.line(cx - s * 0.35, cy - s * 0.78, cx + s * 0.4, cy - s * 0.78)
      d.line(cx + s * 0.14, cy - s * 0.6, cx + s * 0.6, cy - s * 0.2)
      d.line(cx + s * 0.6, cy - s * 0.2, cx + s * 0.6, cy + s * 0.45)
      break
    case 'apab':
      d.roundedRect(cx - s * 0.55, cy - s * 0.6, s * 0.75, s * 1.15, s * 0.18, s * 0.18, 'F')
      d.rect(cx - s * 0.3, cy - s * 0.85, s * 0.25, s * 0.25, 'F')
      d.line(cx + s * 0.2, cy - s * 0.35, cx + s * 0.75, cy - s * 0.35)
      d.line(cx - s * 0.85, cy + s * 0.62, cx + s * 0.85, cy + s * 0.62)
      d.circle(cx - s * 0.45, cy + s * 0.82, s * 0.18, 'F')
      d.circle(cx + s * 0.4, cy + s * 0.82, s * 0.18, 'F')
      break
    case 'orang':
      d.circle(cx, cy - s * 0.42, s * 0.48, 'F')
      d.ellipse(cx, cy + s * 0.72, s * 0.9, s * 0.5, 'F')
      break
    case 'pompa':
      d.roundedRect(cx - s * 0.6, cy - s * 0.75, s * 0.85, s * 1.5, s * 0.12, s * 0.12, 'F')
      d.setFillColor(...lembut)
      d.rect(cx - s * 0.45, cy - s * 0.58, s * 0.55, s * 0.4, 'F')
      d.line(cx + s * 0.25, cy - s * 0.3, cx + s * 0.6, cy - s * 0.1)
      d.line(cx + s * 0.6, cy - s * 0.1, cx + s * 0.6, cy + s * 0.55)
      break
    case 'nozzle':
      d.rect(cx - s * 0.7, cy - s * 0.4, s * 1.0, s * 0.42, 'F')
      d.line(cx + s * 0.3, cy - s * 0.2, cx + s * 0.75, cy + s * 0.15)
      d.line(cx - s * 0.35, cy, cx - s * 0.5, cy + s * 0.65)
      d.line(cx - s * 0.1, cy, cx - s * 0.05, cy + s * 0.35)
      break
    case 'pulau':
      d.roundedRect(cx - s * 0.85, cy + s * 0.25, s * 1.7, s * 0.4, s * 0.15, s * 0.15, 'F')
      d.rect(cx - s * 0.6, cy - s * 0.6, s * 0.4, s * 0.8, 'F')
      d.rect(cx + s * 0.2, cy - s * 0.6, s * 0.4, s * 0.8, 'F')
      break
    case 'tetes':
      d.triangle(cx, cy - s * 0.85, cx - s * 0.48, cy + s * 0.05, cx + s * 0.48, cy + s * 0.05, 'F')
      d.circle(cx, cy + s * 0.22, s * 0.52, 'F')
      break
    case 'lencana':
      d.circle(cx, cy - s * 0.1, s * 0.62, 'F')
      d.triangle(cx - s * 0.4, cy + s * 0.3, cx - s * 0.1, cy + s * 0.9, cx - s * 0.05, cy + s * 0.35, 'F')
      d.triangle(cx + s * 0.4, cy + s * 0.3, cx + s * 0.1, cy + s * 0.9, cx + s * 0.05, cy + s * 0.35, 'F')
      d.setDrawColor(255, 255, 255)
      d.line(cx - s * 0.28, cy - s * 0.1, cx - s * 0.05, cy + s * 0.12)
      d.line(cx - s * 0.05, cy + s * 0.12, cx + s * 0.3, cy - s * 0.3)
      break
    case 'tangki':
      d.rect(cx - s * 0.6, cy - s * 0.5, s * 1.2, s * 1.0, 'F')
      d.ellipse(cx, cy - s * 0.5, s * 0.6, s * 0.22, 'F')
      d.ellipse(cx, cy + s * 0.5, s * 0.6, s * 0.22, 'F')
      d.setDrawColor(...lembut)
      d.ellipse(cx, cy - s * 0.5, s * 0.6, s * 0.22, 'S')
      break
    case 'meter':
      d.circle(cx, cy, s * 0.8, 'S')
      d.line(cx, cy, cx + s * 0.45, cy - s * 0.4)
      d.circle(cx, cy, s * 0.14, 'F')
      break
    case 'pai':
      d.circle(cx, cy, s * 0.8, 'F')
      d.setFillColor(...lembut)
      d.triangle(cx, cy, cx, cy - s * 0.85, cx + s * 0.85, cy - s * 0.1, 'F')
      break
    case 'jam':
      d.circle(cx, cy, s * 0.8, 'S')
      d.line(cx, cy, cx, cy - s * 0.5)
      d.line(cx, cy, cx + s * 0.38, cy + s * 0.12)
      break
  }
  d.setLineCap('butt')
}

/** jsPDF (helvetica) hanya memuat karakter WinAnsi: ganti simbol yang tidak tersedia. */
const aman = (s: string) =>
  s
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/−/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF–—•…]/g, '')

const fmt = (n: number, d = 0) => n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })
const bertanda = (n: number, d = 0, sat = '') => `${n > 0 ? '+' : ''}${fmt(n, d)}${sat}`
const tgl = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`

/** Perubahan terhadap periode sebelumnya; baik bila searah `arah`. */
function delta(k: Kpi, lalu?: Kpi) {
  if (k.angka === null || !lalu || lalu.angka === null) return null
  const d = Math.round((k.angka - lalu.angka) * 10) / 10
  return { d, baik: d === 0 ? null : k.arah === 'naik' ? d > 0 : d < 0 }
}

class Lembar {
  doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4', compress: true })
  y = M
  halaman = 0
  judul: string
  constructor(judul: string) {
    this.judul = judul
  }

  warnaIsi(c: RGB) {
    this.doc.setFillColor(c[0], c[1], c[2])
  }
  warnaGaris(c: RGB) {
    this.doc.setDrawColor(c[0], c[1], c[2])
  }
  warnaTeks(c: RGB) {
    this.doc.setTextColor(c[0], c[1], c[2])
  }
  teks(s: string, x: number, y: number, o: { size?: number; bold?: boolean; warna?: RGB; align?: 'left' | 'right' | 'center'; maxW?: number } = {}) {
    const d = this.doc
    d.setFont('helvetica', o.bold ? 'bold' : 'normal')
    d.setFontSize(o.size ?? 9.5)
    this.warnaTeks(o.warna ?? TINTA)
    const isi = o.maxW ? (d.splitTextToSize(aman(s), o.maxW) as string[]) : aman(s)
    d.text(isi, x, y, { align: o.align ?? 'left' })
    return Array.isArray(isi) ? isi.length : 1
  }
  baris(s: string, maxW: number, size: number) {
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(size)
    return (this.doc.splitTextToSize(aman(s), maxW) as string[]).length
  }
  kotak(x: number, y: number, w: number, h: number, isi: RGB, r = 6, garis?: RGB) {
    this.warnaIsi(isi)
    if (garis) {
      this.warnaGaris(garis)
      this.doc.setLineWidth(0.6)
      this.doc.roundedRect(x, y, w, h, r, r, 'FD')
    } else this.doc.roundedRect(x, y, w, h, r, r, 'F')
  }

  baru() {
    if (this.halaman++) this.doc.addPage()
    this.warnaIsi(LATAR)
    this.doc.rect(0, 0, PW, PH, 'F')
    this.y = M
  }
  /** Kepala halaman isi (bukan sampul). */
  kepala(judulBagian: string, sub: string) {
    this.baru()
    this.teks(judulBagian, M, M + 16, { size: 17, bold: true, warna: NAVY })
    const n = this.teks(sub, M, M + 32, { size: 9, warna: ABU, maxW: LEBAR })
    this.y = M + 40 + n * 11
  }
  muat(h: number) {
    return this.y + h <= BAWAH
  }
  kaki() {
    const n = this.doc.getNumberOfPages()
    for (let i = 1; i <= n; i++) {
      this.doc.setPage(i)
      this.teks(`HERMES · ${this.judul}`, M, PH - 22, { size: 7.5, warna: ABU })
      this.teks(`Halaman ${i} dari ${n}`, PW - M, PH - 22, { size: 7.5, warna: ABU, align: 'right' })
    }
  }

  /** Pie progres KPI (vektor): cincin terisi searah jarum jam dari atas, persen di sampingnya. */
  pieProgres(persen: number | null, x: number, y: number, r: number, c: RGB) {
    if (persen === null) {
      this.teks('-', x + r, y + 3, { size: 8, warna: ABU_MUDA, align: 'center' })
      return
    }
    const cx = x + r
    this.warnaIsi([228, 221, 209])
    this.doc.circle(cx, y, r, 'F')
    this.warnaIsi(c)
    if (persen >= 99.95) this.doc.circle(cx, y, r, 'F')
    else if (persen > 0) {
      const n = Math.max(2, Math.ceil(persen / 2))
      const titik = Array.from({ length: n + 1 }, (_, i) => ((i / n) * persen * Math.PI * 2) / 100).map((s) => [cx + r * Math.sin(s), y - r * Math.cos(s)])
      const semua = [[cx, y], ...titik]
      this.doc.lines(semua.slice(1).map((q, i) => [q[0] - semua[i][0], q[1] - semua[i][1]]), cx, y, [1, 1], 'F', true)
    }
    this.warnaIsi(PUTIH)
    this.doc.circle(cx, y, r * 0.52, 'F')
    this.teks(`${Math.round(persen)}%`, x + r * 2 + 6, y + 3, { size: 8.5, bold: true })
  }
}

/** Sorotan otomatis dari angka (tanpa penilaian subjektif). */
function sorotan(inp: RingkasanInput, semua: { k: Kpi; lalu?: Kpi }[]) {
  const out: { warna: RGB; teks: string }[] = []
  if (inp.bongkar.jumlah)
    out.push({
      warna: BIRU,
      teks: `${fmt(inp.bongkar.jumlah)} bongkaran BBM selesai, ${fmt(inp.bongkar.volume)} L diterima${inp.bongkar.anomali ? `; ${inp.bongkar.anomali} ditutup dengan temuan` : ''}.`,
    })
  for (const l of inp.losses)
    if (l.n)
      out.push({
        warna: l.total < 0 ? MERAH : HIJAU,
        teks: `${l.judul}: ${bertanda(l.total, 0, ' L')}${l.pct !== null ? ` (${bertanda(l.pct, 2, '%')} dari DO)` : ''}; ${l.nLoss} dari ${l.n} bongkaran mengalami loss${l.top[0] && l.top[0].total < 0 ? `, terbesar ${l.top[0].label} ${bertanda(l.top[0].total, 0, ' L')}` : ''}.`,
      })
  const anomali = semua.filter((x) => x.k.status === 'anomali')
  if (anomali.length)
    out.push({ warna: MERAH, teks: `${anomali.length} KPI di bawah target: ${anomali.slice(0, 3).map((x) => `${x.k.label} ${x.k.nilai} (target ${x.k.target})`).join('; ')}${anomali.length > 3 ? '; …' : ''}.` })
  const membaik = semua
    .map((x) => ({ ...x, dl: delta(x.k, x.lalu) }))
    .filter((x) => x.dl && x.dl.baik)
    .sort((a, b) => Math.abs(b.dl!.d) - Math.abs(a.dl!.d))
  if (membaik[0]) out.push({ warna: HIJAU, teks: `Perbaikan terbesar: ${membaik[0].k.label} ${membaik[0].k.nilai} (${bertanda(membaik[0].dl!.d, 1, membaik[0].k.satuanDelta)} dari periode sebelumnya).` })
  const ok = semua.filter((x) => x.k.status === 'ok').length
  const dinilai = semua.filter((x) => x.k.status !== 'kosong').length
  if (dinilai) out.push({ warna: NAVY, teks: `${ok} dari ${dinilai} KPI yang terukur sudah mencapai target (${Math.round((ok / dinilai) * 100)}%).` })
  return out
}

export async function buatRingkasanEksekutif(inp: RingkasanInput, filename: string, lapor: Lapor) {
  const L = new Lembar(`Executive Summary · ${inp.spbu} · ${inp.periode}`)
  const d = L.doc
  d.setProperties({ title: `Executive Summary ${inp.spbu} ${inp.periode}`, subject: 'Executive Summary dashboard SPBU', creator: 'HERMES' })
  const semua = inp.modul.flatMap((m) => m.kini.map((k) => ({ k, lalu: m.lalu?.find((x) => x.id === k.id) })))
  const hitung = (st: StatusKpi) => semua.filter((x) => x.k.status === st).length

  // ================= Halaman 1: sampul + profil SPBU =================
  lapor(20, 'Menyusun halaman ringkasan')
  L.baru()
  // Header glassmorph: latar navy dengan cahaya warna brand, lalu kartu kaca bening di atasnya.
  L.warnaIsi(NAVY)
  d.rect(0, 0, PW, 124, 'F')
  const kaca = (opacity: number) => d.setGState(new (d as unknown as { GState: new (o: { opacity: number }) => unknown }).GState({ opacity }) as never)
  const orb = (x: number, y: number, r: number, c: RGB, o: number) => {
    kaca(o)
    L.warnaIsi(c)
    d.circle(x, y, r, 'F')
  }
  orb(PW - 70, 20, 120, [30, 136, 255], 0.55)
  orb(PW - 200, 125, 80, [126, 211, 33], 0.35)
  orb(80, 125, 70, [255, 59, 59], 0.28)
  orb(250, -20, 70, [30, 136, 255], 0.35)
  // Potong cahaya yang melewati batas header.
  kaca(1)
  L.warnaIsi(LATAR)
  d.rect(0, 124, PW, PH - 124, 'F')
  kaca(0.14)
  L.warnaIsi(PUTIH)
  d.roundedRect(M - 8, 16, LEBAR + 16, 94, 16, 16, 'F')
  kaca(0.45)
  L.warnaGaris(PUTIH)
  d.setLineWidth(0.8)
  d.roundedRect(M - 8, 16, LEBAR + 16, 94, 16, 16, 'S')
  kaca(1)
  if (inp.logo) {
    L.kotak(M + 8, 30, 50, 50, PUTIH, 13)
    d.addImage(inp.logo, 'PNG', M + 13, 35, 40, 40)
  }
  L.teks('EXECUTIVE SUMMARY', M + 72, 40, { size: 9, bold: true, warna: [157, 230, 90] })
  L.teks('Ringkasan Kinerja SPBU', M + 72, 62, { size: 20, bold: true, warna: PUTIH })
  L.teks(inp.spbu, M + 72, 78, { size: 11, warna: [214, 228, 252] })
  kaca(0.18)
  L.warnaIsi(PUTIH)
  d.roundedRect(M + 68, 85, 250, 18, 9, 9, 'F')
  kaca(1)
  L.teks(`Periode: ${inp.periode}`, M + 78, 97.5, { size: 8.5, bold: true, warna: PUTIH })
  L.teks(`Dibuat ${tgl(inp.dibuat)}`, PW - M - 6, 97.5, { size: 8.5, warna: [214, 228, 252], align: 'right' })
  L.teks('One Ecosystem. Every Operation. Total Control.', PW - M - 6, 40, { size: 8.5, warna: [214, 228, 252], align: 'right' })

  L.y = 136
  lapor(22, 'Menyusun profil SPBU')
  halamanProfil(L, inp, true)

  // ================= Halaman 2: ringkasan KPI =================
  lapor(26, 'Menyusun ringkasan KPI')
  L.kepala('Ringkasan KPI', inp.periode)
  let y = L.y + 4
  const tglId = (t: string) => t.split('-').reverse().join('/')
  // Status KPI (kiri) dan angka utama (kanan) dalam satu baris.
  const wl = LEBAR * 0.44
  const xr = M + wl + 18
  const wr = LEBAR - wl - 18
  L.teks('Status KPI periode ini', M, y, { size: 12, bold: true, warna: NAVY })
  L.teks('Angka utama', xr, y, { size: 12, bold: true, warna: NAVY })
  y += 12
  const kartu: [StatusKpi, string][] = [
    ['ok', 'Capai target'],
    ['pengingat', 'Mendekati target'],
    ['anomali', 'Di bawah target'],
    ['kosong', 'Belum ada data'],
  ]
  const lk = (wl - 3 * 8) / 4
  kartu.forEach(([st, label], i) => {
    const x = M + i * (lk + 8)
    L.kotak(x, y, lk, 58, PUTIH, 8, GARIS)
    L.warnaIsi(WARNA_STATUS[st])
    d.circle(x + 12, y + 15, 3.5, 'F')
    L.teks(label, x + 20, y + 18, { size: 7.5, warna: ABU, maxW: lk - 24 })
    L.teks(String(hitung(st)), x + 10, y + 46, { size: 20, bold: true, warna: st === 'kosong' ? ABU : WARNA_STATUS[st] })
    L.teks('KPI', x + 10 + d.getTextWidth(String(hitung(st))) + 5, y + 46, { size: 8.5, warna: ABU })
  })
  const angka: { label: string; nilai: string; sub: string; warna: RGB }[] = [
    { label: 'Volume BBM diterima', nilai: `${fmt(inp.bongkar.volume)} L`, sub: `${inp.bongkar.jumlah} bongkaran`, warna: NAVY },
    ...inp.losses.map((l) => ({ label: l.judul, nilai: l.n ? bertanda(l.total, 0, ' L') : '-', sub: l.n ? `${l.pct !== null ? bertanda(l.pct, 2, '%') + ' dari DO · ' : ''}${l.nLoss}/${l.n} loss` : 'belum ada data', warna: l.total < 0 ? MERAH : HIJAU })),
  ]
  const la = (wr - (angka.length - 1) * 8) / angka.length
  angka.forEach((a, i) => {
    const x = xr + i * (la + 8)
    L.kotak(x, y, la, 58, PUTIH, 8, GARIS)
    L.teks(a.label, x + 10, y + 16, { size: 8, warna: ABU })
    L.teks(a.nilai, x + 10, y + 37, { size: 15, bold: true, warna: a.warna })
    L.teks(a.sub, x + 10, y + 50, { size: 7, warna: ABU, maxW: la - 16 })
  })
  y += 64
  // Bilah komposisi status (identitas juga di label kartu, tidak hanya warna).
  const total = semua.length || 1
  let bx = M
  for (const [st] of kartu) {
    const w = (hitung(st) / total) * wl
    if (w <= 0) continue
    L.warnaIsi(WARNA_STATUS[st])
    d.rect(bx, y, Math.max(0, w - 2), 6, 'F')
    bx += w
  }
  y += 18
  // Komposisi volume per produk (bilah bertumpuk + legenda teks).
  if (inp.bongkar.produk.length && inp.bongkar.volume > 0) {
    const WP: RGB[] = [[42, 120, 214], [27, 175, 122], [237, 161, 0], [98, 80, 214], [227, 73, 72], [235, 104, 52]]
    let px = M
    inp.bongkar.produk.forEach((p, i) => {
      const w = (p.volume / inp.bongkar.volume) * LEBAR
      L.warnaIsi(WP[i % WP.length])
      d.rect(px, y, Math.max(0, w - 2), 10, 'F')
      px += w
    })
    y += 16
    // Volume per produk: ubin liter, jumlah bongkaran, porsi.
    const kol = Math.min(5, inp.bongkar.produk.length)
    const wv = (LEBAR - (kol - 1) * 6) / kol
    inp.bongkar.produk.forEach((p, i) => {
      if (i && i % kol === 0) y += 44
      const x = M + (i % kol) * (wv + 6)
      L.kotak(x, y, wv, 38, PUTIH, 5, GARIS)
      L.warnaIsi(WP[i % WP.length])
      d.circle(x + 9, y + 11, 3, 'F')
      L.teks(p.produk, x + 16, y + 13, { size: 7.5, bold: true, warna: ABU, maxW: wv - 22 })
      L.teks(`${fmt(p.volume)} L`, x + 8, y + 25, { size: 10, bold: true, warna: TINTA })
      L.teks(`${p.n ?? 0} bongkar · ${((q) => (q > 0 && q < 1 ? '<1' : Math.round(q)))((p.volume / inp.bongkar.volume) * 100)}%`, x + 8, y + 34, { size: 6.5, warna: ABU })
    })
    y += 38
    y += 18
  }

  // Sorotan (pindah halaman bila tidak muat di sampul).
  const sor = sorotan(inp, semua)
  const tinggiSor = sor.reduce((h, s) => h + L.baris(s.teks, LEBAR - 40, 9.5) * 12.5 + 8, 16)
  if (y + 16 + tinggiSor > BAWAH) {
    L.kepala('Sorotan & capaian KPI', inp.periode)
    y = L.y - 6
  }
  y += 6
  L.teks('Sorotan', M, y, { size: 12, bold: true, warna: NAVY })
  y += 10
  L.kotak(M, y, LEBAR, tinggiSor, PUTIH, 8, GARIS)
  let sy = y + 20
  for (const s of sor) {
    L.warnaIsi(s.warna)
    d.circle(M + 16, sy - 3.5, 3.5, 'F')
    const n = L.teks(s.teks, M + 28, sy, { size: 9.5, maxW: LEBAR - 40 })
    sy += n * 12.5 + 8
  }
  L.y = y + tinggiSor + 14

  // Capaian per modul (bilah: hijau capai, kuning mendekati, merah di bawah target, abu belum ada data).
  const modulAda = inp.modul.filter((m) => m.kini.length)
  if (modulAda.length && L.muat(40 + modulAda.length * 34)) {
    L.teks('Capaian KPI per modul', M, L.y + 6, { size: 12, bold: true, warna: NAVY })
    L.y += 18
    for (const m of modulAda) {
      const n = m.kini.length
      const jumlah = (st: StatusKpi) => m.kini.filter((k) => k.status === st).length
      L.kotak(M, L.y, LEBAR, 28, PUTIH, 6, GARIS)
      L.teks(m.judul, M + 12, L.y + 18, { size: 9.5, bold: true })
      const xb = M + 200
      const wb = LEBAR - 200 - 110
      let px = xb
      for (const st of ['ok', 'pengingat', 'anomali', 'kosong'] as StatusKpi[]) {
        const w = (jumlah(st) / n) * wb
        if (w <= 0) continue
        L.warnaIsi(WARNA_STATUS[st])
        d.rect(px, L.y + 10, Math.max(0, w - 1.5), 8, 'F')
        px += w
      }
      L.teks(`${jumlah('ok')}/${n - jumlah('kosong')} capai target`, PW - M - 12, L.y + 18, { size: 8.5, bold: true, warna: ABU, align: 'right' })
      L.y += 34
    }
  }

  // ================= KPI per modul =================
  lapor(35, 'Menyusun tabel KPI per modul')
  L.kepala('KPI per modul', `Nilai periode ini, perubahan terhadap periode sebelumnya yang sama panjang, target, dan capaian · ${inp.periode}`)
  const kol = { status: M + 8, label: M + 22, nilai: M + 250, delta: M + 318, target: M + 376, capaian: M + 458 }
  for (const m of inp.modul) {
    if (!m.kini.length) continue
    // Satu kelompok KPI diusahakan utuh dalam satu halaman.
    const tinggiGrup = 44 + m.kini.length * 30
    if (!L.muat(Math.min(tinggiGrup, BAWAH - M - 70))) L.kepala(`KPI per modul · ${m.judul}`, inp.periode)
    // Kepala modul
    L.kotak(M, L.y, LEBAR, 24, NAVY, 6)
    L.teks(m.judul, M + 10, L.y + 16, { size: 10.5, bold: true, warna: PUTIH })
    const okM = m.kini.filter((k) => k.status === 'ok').length
    L.teks(`${okM} dari ${m.kini.filter((k) => k.status !== 'kosong').length} capai target`, PW - M - 10, L.y + 16, { size: 8.5, warna: [202, 220, 252], align: 'right' })
    L.y += 30
    L.teks('KPI', kol.label, L.y + 8, { size: 7.5, bold: true, warna: ABU })
    L.teks('Nilai', kol.nilai, L.y + 8, { size: 7.5, bold: true, warna: ABU })
    L.teks('Perubahan', kol.delta, L.y + 8, { size: 7.5, bold: true, warna: ABU })
    L.teks('Target', kol.target, L.y + 8, { size: 7.5, bold: true, warna: ABU })
    L.teks('Capaian', kol.capaian, L.y + 8, { size: 7.5, bold: true, warna: ABU })
    L.y += 14
    m.kini.forEach((k, idx) => {
      const nLabel = L.baris(k.label, 220, 9)
      const nRinci = L.baris(k.rincian, 220, 7.5)
      const nTarget = L.baris(k.target, 70, 7.5)
      const h = Math.max(30, 10 + nLabel * 11 + nRinci * 9, 12 + nTarget * 9)
      if (!L.muat(h)) {
        L.kepala('KPI per modul (lanjutan)', `${m.judul} · ${inp.periode}`)
      }
      if (idx % 2 === 0) L.kotak(M, L.y, LEBAR, h, [250, 251, 253], 0)
      L.warnaIsi(WARNA_STATUS[k.status])
      d.circle(kol.status, L.y + 11, 3.5, 'F')
      L.teks(k.label, kol.label, L.y + 13, { size: 9, bold: true, maxW: 220 })
      L.teks(k.rincian, kol.label, L.y + 13 + nLabel * 11, { size: 7.5, warna: ABU, maxW: 220 })
      L.teks(k.nilai, kol.nilai, L.y + 14, { size: 11, bold: true, warna: k.status === 'anomali' ? MERAH : k.status === 'pengingat' ? KUNING : TINTA })
      const dl = delta(k, m.lalu?.find((x) => x.id === k.id))
      L.teks(dl ? bertanda(dl.d, 1, k.satuanDelta) : '-', kol.delta, L.y + 14, { size: 9, bold: !!dl, warna: !dl || dl.baik === null ? ABU : dl.baik ? HIJAU : MERAH })
      L.teks(k.target, kol.target, L.y + 13, { size: 7.5, warna: ABU, maxW: 70 })
      L.pieProgres(capaianKpi(k), kol.capaian, L.y + 14, 9, WARNA_STATUS[k.status])
      L.warnaGaris(GARIS)
      d.setLineWidth(0.4)
      d.line(M, L.y + h, PW - M, L.y + h)
      L.y += h
    })
    L.y += 16
  }

  // ================= Kualitas per produk, uji tera, APAR, stop penyaluran =================
  lapor(50, 'Menyusun kualitas per produk')
  L.kepala('Kualitas & uji tera per produk', `Hasil terbaru sampai akhir periode · ${inp.periode}`)
  const fmtD = (n: number | null | undefined) => (n === null || n === undefined ? '-' : fmt(n, 4))
  const lc = (LEBAR - 12) / 2
  for (let i = 0; i < inp.produk.length; i += 2) {
    const pasang = inp.produk.slice(i, i + 2)
    const tinggiKartu = (p: KualitasProduk) => 30 + 3 * 30 + (p.nozzle.length ? 16 + Math.ceil(p.nozzle.length / 3) * 44 : 0) + 8
    const h = Math.max(...pasang.map(tinggiKartu))
    if (!L.muat(h)) L.kepala('Kualitas & uji tera per produk (lanjutan)', inp.periode)
    pasang.forEach((p, j) => {
      const x = M + j * (lc + 12)
      let y = L.y
      L.kotak(x, y, lc, h, PUTIH, 8, GARIS)
      L.teks(p.produk, x + 12, y + 20, { size: 11.5, bold: true, warna: NAVY })
      y += 30
      const baris: [string, string, string, boolean | null][] = [
        ['Density harian', p.harian ? `D15 ${fmtD(p.harian.d15)}${p.harian.selisih !== null ? ` (${bertanda(p.harian.selisih, 4)})` : ''}` : 'Belum ada uji', p.harian ? p.harian.tanggal.split('-').reverse().join('/') : '', p.harian?.ok ?? null],
        ['Pasca penerimaan', p.pasca ? `D15 ${fmtD(p.pasca.d15)}${p.pasca.selisih !== null ? ` (${bertanda(p.pasca.selisih, 4)})` : ''}` : 'Belum ada uji', p.pasca ? `${p.pasca.tanggal.split('-').reverse().join('/')} · ${p.pasca.nopol}` : '', p.pasca?.ok ?? null],
        ['Kaleng sample', p.kaleng ? `D15 ${fmtD(p.kaleng.d15)} vs depot ${fmtD(p.kaleng.depot)}` : 'Belum ada data', p.kaleng ? `${p.kaleng.tanggal.split('-').reverse().join('/')} · ${p.kaleng.nopol}` : '', p.kaleng?.ok ?? null],
      ]
      for (const [l, v, t, ok] of baris) {
        L.kotak(x + 8, y, lc - 16, 26, [246, 248, 251], 5)
        L.teks(l, x + 14, y + 10, { size: 7.5, warna: ABU })
        L.teks(v, x + 14, y + 21, { size: 8.5, bold: true })
        if (t) L.teks(t, x + lc - 70, y + 10, { size: 6.5, warna: ABU, align: 'right' })
        L.teks(ok === null ? '-' : ok ? 'Sesuai' : 'Tidak sesuai', x + lc - 14, y + 17, { size: 8, bold: true, warna: ok === null ? ABU : ok ? HIJAU : MERAH, align: 'right' })
        y += 30
      }
      if (p.nozzle.length) {
        L.teks('Uji tera terbaru per nozzle', x + 12, y + 10, { size: 7.5, bold: true, warna: ABU })
        y += 16
        const wn = (lc - 16 - 2 * 6) / 3
        p.nozzle.forEach((n, k) => {
          const nx = x + 8 + (k % 3) * (wn + 6)
          const ny = y + Math.floor(k / 3) * 44
          L.kotak(nx, ny, wn, 40, n.status === 'lewat' ? [253, 236, 236] : n.status === 'ok' ? [232, 246, 236] : [244, 245, 248], 5)
          L.teks(`Nozzle ${n.nama}`, nx + 6, ny + 11, { size: 7, bold: true, warna: ABU })
          L.teks(n.ml ? `${n.ml} ml` : 'Belum diuji', nx + 6, ny + 23, { size: 9, bold: true, warna: n.status === 'lewat' ? MERAH : TINTA })
          L.teks(n.sertifikatSampai ? `Tera s/d ${n.sertifikatSampai.split('-').reverse().join('/')}` : 'Sertifikat belum diisi', nx + 6, ny + 34, { size: 6.5, warna: n.sertifikat === 'lewat' ? MERAH : ABU })
        })
      }
    })
    L.y += h + 12
  }

  // APAR & APAB: ubin per unit, bermasalah lebih dulu.
  const urutan = ['bermasalah', 'belum', 'sesuai']
  const unit = [...inp.apar].sort((a, b) => urutan.indexOf(a.status) - urutan.indexOf(b.status))
  if (!L.muat(70)) L.kepala('APAR & APAB', inp.periode)
  L.teks('APAR & APAB', M, L.y + 14, { size: 13, bold: true, warna: NAVY })
  const nSt = (st: string) => unit.filter((u) => u.status === st).length
  const nSk = unit.filter((u) => u.sertifikat.status === 'ok' || u.sertifikat.status === 'segera').length
  L.teks(`${nSt('bermasalah')} bermasalah · ${nSt('belum')} belum diperiksa · ${nSt('sesuai')} sesuai · sertifikat berlaku ${nSk}/${unit.length}`, PW - M, L.y + 14, { size: 8.5, warna: ABU, align: 'right' })
  L.y += 24
  if (!unit.length) {
    L.teks('Belum ada unit APAR/APAB di data utama.', M, L.y + 10, { size: 9, warna: ABU })
    L.y += 22
  }
  const wu = (LEBAR - 3 * 8) / 4
  for (let i = 0; i < unit.length; i += 4) {
    if (!L.muat(58)) L.kepala('APAR & APAB (lanjutan)', inp.periode)
    unit.slice(i, i + 4).forEach((u, j) => {
      const x = M + j * (wu + 8)
      const warna: RGB = u.status === 'bermasalah' ? MERAH : u.status === 'belum' ? KUNING : HIJAU
      L.kotak(x, L.y, wu, 52, u.status === 'bermasalah' ? [253, 236, 236] : u.status === 'belum' ? [254, 246, 228] : [232, 246, 236], 6)
      L.teks(`${u.kode}`, x + 8, L.y + 13, { size: 9, bold: true, warna })
      const st = u.cadangan ? 'Cadangan' : 'Digunakan'
      const wst = d.setFont('helvetica', 'bold').setFontSize(6.5).getTextWidth(st) + 20
      const cst: RGB = u.cadangan ? ABU : BIRU
      L.kotak(x + wu - 8 - wst, L.y + 5, wst, 12, PUTIH, 6, campur(cst, 0.6))
      ikon(d, u.tipe === 'APAB' ? 'apab' : 'apar', x + wu - wst + 1, L.y + 11, 4.5, cst, false)
      L.teks(st, x + wu - 13, L.y + 13.5, { size: 6.5, bold: true, warna: cst, align: 'right' })
      L.teks(u.lokasi || '-', x + 8, L.y + 24, { size: 7, maxW: wu - 16 })
      L.teks(u.alasan, x + 8, L.y + 34, { size: 6.5, bold: true, warna, maxW: wu - 16 })
      const sk = u.sertifikat
      const wsk: RGB = sk.status === 'ok' ? HIJAU : sk.status === 'segera' ? KUNING : MERAH
      ikon(d, 'lencana', x + 12, L.y + 43, 4.5, wsk, false)
      L.teks(sk.status === 'belum' ? 'Sertifikat belum ada' : `Sertifikat s/d ${(sk.sampai ?? '').split('-').reverse().join('/')}${sk.status === 'lewat' ? ' (lewat)' : ''}`, x + 20, L.y + 46, { size: 6.5, bold: true, warna: wsk, maxW: wu - 24 })
    })
    L.y += 58
  }
  L.y += 8

  // Stop penyaluran per produk.
  if (!L.muat(60)) L.kepala('Stop penyaluran per produk', inp.periode)
  L.teks('Stop penyaluran per produk', M, L.y + 14, { size: 13, bold: true, warna: NAVY })
  L.y += 24
  if (!inp.stop.length) {
    L.teks('Tidak ada stop penyaluran pada periode ini.', M, L.y + 10, { size: 9, warna: HIJAU })
    L.y += 22
  }
  const menitLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} jam ${m % 60} mnt` : `${m} mnt`)
  const jamStop = (t: string) => t.slice(11, 16).replace(':', '.')
  const waktu = (e: StopProduk['detail'][number]) => {
    const awal = `${tglId(e.mulai.slice(0, 10))} ${jamStop(e.mulai)}`
    if (!e.selesai) return `${awal} - sekarang`
    return e.selesai.slice(0, 10) === e.mulai.slice(0, 10) ? `${awal}-${jamStop(e.selesai)}` : `${awal} - ${tglId(e.selesai.slice(0, 10))} ${jamStop(e.selesai)}`
  }
  for (const x of inp.stop) {
    const h = 34 + x.detail.length * 13
    if (!L.muat(h + 6)) L.kepala('Stop penyaluran per produk (lanjutan)', inp.periode)
    L.kotak(M, L.y, LEBAR, h, x.berhenti ? [253, 236, 236] : PUTIH, 6, GARIS)
    ikon(d, 'jam', M + 16, L.y + 14, 8, x.berhenti ? MERAH : NAVY)
    L.teks(x.produk, M + 30, L.y + 17, { size: 10, bold: true, warna: NAVY })
    L.teks(`${x.kejadian} kejadian · ${menitLabel(x.menit)}`, PW - M - 10, L.y + 17, { size: 8.5, bold: true, align: 'right', warna: x.berhenti ? MERAH : TINTA })
    let ey = L.y + 32
    for (const e of x.detail) {
      L.teks(waktu(e), M + 30, ey, { size: 8, bold: true })
      L.teks(`${e.selesai ? menitLabel(e.menit) : 'masih berhenti'}${e.nozzle.length ? ` · Nozzle ${e.nozzle.join(', ')}` : ''}${e.alasan ? ` · ${e.alasan}` : ''}`, M + 190, ey, { size: 7.5, warna: e.selesai ? ABU : MERAH, maxW: LEBAR - 200 })
      ey += 13
    }
    L.y += h + 6
  }
  L.y += 6

  // Man power: avatar per personil aktif, dikelompokkan per jabatan.
  const mp = inp.profil.manPower
  const jab = [...new Set(mp.map((o) => o.jabatan))]
  const ringkasMp = `${mp.length} orang · ${jab.map((j) => `${j} ${mp.filter((o) => o.jabatan === j).length}`).join(' · ')}`
  if (!L.muat(30 + Math.ceil(mp.length / 4) * 40)) L.kepala('Man power', `${ringkasMp} · ${inp.periode}`)
  else {
    L.teks('Man power', M, L.y + 14, { size: 13, bold: true, warna: NAVY })
    L.teks(ringkasMp, PW - M, L.y + 14, { size: 8, warna: ABU, align: 'right', maxW: LEBAR - 90 })
    L.y += 24
  }
  if (!mp.length) {
    L.teks('Belum ada personil aktif.', M, L.y + 10, { size: 9, warna: ABU })
    L.y += 22
  }
  const WJ: Record<string, RGB> = { Pengawas: [79, 70, 229], 'Kepala Shift': [2, 132, 199], Operator: [5, 150, 105], Kasir: [217, 119, 6], 'Admin / Cashier': [217, 119, 6], Security: [71, 85, 105], 'Cleaning Service': [13, 148, 136] }
  const wm = (LEBAR - 3 * 8) / 4
  for (let i = 0; i < mp.length; i += 4) {
    if (!L.muat(40)) L.kepala('Man power (lanjutan)', inp.periode)
    mp.slice(i, i + 4).forEach((o, j) => {
      const x = M + j * (wm + 8)
      L.kotak(x, L.y, wm, 34, PUTIH, 6, GARIS)
      ikon(d, 'orang', x + 17, L.y + 17, 11, WJ[o.jabatan] ?? ABU)
      L.teks(o.nama, x + 33, L.y + 15, { size: 7.5, bold: true, maxW: wm - 38 })
      L.teks(o.jabatan, x + 33, L.y + 26, { size: 6.5, warna: ABU })
    })
    L.y += 40
  }

  // ================= Losses =================
  lapor(70, 'Menyusun ranking losses')
  const adaLoss = inp.losses.some((l) => l.n)
  if (adaLoss) {
    L.kepala('Bongkaran & losses', `Tren discharge loss dan loss bersih terbesar per supir (negatif = loss); nilai > 5% DO tidak dihitung · ${inp.periode}`)
    // Tren discharge loss (% volume DO) dengan garis batas.
    const ada = inp.tren.filter((t) => t.value !== null)
    if (ada.length) {
      const hC = 170
      L.kotak(M, L.y, LEBAR, hC, PUTIH, 8, GARIS)
      L.teks('Tren discharge loss (% volume DO)', M + 14, L.y + 20, { size: 11, bold: true, warna: NAVY })
      L.teks(`Garis merah putus-putus = batas ${String(BATAS_DISCHARGE_PCT).replace('.', ',')}%`, PW - M - 14, L.y + 20, { size: 8, warna: ABU, align: 'right' })
      const px0 = M + 44, px1 = PW - M - 16, py0 = L.y + 34, py1 = L.y + hC - 24
      const vals = ada.map((t) => t.value as number).concat([BATAS_DISCHARGE_PCT, 0])
      let mn = Math.min(...vals), mx = Math.max(...vals)
      const pad = (mx - mn || 1) * 0.12
      mn -= pad
      mx += pad
      const X = (i: number) => px0 + (inp.tren.length <= 1 ? (px1 - px0) / 2 : (i / (inp.tren.length - 1)) * (px1 - px0))
      const Y = (v: number) => py0 + (1 - (v - mn) / (mx - mn)) * (py1 - py0)
      d.setLineWidth(0.4)
      for (let k = 0; k <= 3; k++) {
        const v = mn + ((mx - mn) * k) / 3
        L.warnaGaris(GARIS)
        d.line(px0, Y(v), px1, Y(v))
        L.teks(`${fmt(v, 2)}%`, px0 - 6, Y(v) + 3, { size: 7, warna: ABU, align: 'right' })
      }
      L.warnaGaris([154, 163, 178])
      d.setLineWidth(0.9)
      d.line(px0, Y(0), px1, Y(0))
      L.warnaGaris(MERAH)
      d.setLineDashPattern([4, 3], 0)
      d.line(px0, Y(BATAS_DISCHARGE_PCT), px1, Y(BATAS_DISCHARGE_PCT))
      d.setLineDashPattern([], 0)
      L.warnaGaris(BIRU)
      d.setLineWidth(1.6)
      let prev: { x: number; y: number } | null = null
      inp.tren.forEach((t, i) => {
        if (t.value === null) {
          prev = null
          return
        }
        const pt = { x: X(i), y: Y(t.value) }
        if (prev) d.line(prev.x, prev.y, pt.x, pt.y)
        prev = pt
      })
      inp.tren.forEach((t, i) => {
        if (t.value === null) return
        L.warnaGaris(t.value < BATAS_DISCHARGE_PCT ? MERAH : BIRU)
        L.warnaIsi(PUTIH)
        d.setLineWidth(1.3)
        d.circle(X(i), Y(t.value), 2.6, 'FD')
      })
      const tiap = Math.ceil(inp.tren.length / 8)
      inp.tren.forEach((t, i) => i % tiap === 0 && L.teks(t.label, X(i), py1 + 14, { size: 7, warna: ABU, align: 'center' }))
      L.y += hC + 14
    }
    for (const l of inp.losses) {
      if (!l.n) continue
      const top = l.top.slice(0, 10)
      const hBlok = 52 + top.length * 30
      if (!L.muat(hBlok)) L.kepala('Losses per supir MT (lanjutan)', inp.periode)
      L.kotak(M, L.y, LEBAR, hBlok, PUTIH, 8, GARIS)
      L.teks(l.judul, M + 14, L.y + 22, { size: 12, bold: true, warna: NAVY })
      L.teks(`Total ${bertanda(l.total, 0, ' L')}${l.pct !== null ? ` · ${bertanda(l.pct, 2, '%')} dari DO` : ''} · ${l.nLoss} dari ${l.n} bongkaran loss`, PW - M - 14, L.y + 22, { size: 9, warna: l.total < 0 ? MERAH : HIJAU, align: 'right' })
      let ly = L.y + 44
      const maks = Math.max(1e-9, ...top.map((g) => Math.abs(g.total)))
      const xLabel = M + 14
      const xBar = M + 190
      const wBar = LEBAR - 190 - 80
      const adaNeg = top.some((g) => g.total < 0)
      const adaPos = top.some((g) => g.total > 0)
      const nol = adaNeg && adaPos ? xBar + wBar / 2 : adaNeg ? xBar + wBar : xBar
      const skalaW = adaNeg && adaPos ? wBar / 2 : wBar
      top.forEach((g, i) => {
        L.teks(`${i + 1}. ${g.label}`, xLabel, ly + 8, { size: 9, bold: true, maxW: 170 })
        L.teks(`${g.trips.length} bongkar · ${g.perProduk.map((p) => p.produk).join(', ')}`, xLabel, ly + 19, { size: 7.5, warna: ABU, maxW: 170 })
        L.kotak(xBar, ly + 2, wBar, 10, [238, 241, 246], 5)
        const w = Math.max(2, (Math.abs(g.total) / maks) * skalaW)
        L.kotak(g.total < 0 ? nol - w : nol, ly + 2, w, 10, g.total < 0 ? MERAH : BIRU, 5)
        L.teks(bertanda(g.total, 0, ' L'), PW - M - 14, ly + 11, { size: 9.5, bold: true, align: 'right' })
        ly += 30
      })
      L.y += hBlok + 14
    }
  }

  // ================= Tindak lanjut =================
  lapor(82, 'Menyusun daftar tindak lanjut')
  const perlu = semua.filter((x) => x.k.status === 'anomali' || x.k.status === 'pengingat').sort((a, b) => (a.k.status === b.k.status ? 0 : a.k.status === 'anomali' ? -1 : 1))
  if (!L.muat(90)) L.kepala('Tindak lanjut', inp.periode)
  else {
    L.teks('Tindak lanjut', M, L.y + 14, { size: 17, bold: true, warna: NAVY })
    L.teks('KPI yang belum mencapai target, diurutkan dari yang paling jauh dari target', M, L.y + 30, { size: 9, warna: ABU })
    L.y += 44
  }
  if (!perlu.length) {
    L.kotak(M, L.y, LEBAR, 40, [230, 244, 234], 8)
    L.teks('Semua KPI yang terukur sudah mencapai target pada periode ini.', M + 14, L.y + 25, { size: 10, bold: true, warna: HIJAU })
    L.y += 52
  }
  perlu.forEach((x, i) => {
    const isi = `${x.k.modul} · nilai ${x.k.nilai}, target ${x.k.target}. ${x.k.rincian}`
    const n = L.baris(isi, LEBAR - 60, 8.5)
    const h = 26 + n * 10.5
    if (!L.muat(h)) L.kepala('Tindak lanjut (lanjutan)', inp.periode)
    L.kotak(M, L.y, LEBAR, h - 6, PUTIH, 8, GARIS)
    L.warnaIsi(WARNA_STATUS[x.k.status])
    d.circle(M + 16, L.y + 15, 4.5, 'F')
    L.teks(String(i + 1), M + 16, L.y + 17.5, { size: 6.5, bold: true, warna: PUTIH, align: 'center' })
    L.teks(x.k.label, M + 30, L.y + 17, { size: 10, bold: true })
    L.teks(LABEL_STATUS[x.k.status], PW - M - 12, L.y + 17, { size: 8.5, bold: true, warna: WARNA_STATUS[x.k.status], align: 'right' })
    L.teks(isi, M + 30, L.y + 30, { size: 8.5, warna: ABU, maxW: LEBAR - 60 })
    L.y += h
  })

  // ================= Temuan per kategori =================
  lapor(90, 'Menyusun daftar temuan')
  L.kepala('Temuan per kategori', `Dari data aplikasi, tingkat tinggi lebih dulu · ${inp.periode}`)
  // Ringkasan jumlah per kategori.
  const lw = (LEBAR - 4 * 8) / 5
  KATEGORI_ANOMALI.forEach((k, i) => {
    const n = inp.anomali.filter((a) => a.kategori === k.key).length
    const tinggi = inp.anomali.filter((a) => a.kategori === k.key && a.tingkat === 'tinggi').length
    const x = M + i * (lw + 8)
    L.kotak(x, L.y, lw, 52, PUTIH, 8, GARIS)
    L.teks(k.label, x + 10, L.y + 16, { size: 8.5, bold: true, warna: NAVY, maxW: lw - 16 })
    L.teks(String(n), x + 10, L.y + 40, { size: 18, bold: true, warna: n ? (tinggi ? MERAH : KUNING) : HIJAU })
    L.teks(tinggi ? `${tinggi} tinggi` : n ? 'sedang' : 'nihil', x + lw - 10, L.y + 40, { size: 8, warna: ABU, align: 'right' })
  })
  L.y += 66
  const MAKS_PER_KATEGORI = 25
  for (const k of KATEGORI_ANOMALI) {
    const isi = inp.anomali.filter((a) => a.kategori === k.key)
    if (!L.muat(60)) L.kepala('Temuan per kategori (lanjutan)', inp.periode)
    L.kotak(M, L.y, LEBAR, 24, NAVY, 6)
    L.teks(`${k.label} · ${isi.length} temuan`, M + 10, L.y + 16, { size: 10.5, bold: true, warna: PUTIH })
    L.teks(k.desc, PW - M - 10, L.y + 16, { size: 8, warna: [202, 220, 252], align: 'right' })
    L.y += 30
    if (k.key === 'Kuantitas') {
      // Hasil uji tera terbaru tiap nozzle, dikelompokkan per produk.
      const nz = inp.produk.flatMap((p) => p.nozzle.map((n) => ({ ...n, produk: p.produk })))
      const wt = (LEBAR - 3 * 6) / 4
      for (let i = 0; i < nz.length; i += 4) {
        if (!L.muat(46)) L.kepala('Uji tera terbaru (lanjutan)', inp.periode)
        nz.slice(i, i + 4).forEach((n, j) => {
          const x = M + j * (wt + 6)
          L.kotak(x, L.y, wt, 40, n.status === 'lewat' ? [253, 236, 236] : n.status === 'ok' ? [232, 246, 236] : [244, 245, 248], 5)
          L.teks(`${n.produk} · Nozzle ${n.nama}`, x + 6, L.y + 11, { size: 7, bold: true, warna: ABU, maxW: wt - 12 })
          L.teks(n.ml ? `${n.ml} ml${n.tanggal ? ` · ${n.tanggal.split('-').reverse().join('/')}` : ''}` : 'Belum diuji', x + 6, L.y + 23, { size: 8.5, bold: true, warna: n.status === 'lewat' ? MERAH : TINTA })
          L.teks(n.sertifikatSampai ? `Tera s/d ${n.sertifikatSampai.split('-').reverse().join('/')}` : 'Sertifikat belum diisi', x + 6, L.y + 34, { size: 6.5, warna: n.sertifikat === 'lewat' ? MERAH : ABU })
        })
        L.y += 46
      }
    }
    if (!isi.length) {
      L.teks('Tidak ada temuan pada periode ini.', M + 12, L.y + 10, { size: 9, warna: HIJAU })
      L.y += 24
      continue
    }
    isi.slice(0, MAKS_PER_KATEGORI).forEach((a, idx) => {
      const nJ = L.baris(a.judul, 300, 9)
      const nD = L.baris(a.detail, 300, 7.5)
      const h = Math.max(26, 8 + nJ * 11 + nD * 9)
      if (!L.muat(h)) L.kepala(`Temuan ${k.label} (lanjutan)`, inp.periode)
      if (idx % 2 === 0) L.kotak(M, L.y, LEBAR, h, [250, 251, 253], 0)
      L.warnaIsi(a.tingkat === 'tinggi' ? MERAH : KUNING)
      d.circle(M + 9, L.y + 10, 3.2, 'F')
      L.teks(a.tanggal ? a.tanggal.split('-').reverse().join('/') : '-', M + 18, L.y + 12, { size: 8, warna: ABU })
      L.teks(a.produk ?? a.sub, M + 80, L.y + 12, { size: a.produk ? 8.5 : 7.5, bold: true, warna: a.produk ? NAVY : ABU, maxW: 90 })
      L.teks(a.judul, M + 180, L.y + 12, { size: 9, bold: true, maxW: LEBAR - 260 })
      L.teks(a.detail, M + 180, L.y + 12 + nJ * 11, { size: 7.5, warna: ABU, maxW: LEBAR - 260 })
      L.y += h
    })
    if (isi.length > MAKS_PER_KATEGORI) {
      L.teks(`+${isi.length - MAKS_PER_KATEGORI} temuan lainnya, lihat menu Executive Summary di aplikasi`, M + 12, L.y + 12, { size: 8, warna: ABU })
      L.y += 18
    }
    L.y += 12
  }

  lapor(95, 'Menyimpan PDF')
  L.kaki()
  cekBatal()
  d.save(filename)
}

const hexRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const campur = (c: RGB, t: number): RGB => [Math.round(c[0] + (255 - c[0]) * t), Math.round(c[1] + (255 - c[1]) * t), Math.round(c[2] + (255 - c[2]) * t)]
const gelap = (c: RGB, t: number): RGB => [Math.round(c[0] * (1 - t)), Math.round(c[1] * (1 - t)), Math.round(c[2] * (1 - t))]

const terang = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 165
/** Tulisan di atas warna produk / tulisan berwarna produk di atas putih; warna terang (kuning) digelapkan agar terbaca. */
const diAtas = (c: RGB): RGB => (terang(c) ? TINTA : PUTIH)
const teksProduk = (c: RGB, t: number) => gelap(c, terang(c) ? 0.55 : t)

/** Lencana produk: kotak membulat warna produk, tetes, kode singkat. */
function logoProduk(L: Lembar, produk: string, c: RGB, cx: number, cy: number, s: number) {
  const d = L.doc
  L.warnaIsi(gelap(c, 0.08))
  d.roundedRect(cx - s / 2, cy - s / 2, s, s, s * 0.28, s * 0.28, 'F')
  L.warnaIsi(campur(c, 0.18))
  d.roundedRect(cx - s / 2, cy - s / 2, s, s * 0.5, s * 0.28, s * 0.28, 'F')
  L.warnaIsi(gelap(c, 0.08))
  d.rect(cx - s / 2, cy - s * 0.12, s, s * 0.14, 'F')
  L.warnaGaris(PUTIH)
  d.setLineWidth(s * 0.04)
  d.roundedRect(cx - s / 2, cy - s / 2, s, s, s * 0.28, s * 0.28, 'S')
  L.warnaIsi(diAtas(c))
  d.triangle(cx, cy - s * 0.36, cx - s * 0.15, cy - s * 0.08, cx + s * 0.15, cy - s * 0.08, 'F')
  d.circle(cx, cy - s * 0.04, s * 0.16, 'F')
  L.teks(kodeProduk(produk), cx, cy + s * 0.36, { size: s * 0.26, bold: true, warna: diAtas(c), align: 'center' })
}

/** Tangki pendam (silinder horizontal) berwarna produk. */
function gambarTangki(L: Lembar, c: RGB, x: number, y: number, w: number, h: number) {
  const d = L.doc
  const r = h / 2
  L.warnaIsi([230, 234, 242])
  d.ellipse(x + w / 2, y + h + 8, w * 0.46, 3.5, 'F')
  L.warnaIsi([154, 164, 182])
  d.roundedRect(x + w * 0.18, y + h - 4, w * 0.08, 12, 2, 2, 'F')
  d.roundedRect(x + w * 0.74, y + h - 4, w * 0.08, 12, 2, 2, 'F')
  L.warnaIsi([125, 136, 156])
  d.roundedRect(x + w * 0.43, y - 8, w * 0.14, 10, 2, 2, 'F')
  L.warnaIsi([95, 107, 128])
  d.roundedRect(x + w * 0.47, y - 12, w * 0.06, 5, 1, 1, 'F')
  L.warnaIsi(c)
  d.roundedRect(x, y, w, h, r, r, 'F')
  L.warnaIsi(campur(c, 0.28))
  d.roundedRect(x + r * 0.5, y + h * 0.1, w - r, h * 0.16, h * 0.08, h * 0.08, 'F')
  L.warnaIsi(gelap(c, 0.14))
  d.roundedRect(x + r * 0.3, y + h * 0.78, w - r * 0.6, h * 0.12, h * 0.06, h * 0.06, 'F')
  L.warnaGaris(gelap(c, 0.18))
  d.setLineWidth(1.2)
  d.line(x + w * 0.22, y + 2, x + w * 0.22, y + h - 2)
  d.line(x + w * 0.78, y + 2, x + w * 0.78, y + h - 2)
}

/** Halaman profil SPBU: angka fasilitas, pulau pompa → dispenser → nozzle, kartu tangki. */
function halamanProfil(L: Lembar, inp: RingkasanInput, diSampul = false) {
  const d = L.doc
  const pf = inp.profil
  const tglId = (t: string) => t.split('-').reverse().join('/')
  if (diSampul) {
    L.teks('Profil SPBU', M, L.y + 4, { size: 13, bold: true, warna: NAVY })
    L.y += 14
  } else L.kepala('Profil SPBU', `Fasilitas, produk, tangki, dan man power · ${inp.periode}`)
  // Angka fasilitas, man power per jabatan, metrologi, dan komposisi BBK vs BBM dalam satu baris.
  const unit = 88
  const wmp = 214
  const wlebar = (LEBAR - 3 * unit - wmp - 5 * 8) / 2
  const HT = 58
  const ubin = (x: number, w: number, label: string, nilai: string, sub: string, ik: NamaIkon, warn = false) => {
    L.kotak(x, L.y, w, HT, PUTIH, 9, GARIS)
    L.teks(label, x + 10, L.y + 14, { size: 7.5, warna: ABU, maxW: w - 44 })
    L.teks(nilai, x + 10, L.y + 36, { size: nilai.length > 6 ? 12 : 14, bold: true, warna: warn ? MERAH : TINTA })
    if (sub) L.teks(sub, x + 10, L.y + 49, { size: 6.5, warna: ABU, maxW: w - 14 })
    ikon(d, ik, x + w - 20, L.y + 20, 13, warn ? MERAH : BIRU)
  }
  let ux = M
  ubin(ux, unit, 'Pulau pompa', String(pf.pulau || '-'), '', 'pulau')
  ux += unit + 8
  ubin(ux, unit, 'Dispenser', String(pf.dispenser || '-'), '', 'pompa')
  ux += unit + 8
  ubin(ux, unit, 'Nozzle', String(pf.nozzle || '-'), `${pf.produk.length} produk dijual`, 'nozzle')
  ux += unit + 8
  // Man power per jabatan.
  L.kotak(ux, L.y, wmp, HT, PUTIH, 9, GARIS)
  L.teks('Man power aktif', ux + 10, L.y + 13, { size: 7.5, warna: ABU })
  L.teks(`${pf.manPower.length} orang`, ux + wmp - 10, L.y + 13, { size: 8.5, bold: true, align: 'right' })
  const rj = rincianManPower(pf.manPower)
  const WJ: Record<string, RGB> = { Pengawas: [79, 70, 229], 'Kepala Shift': [2, 132, 199], Operator: [5, 150, 105], Kasir: [217, 119, 6], 'Admin / Cashier': [217, 119, 6], Security: [71, 85, 105], 'Cleaning Service': [13, 148, 136] }
  const kolJ = 4
  const wj = (wmp - 16) / kolJ
  rj.slice(0, 8).forEach((j, k) => {
    const jx = ux + 8 + (k % kolJ) * wj
    const jy = L.y + 21 + Math.floor(k / kolJ) * 18
    ikon(d, 'orang', jx + 7, jy + 7, 7, WJ[j.jabatan] ?? ABU)
    L.teks(String(j.n), jx + 17, jy + 6.5, { size: 8.5, bold: true })
    L.teks(j.label, jx + 17, jy + 13.5, { size: 5.8, warna: ABU, maxW: wj - 18 })
  })
  if (!rj.length) L.teks('Belum ada personil aktif', ux + 10, L.y + 34, { size: 8, warna: ABU })
  ux += wmp + 8
  ubin(
    ux,
    wlebar,
    'Tera metrologi s/d',
    pf.metrologi.sampai ? tglId(pf.metrologi.sampai) : 'Belum diisi',
    pf.metrologi.lewat ? `${pf.metrologi.lewat} nozzle lewat masa berlaku` : pf.metrologi.belum ? `${pf.metrologi.belum} nozzle belum diisi` : `${pf.metrologi.total} nozzle`,
    'lencana',
    !!pf.metrologi.lewat || !pf.metrologi.sampai,
  )
  ux += wlebar + 8
  // Komposisi BBK vs BBM.
  const xk = ux
  const wk = wlebar
  L.kotak(xk, L.y, wk, HT, PUTIH, 9, GARIS)
  L.teks('BBK vs BBM', xk + 10, L.y + 14, { size: 7.5, warna: ABU })
  ikon(d, 'pai', xk + wk - 20, L.y + 20, 13, BIRU)
  if (pf.komposisi) {
    const tk = pf.komposisi.bbk + pf.komposisi.bbm
    const wbar = wk - 20
    const wbk = (pf.komposisi.bbk / tk) * wbar
    L.warnaIsi([42, 120, 214])
    d.rect(xk + 10, L.y + 40, Math.max(0, wbk - 1), 6, 'F')
    L.warnaIsi([237, 161, 0])
    d.rect(xk + 10 + wbk, L.y + 40, Math.max(0, wbar - wbk), 6, 'F')
    L.teks(`BBK ${Math.round((pf.komposisi.bbk / tk) * 100)}%`, xk + 10, L.y + 54, { size: 7, bold: true, warna: [42, 120, 214] })
    L.teks(`BBM ${Math.round((pf.komposisi.bbm / tk) * 100)}%`, xk + wk - 10, L.y + 54, { size: 7, bold: true, warna: [190, 125, 0], align: 'right' })
  } else L.teks('Belum ada data', xk + 10, L.y + 36, { size: 8, warna: ABU })
  L.y += HT + 12

  // Pulau pompa → dispenser → nozzle.
  const pl = pf.pulauPompa
  L.teks('Pulau pompa, dispenser & nozzle', M, L.y + 10, { size: 11.5, bold: true, warna: NAVY })
  L.y += 18
  if (!pl.length) {
    L.teks('Belum ada data dispenser di Pengaturan.', M, L.y + 10, { size: 9, warna: ABU })
    L.y += 20
  }
  const kol = Math.min(4, Math.max(2, pl.length))
  const wp = (LEBAR - (kol - 1) * 10) / kol
  const chipW = (wp - 28) / 3
  const tinggiPulau = (p: ProfilSpbu['pulauPompa'][number]) => 40 + p.dispenser.reduce((h, dp) => h + 28 + Math.ceil(Math.max(1, dp.nozzle.length) / 3) * 20 + 6, 0)
  for (let i = 0; i < pl.length; i += kol) {
    const baris = pl.slice(i, i + kol)
    const h = Math.max(...baris.map(tinggiPulau))
    if (!L.muat(h)) L.kepala('Profil SPBU (lanjutan)', inp.periode)
    baris.forEach((p, j) => {
      const x = M + j * (wp + 10)
      let y = L.y
      L.kotak(x, y, wp, h, PUTIH, 10, GARIS)
      L.kotak(x + 10, y + 7, 26, 26, NAVY, 7)
      ikon(d, 'pulau', x + 23, y + 20, 12, PUTIH, false)
      L.teks(p.nama, x + 44, y + 24, { size: 11, bold: true, warna: NAVY, maxW: wp - 120 })
      const nn = p.dispenser.reduce((a, dp) => a + dp.nozzle.length, 0)
      L.teks(`${p.dispenser.filter((dp) => dp.id !== '-').length} dispenser · ${nn} nozzle`, x + wp - 10, y + 24, { size: 7.5, warna: ABU, align: 'right' })
      y += 40
      for (const dp of p.dispenser) {
        const hd = 28 + Math.ceil(Math.max(1, dp.nozzle.length) / 3) * 20
        L.kotak(x + 8, y, wp - 16, hd, [246, 248, 251], 7)
        ikon(d, 'pompa', x + 22, y + 14, 9, BIRU)
        L.teks(dp.id === '-' ? 'Tanpa dispenser' : `${dp.nama}${dp.merk ? ` · ${dp.merk}` : ''}`, x + 36, y + 17, { size: 9, bold: true, maxW: wp - 52 })
        dp.nozzle.forEach((z, k) => {
          const c = hexRgb(warnaProduk(z.produk, k))
          const cx = x + 14 + (k % 3) * chipW
          const cy = y + 28 + Math.floor(k / 3) * 20
          L.kotak(cx, cy, chipW - 4, 16, campur(c, 0.88), 8)
          L.warnaIsi(c)
          d.circle(cx + 8, cy + 8, 6.5, 'F')
          L.teks(z.nama, cx + 8, cy + 10.5, { size: 7, bold: true, warna: diAtas(c), align: 'center' })
          L.teks(z.produk, cx + 18, cy + 10.8, { size: 7, bold: true, warna: teksProduk(c, 0.25), maxW: chipW - 24 })
        })
        if (!dp.nozzle.length) L.teks('Belum ada nozzle', x + 14, y + 40, { size: 7.5, warna: ABU })
        y += hd + 6
      }
    })
    L.y += h + 12
  }

  // Kartu tangki: gambar besar, logo produk, kalibrasi & tank cleaning.
  const tk = pf.tangki
  const kt = Math.min(5, Math.max(3, tk.length))
  const wt = (LEBAR - (kt - 1) * 10) / kt
  const ht = 164
  if (!L.muat(ht + 24)) L.kepala('Profil SPBU (lanjutan)', inp.periode)
  L.teks('Tangki pendam', M, L.y + 10, { size: 11.5, bold: true, warna: NAVY })
  L.y += 18
  if (!tk.length) {
    L.teks('Belum ada data tangki. Isi di Database Tangki.', M, L.y + 10, { size: 9, warna: ABU })
    L.y += 20
  }
  for (let i = 0; i < tk.length; i += kt) {
    if (!L.muat(ht)) L.kepala('Tangki pendam (lanjutan)', inp.periode)
    tk.slice(i, i + kt).forEach((t, j) => {
      const c = hexRgb(warnaProduk(t.produk, i + j))
      const x = M + j * (wt + 10)
      const y = L.y
      L.kotak(x, y, wt, ht, PUTIH, 12, GARIS)
      L.warnaIsi(campur(c, 0.9))
      d.roundedRect(x, y, wt, 92, 12, 12, 'F')
      d.rect(x, y + 80, wt, 12, 'F')
      gambarTangki(L, c, x + 16, y + 26, wt - 32, 52)
      logoProduk(L, t.produk, c, x + wt / 2, y + 52, 30)
      L.teks(t.nama, x + 12, y + 104, { size: 11, bold: true, warna: NAVY })
      L.teks(t.produk, x + 12, y + 116, { size: 9, bold: true, warna: teksProduk(c, 0.15) })
      if (t.kapasitas > 0) L.teks(`${fmt(t.kapasitas)} L`, x + wt - 12, y + 104, { size: 7.5, warna: ABU, align: 'right' })
      const wb = (wt - 30) / 2
      const kotakTgl = (bx: number, label: string, v: string | null, ik: NamaIkon) => {
        L.kotak(bx, y + 122, wb, 32, [246, 248, 251], 6)
        ikon(d, ik, bx + 9, y + 132, 4.5, v ? ABU : MERAH, false)
        L.teks(label, bx + 17, y + 134, { size: 6.5, warna: ABU })
        L.teks(v ? tglId(v) : 'Belum diisi', bx + 7, y + 148, { size: 8.5, bold: true, warna: v ? TINTA : MERAH })
      }
      kotakTgl(x + 10, 'Kalibrasi', t.kalibrasi, 'meter')
      kotakTgl(x + 20 + wb, 'Tank cleaning', t.cleaning, 'tangki')
    })
    L.y += ht + 12
  }
}
