/**
 * Executive Summary dashboard (PDF A4 tegak): ringkasan seluruh dashboard pada periode terpilih —
 * scorecard status KPI, sorotan otomatis, angka bongkaran & losses, tabel KPI per modul dengan perubahan dan
 * garis tren, ranking losses per supir, serta daftar tindak lanjut. Semua digambar vektor (tajam saat dicetak).
 */
import { jsPDF } from 'jspdf'
import type { Kpi, StatusKpi } from '@/lib/kpi'
import type { GrupLoss } from '@/lib/losses'
import { KATEGORI_ANOMALI, type Anomali } from '@/lib/anomali'
import type { Lapor } from '@/lib/ekspor'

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

const PW = 595.28
const PH = 841.89
const M = 36
const LEBAR = PW - M * 2
const BAWAH = PH - 44

const WARNA_STATUS: Record<StatusKpi, RGB> = { ok: HIJAU, pengingat: KUNING, anomali: MERAH, kosong: ABU_MUDA }
const LABEL_STATUS: Record<StatusKpi, string> = { ok: 'Capai target', pengingat: 'Mendekati target', anomali: 'Di bawah target', kosong: 'Belum ada data' }

export interface ModulRingkasan {
  judul: string
  kini: Kpi[]
  lalu: Kpi[] | null
  tren: Kpi[][] | null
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
  bongkar: { jumlah: number; volume: number; anomali: number; produk: { produk: string; volume: number }[] }
  modul: ModulRingkasan[]
  losses: LossRingkasan[]
  anomali: Anomali[]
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
  doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true })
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

  /** Garis tren mini (vektor). */
  sparkline(seri: (number | null)[], x: number, y: number, w: number, h: number, c: RGB) {
    const titik = seri.map((v, i) => ({ v, i })).filter((t): t is { v: number; i: number } => t.v !== null && Number.isFinite(t.v))
    if (titik.length < 2) {
      this.teks('-', x + w / 2, y + h / 2 + 3, { size: 8, warna: ABU_MUDA, align: 'center' })
      return
    }
    const mn = Math.min(...titik.map((t) => t.v))
    const mx = Math.max(...titik.map((t) => t.v))
    const px = (i: number) => x + (i / Math.max(1, seri.length - 1)) * w
    const py = (v: number) => (mx === mn ? y + h / 2 : y + 2 + (1 - (v - mn) / (mx - mn)) * (h - 4))
    this.warnaGaris(c)
    this.doc.setLineWidth(1.3)
    for (let j = 1; j < titik.length; j++) this.doc.line(px(titik[j - 1].i), py(titik[j - 1].v), px(titik[j].i), py(titik[j].v))
    const a = titik[titik.length - 1]
    this.warnaIsi(PUTIH)
    this.doc.circle(px(a.i), py(a.v), 2, 'FD')
  }
}

