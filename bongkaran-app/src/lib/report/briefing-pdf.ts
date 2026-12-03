/**
 * PDF Briefing Pergantian Shift, format sama dengan form Pertamina Retail (3 lembar):
 * 1. Form Briefing (A4 tegak): kepala form, peserta + paraf, ringkasan materi, foto briefing.
 * 2. Checklist Briefing Operator Sebelum Shift Mulai (A4 mendatar).
 * 3. Checklist Kebersihan dan Perawatan di Awal Shift (A4 mendatar).
 */
import { jsPDF } from 'jspdf'
import logoRetail from '@/assets/briefing/pertamina-retail.png'
import logoPertamina from '@/assets/briefing/pertamina.png'
import { jamBriefing, PENAMPILAN, POMPA, PULAU, SERAGAM, type BriefingData, type Cek } from '@/lib/briefing'

export interface InputBriefingPdf {
  d: BriefingData
  tanggal: string
  /** "Senin, 3 Desember 2026". */
  tanggalPanjang: string
  shift: number
  namaSpbu: string
  kodeSpbu: string
  /** Data URL foto briefing (JPEG). */
  foto: string[]
}

type Doc = jsPDF
const HITAM = 0
const ABU = 90

async function dataUrl(src: string) {
  const blob = await (await fetch(src)).blob()
  return await new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}
const ukuran = (src: string) =>
  new Promise<{ w: number; h: number }>((res) => {
    const im = new Image()
    im.onload = () => res({ w: im.naturalWidth || 1, h: im.naturalHeight || 1 })
    im.onerror = () => res({ w: 4, h: 3 })
    im.src = src
  })

function kotak(doc: Doc, x: number, y: number, w: number, h: number) {
  doc.rect(x, y, w, h)
}
function teks(doc: Doc, s: string, x: number, y: number, o: { size?: number; bold?: boolean; align?: 'left' | 'center' | 'right'; italic?: boolean; warna?: number; maxW?: number } = {}) {
  doc.setFont('helvetica', o.bold ? (o.italic ? 'bolditalic' : 'bold') : o.italic ? 'italic' : 'normal')
  doc.setFontSize(o.size ?? 8)
  doc.setTextColor(o.warna ?? HITAM)
  let t = s
  if (o.maxW) while (t.length > 1 && doc.getTextWidth(t) > o.maxW) t = t.slice(0, -2) + '…'
  doc.text(t, x, y, { align: o.align ?? 'left', baseline: 'middle' })
}
/** Tanda centang (√) atau silang (X) vektor, di tengah sel. */
function tanda(doc: Doc, v: Cek | undefined, cx: number, cy: number, s = 3) {
  if (v === null || v === undefined) return
  doc.setLineWidth(0.9)
  if (v) {
    doc.setDrawColor(10, 110, 50)
    doc.line(cx - s, cy, cx - s * 0.3, cy + s * 0.8)
    doc.line(cx - s * 0.3, cy + s * 0.8, cx + s, cy - s)
  } else {
    doc.setDrawColor(200, 30, 30)
    doc.line(cx - s * 0.8, cy - s * 0.8, cx + s * 0.8, cy + s * 0.8)
    doc.line(cx - s * 0.8, cy + s * 0.8, cx + s * 0.8, cy - s * 0.8)
  }
  doc.setDrawColor(0)
  doc.setLineWidth(0.5)
}

const NAMA_SHIFT = ['', 'Pagi', 'Siang', 'Malam']

