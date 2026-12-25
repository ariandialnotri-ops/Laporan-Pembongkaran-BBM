/**
 * Bagian bersama PDF Berita Acara uji (uji takar & pump test): kepala, pita, tabel bergaris,
 * tabel evidence + paraf security, blok tanda tangan, lampiran foto, dan kaki halaman.
 */
import type { jsPDF } from 'jspdf'
import type { Photo, Signature } from '@/lib/sop'

export const NAVY: [number, number, number] = [31, 78, 121]
export const GARIS: [number, number, number] = [200, 200, 200]
export const HIJAU: [number, number, number] = [56, 118, 29]
export const MERAH: [number, number, number] = [192, 0, 0]
export const ABU: [number, number, number] = [110, 110, 110]

export const PW = 595.28
export const PH = 841.89
export const M = 34
export const LEBAR = PW - M * 2
export const BAWAH = PH - 52

export const ddmmyyyy = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '-')

/** Hash pendek dan stabil dari isi laporan: nomor BA & kode verifikasi berubah bila data berubah. */
export function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0')
}

export type Sel = { t: string; bold?: boolean; color?: [number, number, number]; align?: 'left' | 'center'; img?: string }

/** Satu baris tabel bergaris; tinggi mengikuti teks terpanjang. Sel dengan img menggambar tanda tangan. Mengembalikan y berikutnya. */
export function baris(doc: jsPDF, y: number, lebar: number[], sel: Sel[], opt: { fill?: [number, number, number]; header?: boolean; fs?: number; minH?: number } = {}) {
  const fs = opt.fs ?? 9
  doc.setFontSize(fs)
  const pad = 5
  const teks = sel.map((s, i) => {
    doc.setFont('helvetica', s.bold || opt.header ? 'bold' : 'normal')
    return doc.splitTextToSize(s.t || (s.img ? '' : '-'), lebar[i] - pad * 2) as string[]
  })
  const h = Math.max(opt.minH ?? 19, ...teks.map((l, i) => (sel[i].img ? 34 : l.length * fs * 1.15 + 8)))
  let x = M
  sel.forEach((s, i) => {
    if (opt.fill) {
      doc.setFillColor(...opt.fill)
      doc.rect(x, y, lebar[i], h, 'F')
    }
    doc.setDrawColor(...(opt.header ? NAVY : GARIS))
    doc.setLineWidth(0.6)
    doc.rect(x, y, lebar[i], h, 'S')
    if (s.img) {
      try {
        doc.addImage(s.img, 'PNG', x + 4, y + 3, lebar[i] - 8, h - 6, undefined, 'FAST')
      } catch {
        /* tanda tangan rusak: sel dibiarkan kosong */
      }
    } else {
      doc.setFont('helvetica', s.bold || opt.header ? 'bold' : 'normal')
      doc.setTextColor(...(opt.header ? ([255, 255, 255] as [number, number, number]) : (s.color ?? [0, 0, 0])))
      const tinggiTeks = teks[i].length * fs * 1.15
      const ty = y + (h - tinggiTeks) / 2 + fs * 0.85
      if (s.align === 'left') doc.text(teks[i], x + pad, ty)
      else doc.text(teks[i], x + lebar[i] / 2, ty, { align: 'center' })
    }
    x += lebar[i]
  })
  doc.setTextColor(0, 0, 0)
  return y + h
}

/** Pita judul bagian (latar biru, teks putih). */
export function pita(doc: jsPDF, y: number, judul: string) {
  doc.setFillColor(...NAVY)
  doc.rect(M, y, LEBAR, 21, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(255, 255, 255)
  const t = doc.splitTextToSize(judul, LEBAR - 16) as string[]
  doc.text(t[0], M + 8, y + 14.5)
  doc.setTextColor(0, 0, 0)
  return y + 21
}

export function kepala(doc: jsPDF, judul: string, sub: string) {
  doc.setFillColor(...NAVY)
  doc.rect(M, 34, LEBAR, 29, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13.5)
  doc.setTextColor(255, 255, 255)
  doc.text(judul, PW / 2, 53, { align: 'center' })
  doc.setTextColor(0, 0, 0)
  doc.setFontSize(9.5)
  doc.text(sub, PW / 2, 79, { align: 'center' })
  return 92
}

/** Tabel dengan kepala yang diulang bila pindah halaman. */
export function tabel(doc: jsPDF, y: number, lebar: number[], kepalaSel: string[], isi: Sel[][], lanjut: () => number) {
  const tulisKepala = (yy: number) => baris(doc, yy, lebar, kepalaSel.map((t) => ({ t })), { fill: NAVY, header: true, fs: 8.5, minH: 28 })
  y = tulisKepala(y)
  for (const r of isi) {
    const tinggi = r.some((s) => s.img) ? 36 : 22
    if (y + tinggi > BAWAH) {
      doc.addPage()
      y = tulisKepala(lanjut())
    }
    y = baris(doc, y, lebar, r, { minH: 19.5 })
  }
  return y
}

export async function ukuranGambar(src: string) {
  return new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ w: img.naturalWidth || 3, h: img.naturalHeight || 4 })
    img.onerror = () => resolve({ w: 3, h: 4 })
    img.src = src
  })
}

export interface Penanda {
  jabatan: string
  nama: string
  img?: string
}