/** Sorotan otomatis dari angka (tanpa penilaian subjektif). */
function sorotan(inp: RingkasanInput, semua: { k: Kpi; lalu?: Kpi }[]) {
  const out: { warna: RGB; teks: string }[] = []
  if (inp.bongkar.jumlah)
    out.push({
      warna: BIRU,
      teks: `${fmt(inp.bongkar.jumlah)} bongkaran BBM selesai, ${fmt(inp.bongkar.volume)} L diterima${inp.bongkar.anomali ? `; ${inp.bongkar.anomali} ditutup sebagai anomali` : ''}.`,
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

  // ================= Halaman 1: sampul + ringkasan =================
  lapor(20, 'Menyusun halaman ringkasan')
  L.baru()
  // Header glassmorph: latar navy dengan cahaya warna brand, lalu kartu kaca bening di atasnya.
  L.warnaIsi(NAVY)
  d.rect(0, 0, PW, 178, 'F')
  const kaca = (opacity: number) => d.setGState(new (d as unknown as { GState: new (o: { opacity: number }) => unknown }).GState({ opacity }) as never)
  const orb = (x: number, y: number, r: number, c: RGB, o: number) => {
    kaca(o)
    L.warnaIsi(c)
    d.circle(x, y, r, 'F')
  }
  orb(PW - 70, 20, 120, [30, 136, 255], 0.55)
  orb(PW - 200, 170, 90, [126, 211, 33], 0.35)
  orb(80, 175, 80, [255, 59, 59], 0.28)
  orb(250, -20, 70, [30, 136, 255], 0.35)
  // Potong cahaya yang melewati batas header.
  kaca(1)
  L.warnaIsi(LATAR)
  d.rect(0, 178, PW, PH - 178, 'F')
  kaca(0.14)
  L.warnaIsi(PUTIH)
  d.roundedRect(M - 8, 26, LEBAR + 16, 128, 16, 16, 'F')
  kaca(0.45)
  L.warnaGaris(PUTIH)
  d.setLineWidth(0.8)
  d.roundedRect(M - 8, 26, LEBAR + 16, 128, 16, 16, 'S')
  kaca(1)
  if (inp.logo) {
    L.kotak(M + 8, 42, 56, 56, PUTIH, 14)
    d.addImage(inp.logo, 'PNG', M + 14, 48, 44, 44)
  }
  L.teks('EXECUTIVE SUMMARY', M + 78, 56, { size: 9, bold: true, warna: [157, 230, 90] })
  L.teks('Ringkasan Kinerja SPBU', M + 78, 80, { size: 22, bold: true, warna: PUTIH })
  L.teks(inp.spbu, M + 78, 99, { size: 11.5, warna: [214, 228, 252] })
  kaca(0.18)
  L.warnaIsi(PUTIH)
  d.roundedRect(M + 8, 116, 250, 24, 12, 12, 'F')
  kaca(1)
  L.teks(`Periode: ${inp.periode}`, M + 20, 132, { size: 9.5, bold: true, warna: PUTIH })
  L.teks(`Dibuat ${tgl(inp.dibuat)}`, PW - M - 6, 132, { size: 8.5, warna: [214, 228, 252], align: 'right' })
  L.teks('One Ecosystem. Every Operation. Total Control.', PW - M - 6, 56, { size: 8.5, warna: [214, 228, 252], align: 'right' })

  // Scorecard status KPI
  let y = 202
  L.teks('Status KPI periode ini', M, y, { size: 12, bold: true, warna: NAVY })
  y += 12
  const kartu: [StatusKpi, string][] = [
    ['ok', 'Capai target'],
    ['pengingat', 'Mendekati target'],
    ['anomali', 'Di bawah target'],
    ['kosong', 'Belum ada data'],
  ]
  const lk = (LEBAR - 3 * 10) / 4
  kartu.forEach(([st, label], i) => {
    const x = M + i * (lk + 10)
    L.kotak(x, y, lk, 62, PUTIH, 8, GARIS)
    L.warnaIsi(WARNA_STATUS[st])
    d.circle(x + 14, y + 17, 4, 'F')
    L.teks(label, x + 24, y + 20, { size: 8.5, warna: ABU })
    L.teks(String(hitung(st)), x + 12, y + 50, { size: 24, bold: true, warna: st === 'kosong' ? ABU : WARNA_STATUS[st] })
    L.teks('KPI', x + 12 + d.getTextWidth(String(hitung(st))) * (24 / 24) + 6, y + 50, { size: 9, warna: ABU })
  })
  y += 74
  // Bilah komposisi status (identitas juga di label kartu, tidak hanya warna).
  const total = semua.length || 1
  let bx = M
  for (const [st] of kartu) {
    const w = (hitung(st) / total) * LEBAR
    if (w <= 0) continue
    L.warnaIsi(WARNA_STATUS[st])
    d.rect(bx, y, Math.max(0, w - 2), 8, 'F')
    bx += w
  }
  y += 26

  // Angka utama operasional
  L.teks('Angka utama', M, y, { size: 12, bold: true, warna: NAVY })
  y += 12
  const angka: { label: string; nilai: string; sub: string; warna: RGB }[] = [
    { label: 'Volume BBM diterima', nilai: `${fmt(inp.bongkar.volume)} L`, sub: `${inp.bongkar.jumlah} bongkaran`, warna: NAVY },
    ...inp.losses.map((l) => ({ label: l.judul, nilai: l.n ? bertanda(l.total, 0, ' L') : '-', sub: l.n ? `${l.pct !== null ? bertanda(l.pct, 2, '%') + ' dari DO · ' : ''}${l.nLoss}/${l.n} loss` : 'belum ada data', warna: l.total < 0 ? MERAH : HIJAU })),
  ]
  const la = (LEBAR - (angka.length - 1) * 10) / angka.length
  angka.forEach((a, i) => {
    const x = M + i * (la + 10)
    L.kotak(x, y, la, 66, PUTIH, 8, GARIS)
    L.teks(a.label, x + 12, y + 18, { size: 8.5, warna: ABU })
    L.teks(a.nilai, x + 12, y + 42, { size: 17, bold: true, warna: a.warna })
    L.teks(a.sub, x + 12, y + 57, { size: 8, warna: ABU })
  })
  y += 80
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
    y += 22
    let lx = M
    inp.bongkar.produk.forEach((p, i) => {
      const s = `${p.produk} ${Math.round((p.volume / inp.bongkar.volume) * 100)}%`
      L.warnaIsi(WP[i % WP.length])
      d.circle(lx + 4, y - 3, 3.5, 'F')
      L.teks(s, lx + 11, y, { size: 8.5, warna: TINTA })
      d.setFontSize(8.5)
      lx += 11 + d.getTextWidth(aman(s)) + 16
    })
    y += 18
  }

  // Sorotan
  y += 6
  L.teks('Sorotan', M, y, { size: 12, bold: true, warna: NAVY })
  y += 10
  const sor = sorotan(inp, semua)
  const tinggiSor = sor.reduce((h, s) => h + L.baris(s.teks, LEBAR - 40, 9.5) * 12.5 + 8, 16)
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

  // ================= Anomali per kategori =================
  lapor(35, 'Menyusun daftar anomali')
  L.kepala('Anomali per kategori', `Temuan dari data aplikasi, tingkat tinggi lebih dulu · ${inp.periode}`)
  // Ringkasan jumlah per kategori.
  const lw = (LEBAR - 4 * 8) / 5
  KATEGORI_ANOMALI.forEach((k, i) => {
    const n = inp.anomali.filter((a) => a.kategori === k.key).length
    const tinggi = inp.anomali.filter((a) => a.kategori === k.key && a.tingkat === 'tinggi').length
    const x = M + i * (lw + 8)
    L.kotak(x, L.y, lw, 52, PUTIH, 8, GARIS)
    L.teks(k.key, x + 10, L.y + 16, { size: 9, bold: true, warna: NAVY })
    L.teks(String(n), x + 10, L.y + 40, { size: 18, bold: true, warna: n ? (tinggi ? MERAH : KUNING) : HIJAU })
    L.teks(tinggi ? `${tinggi} tinggi` : n ? 'sedang' : 'nihil', x + lw - 10, L.y + 40, { size: 8, warna: ABU, align: 'right' })
  })
  L.y += 66
  const MAKS_PER_KATEGORI = 25
  for (const k of KATEGORI_ANOMALI) {
    const isi = inp.anomali.filter((a) => a.kategori === k.key)
    if (!L.muat(60)) L.kepala('Anomali per kategori (lanjutan)', inp.periode)
    L.kotak(M, L.y, LEBAR, 24, NAVY, 6)
    L.teks(`${k.key} · ${isi.length} anomali`, M + 10, L.y + 16, { size: 10.5, bold: true, warna: PUTIH })
    L.teks(k.desc, PW - M - 10, L.y + 16, { size: 8, warna: [202, 220, 252], align: 'right' })
    L.y += 30
    if (!isi.length) {
      L.teks('Tidak ada anomali pada periode ini.', M + 12, L.y + 10, { size: 9, warna: HIJAU })
      L.y += 24
      continue
    }
    isi.slice(0, MAKS_PER_KATEGORI).forEach((a, idx) => {
      const nJ = L.baris(a.judul, 300, 9)
      const nD = L.baris(a.detail, 300, 7.5)
      const h = Math.max(26, 8 + nJ * 11 + nD * 9)
      if (!L.muat(h)) L.kepala(`Anomali ${k.key} (lanjutan)`, inp.periode)
      if (idx % 2 === 0) L.kotak(M, L.y, LEBAR, h, [250, 251, 253], 0)
      L.warnaIsi(a.tingkat === 'tinggi' ? MERAH : KUNING)
      d.circle(M + 9, L.y + 10, 3.2, 'F')
      L.teks(a.tanggal ? a.tanggal.split('-').reverse().join('/') : '-', M + 18, L.y + 12, { size: 8, warna: ABU })
      L.teks(a.sub, M + 80, L.y + 12, { size: 7.5, bold: true, warna: ABU, maxW: 90 })
      L.teks(a.judul, M + 180, L.y + 12, { size: 9, bold: true, maxW: 300 })
      L.teks(a.detail, M + 180, L.y + 12 + nJ * 11, { size: 7.5, warna: ABU, maxW: 300 })
      L.y += h
    })
    if (isi.length > MAKS_PER_KATEGORI) {
      L.teks(`+${isi.length - MAKS_PER_KATEGORI} anomali lainnya, lihat menu Executive Summary di aplikasi`, M + 12, L.y + 12, { size: 8, warna: ABU })
      L.y += 18
    }
    L.y += 12
  }

  // ================= KPI per modul =================
  lapor(45, 'Menyusun tabel KPI per modul')
  L.kepala('KPI per modul', `Nilai periode ini, perubahan terhadap periode sebelumnya yang sama panjang, target, dan tren di dalam periode · ${inp.periode}`)
  const kol = { status: M + 8, label: M + 22, nilai: M + 250, delta: M + 318, target: M + 376, tren: M + 452 }
  for (const m of inp.modul) {
    if (!m.kini.length) continue
    if (!L.muat(70)) L.kepala('KPI per modul (lanjutan)', inp.periode)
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
    L.teks('Tren', kol.tren, L.y + 8, { size: 7.5, bold: true, warna: ABU })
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
      const seri = (m.tren ?? []).map((t) => t.find((x) => x.id === k.id)?.angka ?? null)
      L.sparkline(seri, kol.tren, L.y + 5, PW - M - kol.tren - 6, 18, WARNA_STATUS[k.status])
      L.warnaGaris(GARIS)
      d.setLineWidth(0.4)
      d.line(M, L.y + h, PW - M, L.y + h)
      L.y += h
    })
    L.y += 16
  }

  // ================= Losses =================
  lapor(70, 'Menyusun ranking losses')
  const adaLoss = inp.losses.some((l) => l.n)
  if (adaLoss) {
    L.kepala('Losses per supir MT', `Loss bersih terbesar per supir (negatif = loss, positif = gain); nilai > 5% DO tidak dihitung · ${inp.periode}`)
    for (const l of inp.losses) {
      if (!l.n) continue
      const top = l.top.slice(0, 8)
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
  lapor(85, 'Menyusun daftar tindak lanjut')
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

  lapor(95, 'Menyimpan PDF')
  L.kaki()
  d.save(filename)
}