export async function briefingPdf(inp: InputBriefingPdf): Promise<Blob> {
  const { d } = inp
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true })
  doc.setLineWidth(0.5)
  doc.setDrawColor(0)
  const [retail, pertamina] = await Promise.all([dataUrl(logoRetail), dataUrl(logoPertamina)])

  // ---------- Lembar 1: Form Briefing ----------
  const PW = 595.28
  const PH = 841.89
  const x0 = 40
  const W = PW - 80
  doc.addImage(retail, 'PNG', x0 + W - 112, 28, 112, 30)
  let y = 70
  const cA = x0
  const cB = x0 + W * 0.34
  const cR = x0 + W * 0.56
  const xE = x0 + W
  // Baris judul
  kotak(doc, cA, y, cR - cA, 34)
  teks(doc, 'BRIEFING PERGANTIAN SHIFT', (cA + cR) / 2, y + 17, { size: 12, bold: true, align: 'center' })
  kotak(doc, cR, y, xE - cR, 22)
  teks(doc, `No :  ${d.no}`, cR + 3, y + 8, { size: 7.5 })
  kotak(doc, cR, y + 22, xE - cR, 12)
  teks(doc, 'Revisi :', cR + 3, y + 28, { size: 7.5, bold: true })
  y += 34
  // Tanggal / Dipimpin / Diketahui
  const hBlok = 70
  kotak(doc, cA, y, cB - cA, 30)
  kotak(doc, cB, y, cR - cB, 30)
  teks(doc, 'Tanggal :', cA + 3, y + 7, { size: 7.5, bold: true })
  teks(doc, `${inp.tanggalPanjang} · Shift ${inp.shift} (${NAMA_SHIFT[inp.shift] ?? ''}) · ${jamBriefing(inp.shift)}`, cA + 3, y + 20, { size: 8, maxW: cB - cA - 6 })
  teks(doc, 'Dipimpin oleh :', cB + 3, y + 7, { size: 7.5, bold: true })
  teks(doc, d.dipimpin, cB + 3, y + 20, { size: 8, maxW: cR - cB - 6 })
  kotak(doc, cA, y + 30, cB - cA, 12)
  kotak(doc, cB, y + 30, cR - cB, 12)
  teks(doc, 'SPBU :', cA + 3, y + 36, { size: 7.5, bold: true })
  teks(doc, 'Dicatat oleh :', cB + 3, y + 36, { size: 7.5, bold: true })
  kotak(doc, cA, y + 42, cB - cA, hBlok - 42)
  kotak(doc, cB, y + 42, cR - cB, hBlok - 42)
  teks(doc, `${inp.namaSpbu}${inp.kodeSpbu ? ` (${inp.kodeSpbu})` : ''}`, cA + 3, y + 56, { size: 8, maxW: cB - cA - 6 })
  teks(doc, d.dicatat, cB + 3, y + 56, { size: 8, maxW: cR - cB - 6 })
  kotak(doc, cR, y, xE - cR, 12)
  teks(doc, 'Diketahui / disetujui :', cR + 3, y + 6, { size: 7.5, bold: true })
  kotak(doc, cR, y + 12, xE - cR, hBlok - 24)
  kotak(doc, cR, y + hBlok - 12, xE - cR, 12)
  teks(doc, 'Area Business Head', cR + 3, y + hBlok - 6, { size: 7.5 })
  y += hBlok
  // Peserta
  const nRow = Math.max(16, d.peserta.length)
  const hRow = nRow > 16 ? Math.max(9, 176 / nRow) : 11
  const hPeserta = 26 + 12 + nRow * hRow + 4
  doc.line(x0, y, x0, y + hPeserta)
  doc.line(xE, y, xE, y + hPeserta)
  teks(doc, 'Peserta', x0 + 3, y + 7, { size: 7.5, bold: true })
  const tx = x0 + 3
  const col = [tx, tx + 30, tx + 175, tx + 260, tx + 360]
  let ty = y + 24
  ;['No', 'Nama', 'Jabatan', 'Paraf'].forEach((h, i) => {
    kotak(doc, col[i], ty, col[i + 1] - col[i], 11)
    teks(doc, h, (col[i] + col[i + 1]) / 2, ty + 5.5, { size: 7.5, bold: true, align: 'center' })
  })
  ty += 11
  for (let i = 0; i < nRow; i++) {
    const p = d.peserta[i]
    for (let c = 0; c < 4; c++) kotak(doc, col[c], ty, col[c + 1] - col[c], hRow)
    teks(doc, String(i + 1), (col[0] + col[1]) / 2, ty + hRow / 2, { size: 7, align: 'center' })
    if (p) {
      teks(doc, p.nama, col[1] + 3, ty + hRow / 2, { size: 7, maxW: col[2] - col[1] - 6 })
      teks(doc, p.jabatan, col[2] + 3, ty + hRow / 2, { size: 7, maxW: col[3] - col[2] - 6 })
      if (p.paraf) tanda(doc, true, (col[3] + col[4]) / 2, ty + hRow / 2, Math.min(3, hRow / 3.2))
      else teks(doc, 'tidak hadir', (col[3] + col[4]) / 2, ty + hRow / 2, { size: 6.5, align: 'center', italic: true, warna: ABU })
    }
    ty += hRow
  }
  y += hPeserta
  // Ringkasan materi & foto
  const yAkhir = PH - 50
  const cM = x0 + W * 0.49
  kotak(doc, x0, y, cM - x0, yAkhir - y)
  kotak(doc, cM, y, xE - cM, yAkhir - y)
  teks(doc, 'Ringkasan Materi Briefing :', x0 + 3, y + 7, { size: 7.5, bold: true })
  teks(doc, 'Foto Briefing :', cM + 3, y + 7, { size: 7.5, bold: true })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const baris: string[] = doc.splitTextToSize(d.materi.trim() || '-', cM - x0 - 10)
  const maksBaris = Math.floor((yAkhir - y - 22) / 10)
  baris.slice(0, maksBaris).forEach((b, i) => teks(doc, b, x0 + 5, y + 20 + i * 10, { size: 8 }))
  if (d.pertaminaWay.trim() && baris.length + 3 < maksBaris) {
    const yw = y + 20 + (baris.length + 1) * 10
    teks(doc, 'Element Pertamina Way:', x0 + 5, yw, { size: 7.5, bold: true })
    ;(doc.splitTextToSize(d.pertaminaWay.trim(), cM - x0 - 10) as string[]).slice(0, maksBaris - baris.length - 3).forEach((b, i) => teks(doc, b, x0 + 5, yw + 10 + i * 10, { size: 8 }))
  }
  // Foto: grid menyesuaikan jumlah.
  const fx = cM + 6
  const fy = y + 16
  const fw = xE - cM - 12
  const fh = yAkhir - y - 22
  if (inp.foto.length) {
    const n = Math.min(inp.foto.length, 6)
    const kol = n === 1 ? 1 : 2
    const brs = Math.ceil(n / kol)
    const gw = (fw - (kol - 1) * 4) / kol
    const gh = (fh - (brs - 1) * 4) / brs
    for (let i = 0; i < n; i++) {
      const src = inp.foto[i]
      const { w, h } = await ukuran(src)
      const s = Math.min(gw / w, gh / h)
      const cx = fx + (i % kol) * (gw + 4)
      const cy = fy + Math.floor(i / kol) * (gh + 4)
      doc.addImage(src, 'JPEG', cx + (gw - w * s) / 2, cy + (gh - h * s) / 2, w * s, h * s, undefined, 'FAST')
    }
  } else if (d.terkirimAt) {
    teks(doc, 'Foto sudah dikirim ke grup WhatsApp dan dihapus dari aplikasi.', fx + fw / 2, fy + fh / 2, { size: 7.5, italic: true, align: 'center', warna: ABU })
  }

  // ---------- Lembar 2 & 3 (A4 mendatar) ----------
  const LW = 841.89
  const lx = 48
  const lW = LW - 96
  const hadir = d.operator
  const nOp = Math.max(25, hadir.length)
  const kepala = (judul: string, wayLengkap: boolean) => {
    doc.addPage('a4', 'landscape')
    doc.setLineWidth(0.5)
    teks(doc, judul, LW / 2, 46, { size: 10, bold: true, align: 'center' })
    doc.addImage(pertamina, 'PNG', LW - lx - 104, 40, 104, 45)
    let hy = 66
    teks(doc, 'No. SPBU', lx, hy, { size: 7.5, bold: true })
    teks(doc, ':', lx + 150, hy, { size: 7.5, bold: true })
    teks(doc, inp.kodeSpbu || '-', lx + 192, hy, { size: 7.5, bold: true, align: 'center' })
    doc.line(lx + 158, hy + 6, lx + 245, hy + 6)
    hy += 18
    const foreman = (s: number) => (inp.shift === s ? d.dipimpin : '')
    teks(doc, 'Nama Foreman', lx, hy, { size: 7.5, bold: true })
    teks(doc, 'Pagi', lx + 80, hy, { size: 7.5, bold: true })
    teks(doc, foreman(1), lx + 162, hy, { size: 7.5, maxW: 140 })
    doc.line(lx + 158, hy + 6, lx + 305, hy + 6)
    teks(doc, 'Malam', lx + 335, hy, { size: 7.5, bold: true })
    teks(doc, ':', lx + 365, hy, { size: 7.5 })
    teks(doc, foreman(3), lx + 375, hy, { size: 7.5, maxW: 140 })
    doc.line(lx + 371, hy + 6, lx + 520, hy + 6)
    hy += 16
    teks(doc, 'Siang', lx + 80, hy, { size: 7.5, bold: true })
    teks(doc, foreman(2), lx + 162, hy, { size: 7.5, maxW: 140 })
    doc.line(lx + 158, hy + 6, lx + 305, hy + 6)
    hy += 18
    if (wayLengkap) {
      teks(doc, 'Element pertamina way yang dibahas hari ini', lx, hy, { size: 7.5, bold: true })
      teks(doc, 'Tanggal', LW - lx - 160, hy, { size: 7.5, bold: true })
      teks(doc, inp.tanggalPanjang, LW - lx - 122, hy, { size: 7.5, maxW: 120 })
      doc.line(LW - lx - 125, hy + 6, LW - lx, hy + 6)
      for (const [s, nama] of [
        [1, 'Shift Pagi'],
        [2, 'Shift Siang'],
        [3, 'Shift Malam'],
      ] as const) {
        hy += 16
        teks(doc, nama, lx + 80, hy, { size: 7.5, bold: true })
        if (inp.shift === s) teks(doc, d.pertaminaWay.trim(), lx + 162, hy, { size: 7.5, maxW: 330 })
        doc.line(lx + 158, hy + 6, lx + 495, hy + 6)
      }
      hy += 18
    } else {
      teks(doc, 'Tanggal', LW - lx - 160, hy - 34, { size: 7.5, bold: true })
      teks(doc, inp.tanggalPanjang, LW - lx - 122, hy - 34, { size: 7.5, maxW: 120 })
      doc.line(LW - lx - 125, hy - 28, LW - lx, hy - 28)
    }
    return hy
  }

  // Lembar 2: Checklist Briefing Operator
  let yy = kepala('CHECKLIST BRIEFING OPERATOR SEBELUM SHIFT MULAI', true)
  {
    const cols = [18, 100, 64, 46, 34, ...SERAGAM.map(() => 26), ...PENAMPILAN.map(() => 26)]
    const tetap = cols.reduce((a, b) => a + b, 0)
    cols.push(lW - tetap)
    const xs = cols.reduce<number[]>((a, w) => [...a, a[a.length - 1] + w], [lx])
    const h1 = 13
    const h2 = 13
    const rowH = Math.min(11.5, (595.28 - 80 - (yy + h1 + h2)) / nOp)
    // Kepala tabel 2 tingkat
    const span = (c0: number, c1: number, label: string, h: number, yTop: number) => {
      kotak(doc, xs[c0], yTop, xs[c1] - xs[c0], h)
      const ls: string[] = label.split('\n')
      ls.forEach((l, i) => teks(doc, l, (xs[c0] + xs[c1]) / 2, yTop + h / 2 + (i - (ls.length - 1) / 2) * 8, { size: 7, bold: true, align: 'center' }))
    }
    span(0, 1, 'No.', h1 + h2, yy)
    span(1, 2, 'Nama', h1 + h2, yy)
    span(2, 3, 'Jabatan', h1 + h2, yy)
    span(3, 4, 'Kehadiran ¹', h1 + h2, yy)
    span(4, 5, 'Tepat\nWaktu ²', h1 + h2, yy)
    span(5, 5 + SERAGAM.length, 'Seragam ³', h1, yy)
    span(5 + SERAGAM.length, 5 + SERAGAM.length + PENAMPILAN.length, 'Penampilan ³', h1, yy)
    span(xs.length - 2, xs.length - 1, 'Keterangan', h1 + h2, yy)
    ;[...SERAGAM, ...PENAMPILAN].forEach(([, l], i) => {
      kotak(doc, xs[5 + i], yy + h1, xs[6 + i] - xs[5 + i], h2)
      teks(doc, l, (xs[5 + i] + xs[6 + i]) / 2, yy + h1 + h2 / 2, { size: 5.8, bold: true, align: 'center' })
    })
    yy += h1 + h2
    for (let i = 0; i < nOp; i++) {
      const o = hadir[i]
      for (let c = 0; c < xs.length - 1; c++) kotak(doc, xs[c], yy, xs[c + 1] - xs[c], rowH)
      teks(doc, String(i + 1), (xs[0] + xs[1]) / 2, yy + rowH / 2, { size: 6.5, bold: true, align: 'center' })
      if (o) {
        const m = yy + rowH / 2
        teks(doc, o.nama, xs[1] + 2, m, { size: 6.5, maxW: cols[1] - 4 })
        teks(doc, o.jabatan, xs[2] + 2, m, { size: 6.5, maxW: cols[2] - 4 })
        tanda(doc, o.hadir, (xs[3] + xs[4]) / 2, m, Math.min(3, rowH / 3.4))
        if (o.hadir) {
          tanda(doc, o.tepat, (xs[4] + xs[5]) / 2, m, Math.min(3, rowH / 3.4))
          ;[...SERAGAM, ...PENAMPILAN].forEach(([k], j) => tanda(doc, o.cek[k], (xs[5 + j] + xs[6 + j]) / 2, m, Math.min(3, rowH / 3.4)))
        }
        teks(doc, o.ket, xs[xs.length - 2] + 2, m, { size: 6.5, maxW: cols[cols.length - 1] - 4 })
      }
      yy += rowH
    }
    yy += 14
    for (const f of [
      '¹ )Beri tanda " √ " jika operator hadir, " X " jika operator tidak hadir.',
      '² )Beri tanda " √ " jika operator tepat waktu, " X " jika operator tidak tepat waktu.',
      '³ )Beri tanda " √ " di kolom yang sesuai jika atribut yang dikenakan dan/atau penampilan operator telah sesuai dengan standar Pertamina Way, " X " jika tidak.',
    ]) {
      teks(doc, f.replace(/√/g, 'V'), lx + 40, yy, { size: 6.5, italic: true })
      yy += 10
    }
  }

  // Lembar 3: Checklist Kebersihan & Perawatan
  yy = kepala('CHECKLIST KEBERSIHAN DAN PERAWATAN DI AWAL SHIFT', false)
  {
    const cols = [26, 120, ...POMPA.map(() => 50), ...PULAU.map(() => 46)]
    const tetap = cols.reduce((a, b) => a + b, 0)
    cols.push(lW - tetap)
    const xs = cols.reduce<number[]>((a, w) => [...a, a[a.length - 1] + w], [lx])
    const h1 = 26
    const h2 = 22
    const rowH = Math.min(12.5, (595.28 - 70 - (yy + h1 + h2)) / nOp)
    const span = (c0: number, c1: number, label: string, h: number, yTop: number) => {
      kotak(doc, xs[c0], yTop, xs[c1] - xs[c0], h)
      const ls: string[] = doc.setFont('helvetica', 'bold').setFontSize(7).splitTextToSize(label, xs[c1] - xs[c0] - 4)
      ls.forEach((l, i) => teks(doc, l, (xs[c0] + xs[c1]) / 2, yTop + h / 2 + (i - (ls.length - 1) / 2) * 8, { size: 7, bold: true, align: 'center' }))
    }
    span(0, 1, 'No.', h1 + h2, yy)
    span(1, 2, 'Nama Operator', h1 + h2, yy)
    span(2, 2 + POMPA.length, 'Kebersihan & perawatan pompa dispenser ¹', h1, yy)
    span(2 + POMPA.length, 2 + POMPA.length + PULAU.length, 'Kebersihan & perawatan pulau dispenser ¹', h1, yy)
    span(xs.length - 2, xs.length - 1, 'Keterangan', h1 + h2, yy)
    ;[...POMPA, ...PULAU].forEach(([, l], i) => span(2 + i, 3 + i, l, h2, yy + h1))
    yy += h1 + h2
    for (let i = 0; i < nOp; i++) {
      const o = hadir[i]
      for (let c = 0; c < xs.length - 1; c++) kotak(doc, xs[c], yy, xs[c + 1] - xs[c], rowH)
      teks(doc, String(i + 1), (xs[0] + xs[1]) / 2, yy + rowH / 2, { size: 6.5, align: 'center' })
      if (o) {
        const m = yy + rowH / 2
        teks(doc, o.nama, xs[1] + 2, m, { size: 6.5, maxW: cols[1] - 4 })
        if (o.hadir) [...POMPA, ...PULAU].forEach(([k], j) => tanda(doc, o.cek[k], (xs[2 + j] + xs[3 + j]) / 2, m, Math.min(3, rowH / 3.4)))
        teks(doc, o.hadir === false ? 'Tidak hadir' : o.ketBersih, xs[xs.length - 2] + 2, m, { size: 6.5, maxW: cols[cols.length - 1] - 4, italic: o.hadir === false })
      }
      yy += rowH
    }
    yy += 14
    teks(doc, 'Catatan', lx, yy, { size: 7 })
    teks(doc, '¹ )Beri tanda " V " jika sudah bersih dan tidak ada kerusakan, " X " tidak.', lx + 30, yy + 11, { size: 6.5, italic: true })
  }

  return doc.output('blob')
}