/** Blok tanda tangan berjajar (2–3 kolom): jabatan, gambar tanda tangan (bila ada), nama. */
export function blokTtd(doc: jsPDF, y: number, daftar: Penanda[], lanjut: () => number, tempatTanggal?: string) {
  if (y + 120 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y += 22
  if (tempatTanggal) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(tempatTanggal, PW - M, y, { align: 'right' })
    y += 16
  }
  const kol = LEBAR / daftar.length
  daftar.forEach((p, i) => {
    const cx = M + kol * i + kol / 2
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(`${p.jabatan},`, cx, y, { align: 'center' })
    if (p.img) {
      try {
        doc.addImage(p.img, 'PNG', cx - 60, y + 6, 120, 48, undefined, 'FAST')
      } catch {
        /* abaikan tanda tangan rusak */
      }
    }
    doc.setFont('helvetica', 'bold')
    doc.text(p.nama ? `( ${p.nama} )` : '(..............................)', cx, y + 70, { align: 'center' })
    if (!p.img) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...ABU)
      doc.text('tanda tangan basah', cx, y + 80, { align: 'center' })
      doc.setTextColor(0, 0, 0)
    }
  })
  return y + 86
}

/** Tanda tangan terbaru per nama (satu BA bisa memuat beberapa uji oleh orang yang sama). */
export function penandaUnik(ttd: (Signature | undefined)[]) {
  const m = new Map<string, Signature>()
  for (const t of ttd) if (t?.nama) m.set(t.nama.trim().toUpperCase(), t)
  return [...m.values()]
}

export interface GrupFoto {
  judul: string
  fotos: { label: string; p: Photo }[]
}

/** Lampiran foto: tiap grup diberi pita judul, foto 2 kolom dengan label di bawahnya. */
export async function lampiranFoto(doc: jsPDF, grup: GrupFoto[], fotoData: Record<string, string> | undefined, judul: string, sub: string) {
  doc.addPage()
  let y = kepala(doc, judul, sub)
  const kol = (LEBAR - 10) / 2
  const tinggiFoto = 300
  for (const g of grup) {
    if (y + 24 + tinggiFoto + 18 > BAWAH) {
      doc.addPage()
      y = kepala(doc, judul, sub)
    }
    y = pita(doc, y, g.judul)
    y += 4
    if (!g.fotos.length) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(...ABU)
      doc.text('Tidak ada foto pada catatan ini (catatan lama sebelum foto wajib).', M + 4, y + 12)
      doc.setTextColor(0, 0, 0)
      y += 24
      continue
    }
    for (let j = 0; j < g.fotos.length; j += 2) {
      if (y + tinggiFoto + 18 > BAWAH) {
        doc.addPage()
        y = kepala(doc, judul, sub)
      }
      for (let k = 0; k < 2 && j + k < g.fotos.length; k++) {
        const { p, label } = g.fotos[j + k]
        const fx = M + k * (kol + 10)
        const src = fotoData?.[p.id] || p.dataUrl || ''
        doc.setDrawColor(...GARIS)
        doc.rect(fx, y, kol, tinggiFoto, 'S')
        if (src) {
          try {
            const u = await ukuranGambar(src)
            const s = Math.min((kol - 6) / u.w, (tinggiFoto - 6) / u.h)
            const w = u.w * s
            const h = u.h * s
            doc.addImage(src, 'JPEG', fx + (kol - w) / 2, y + (tinggiFoto - h) / 2, w, h)
          } catch {
            doc.setFontSize(8.5)
            doc.text('(foto tidak dapat dimuat)', fx + kol / 2, y + tinggiFoto / 2, { align: 'center' })
          }
        } else {
          doc.setFontSize(8.5)
          doc.text('(foto tidak tersedia)', fx + kol / 2, y + tinggiFoto / 2, { align: 'center' })
        }
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.5)
        doc.setTextColor(...ABU)
        doc.text(label, fx + kol / 2, y + tinggiFoto + 11, { align: 'center' })
        doc.setTextColor(0, 0, 0)
      }
      y += tinggiFoto + 18
    }
    y += 10
  }
}

/** Kaki halaman di semua halaman: nomor BA, kode verifikasi, nomor halaman. */
export function kakiHalaman(doc: jsPDF, noBa: string, verif: string) {
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setDrawColor(...GARIS)
    doc.setLineWidth(0.5)
    doc.line(M, PH - 36, PW - M, PH - 36)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...ABU)
    doc.text(`HERMES · No. BA ${noBa}`, M, PH - 24)
    doc.text(`Kode verifikasi laporan: ${verif}`, PW / 2, PH - 24, { align: 'center' })
    doc.text(`Hal ${i} / ${n}`, PW - M, PH - 24, { align: 'right' })
    doc.setTextColor(0, 0, 0)
  }
}

/** Kotak ringkasan sebaris. */
export function kotakRingkas(doc: jsPDF, y: number, isi: { t: string; warna?: [number, number, number] }[]) {
  let x = M
  const w = LEBAR / isi.length
  for (const k of isi) {
    doc.setDrawColor(...GARIS)
    doc.rect(x, y, w, 30, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...(k.warna ?? ([0, 0, 0] as [number, number, number])))
    doc.text(k.t, x + 8, y + 19)
    doc.setTextColor(0, 0, 0)
    x += w
  }
  return y + 30
}

export const adaTidak = (v: boolean): Sel => ({ t: v ? 'Ada' : 'Tidak ada', bold: true, color: v ? HIJAU : MERAH })
