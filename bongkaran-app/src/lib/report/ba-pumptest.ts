/**
 * PDF Berita Acara Pump Test & Pengembalian BBM untuk satu tanggal: semua pump test (uji kualitas
 * density harian, uji kuantitas Q&Q, uji takaran 20 L) per nozzle, rekap volume per produk, evidence
 * struk + pengembalian minyak dengan paraf security, tanda tangan petugas, security SPBU, dan pengawas.
 * Versi lengkap menambah lampiran semua foto evidence per catatan uji.
 */
import { jsPDF } from 'jspdf'
import { formatNumber } from '@/lib/format'
import { LABEL_PUMP_TEST, type BarisPumpTest } from '@/lib/pumptest'
import type { Settings } from '@/lib/sop'
import { adaTidak, BAWAH, baris, blokTtd, ddmmyyyy, hash, HIJAU, kakiHalaman, kepala, kotakRingkas, lampiranFoto, LEBAR, M, MERAH, penandaUnik, pita, tabel, type GrupFoto } from '@/lib/report/ba-umum'
import { cekBatal } from '@/lib/ekspor'

export interface BaPumpTestInput {
  tanggal: string
  rows: BarisPumpTest[]
  settings: Settings
  fotoData?: Record<string, string>
}

const urut = (rows: BarisPumpTest[]) => [...rows].sort((a, b) => a.jam.localeCompare(b.jam) || a.nozzle.localeCompare(b.nozzle, 'id', { numeric: true }))

/** Satu baris per catatan sumber (density harian berbagi satu struk & pengembalian untuk semua produk). */
export function catatanPumpTest(rows: BarisPumpTest[]) {
  const m = new Map<string, BarisPumpTest[]>()
  for (const r of urut(rows)) m.set(r.rekId, [...(m.get(r.rekId) ?? []), r])
  return [...m.values()].map((rs) => {
    const r = rs[0]
    const judul =
      r.jenis === 'takaran'
        ? `Uji takaran · Nozzle ${r.nozzle} ${r.produk}`
        : `${LABEL_PUMP_TEST[r.jenis]} · ${[...new Set(rs.map((x) => x.produk))].join(', ')}`
    return { rekId: r.rekId, judul, jam: r.jam, liter: rs.reduce((s, x) => s + x.liter, 0), rows: rs, r }
  })
}

export function nomorBaPumpTest(kode: string, tanggal: string, rows: BarisPumpTest[]) {
  return `PT/${kode || 'SPBU'}/${hash(`${tanggal}|${urut(rows).map((r) => `${r.key}:${r.liter}`).join('|')}`).slice(0, 4)}`
}

export async function exportBaPumpTestPdf({ tanggal, rows: masuk, settings, fotoData }: BaPumpTestInput, lampiran: boolean, filename: string) {
  const rows = urut(masuk)
  const kode = settings.kodeSpbu?.trim() || ''
  const nama = settings.namaSpbu?.trim() || 'SPBU'
  const noBa = nomorBaPumpTest(kode, tanggal, rows)
  const h = hash(`${tanggal};${rows.map((r) => `${r.key}|${r.liter}|${r.struk}|${r.kembali}|${r.ttd?.security?.nama ?? ''}`).join(';')}`)
  const verif = `${h.slice(0, 4)}-${h.slice(4, 8)}`
  const catatan = catatanPumpTest(rows)
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' })
  doc.setProperties({ title: `Berita Acara Pump Test ${noBa}`, subject: 'Berita Acara Pump Test & Pengembalian BBM', creator: `HERMES · ${nama}` })
  const judul = 'BERITA ACARA PUMP TEST & PENGEMBALIAN BBM'
  const sub = nama.toUpperCase()
  const lanjut = () => kepala(doc, judul, sub)
  let y = lanjut()

  // Informasi
  y = pita(doc, y, 'INFORMASI SPBU & PUMP TEST')
  const petugas = [...new Set(rows.map((r) => r.petugas).filter(Boolean))].join(', ') || '-'
  const jam = rows.map((r) => r.jam).filter(Boolean).sort()
  const info: [string, string, string, string][] = [
    ['Nomor SPBU', kode || '-', 'Nama SPBU', nama],
    ['Alamat', settings.alamatSpbu?.trim() || '-', 'No. Berita Acara', noBa],
    ['Tanggal Uji', ddmmyyyy(tanggal), 'Tanggal Laporan', ddmmyyyy(new Date().toISOString().slice(0, 10))],
    ['Petugas Uji', petugas, 'Jam Uji', jam.length ? (jam[0] === jam[jam.length - 1] ? jam[0] : `${jam[0]} - ${jam[jam.length - 1]}`) : '-'],
  ]
  const li = [100, LEBAR / 2 - 100, 100, LEBAR / 2 - 100]
  for (const [a, b, c, d] of info) y = baris(doc, y, li, [{ t: a, bold: true, align: 'left' }, { t: b, align: 'left' }, { t: c, bold: true, align: 'left' }, { t: d, align: 'left' }], { minH: 21 })
  y += 12

  // Rincian pump test
  y = pita(doc, y, 'RINCIAN PUMP TEST PER NOZZLE')
  const lr = [24, 40, 104, 50, 80, 52, LEBAR - 24 - 40 - 104 - 50 - 80 - 52]
  y = tabel(
    doc,
    y,
    lr,
    ['No', 'Jam', 'Jenis uji', 'Nozzle', 'Produk', 'Volume (L)', 'Hasil'],
    rows.map((r, i) => [
      { t: String(i + 1) },
      { t: r.jam || '-' },
      { t: LABEL_PUMP_TEST[r.jenis], align: 'left' as const },
      { t: r.nozzle || '-' },
      { t: r.produk.toUpperCase() },
      { t: formatNumber(r.liter, 1) },
      { t: r.hasil, align: 'left' as const, color: r.lewat ? MERAH : undefined, bold: r.lewat },
    ]),
    lanjut,
  )
  y += 12

  // Rekap per produk
  const perProduk = [...new Set(rows.map((r) => r.produk))].map((p) => ({ p, l: rows.filter((r) => r.produk === p).reduce((s, r) => s + r.liter, 0), n: rows.filter((r) => r.produk === p).length }))
  const total = rows.reduce((s, r) => s + r.liter, 0)
  if (y + 60 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y = pita(doc, y, 'REKAP VOLUME DIKEMBALIKAN KE TANGKI')
  const lp = [LEBAR - 200, 100, 100]
  y = tabel(
    doc,
    y,
    lp,
    ['Produk', 'Jumlah uji', 'Volume (L)'],
    [...perProduk.map((x) => [{ t: x.p.toUpperCase(), align: 'left' as const }, { t: String(x.n) }, { t: formatNumber(x.l, 1) }]), [{ t: 'TOTAL', bold: true, align: 'left' as const }, { t: String(rows.length), bold: true }, { t: formatNumber(total, 1), bold: true }]],
    lanjut,
  )
  y += 12

  // Evidence & saksi per catatan uji
  if (y + 80 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y = pita(doc, y, 'EVIDENCE & SAKSI PENGEMBALIAN MINYAK KE TANGKI')
  const le = [24, LEBAR - 24 - 50 - 76 - 88 - 92, 50, 76, 88, 92]
  y = tabel(
    doc,
    y,
    le,
    ['No', 'Catatan uji', 'Struk', 'Pengembalian', 'Saksi security', 'Paraf security'],
    catatan.map((c, i) => [
      { t: String(i + 1) },
      { t: `${c.jam} · ${c.judul} · ${formatNumber(c.liter, 1)} L`, align: 'left' as const },
      adaTidak(c.r.struk),
      adaTidak(c.r.kembali),
      { t: c.r.ttd?.security?.nama || '-', align: 'left' as const },
      c.r.ttd?.security?.img ? { t: '', img: c.r.ttd.security.img } : { t: '-' },
    ]),
    lanjut,
  )
  y += 10

  const lengkap = catatan.filter((c) => c.r.struk && c.r.kembali && c.r.ttd?.security?.img).length
  const lewat = rows.filter((r) => r.lewat).length
  if (y + 70 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y = kotakRingkas(doc, y, [
    { t: `Total pump test: ${formatNumber(total, 1)} L` },
    { t: `Di luar toleransi: ${lewat}`, warna: lewat ? MERAH : undefined },
    { t: `Evidence lengkap: ${lengkap}/${catatan.length}`, warna: lengkap === catatan.length ? HIJAU : MERAH },
  ])
  y += 14
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  const pernyataan = doc.splitTextToSize(
    `Demikian berita acara ini dibuat dengan sebenarnya. BBM hasil pump test sebanyak ${formatNumber(total, 1)} liter telah dikembalikan ke tangki pendam, tidak dihitung sebagai penjualan, dan disaksikan oleh security SPBU. Bukti struk pump test dan foto pengembalian minyak terlampir.`,
    LEBAR,
  ) as string[]
  doc.text(pernyataan, M, y)
  y += pernyataan.length * 11

  const petugasTtd = penandaUnik(rows.map((r) => r.ttd?.petugas))
  const securityTtd = penandaUnik(rows.map((r) => r.ttd?.security))
  blokTtd(
    doc,
    y,
    [
      { jabatan: 'Petugas Uji', nama: petugasTtd.map((t) => t.nama).join(', ') || rows[0]?.petugas || '', img: petugasTtd.length === 1 ? petugasTtd[0].img : undefined },
      { jabatan: 'Security SPBU', nama: securityTtd.map((t) => t.nama).join(', ') || settings.namaSecurityDefault?.trim() || '', img: securityTtd.length === 1 ? securityTtd[0].img : undefined },
      { jabatan: 'Manajer / Pengawas SPBU', nama: settings.namaPengawasDefault?.trim() || '' },
    ],
    lanjut,
    `${settings.alamatSpbu?.split(',').pop()?.trim() || nama}, ${ddmmyyyy(tanggal)}`,
  )

  if (lampiran) {
    const grup: GrupFoto[] = catatan.map((c, i) => ({ judul: `${i + 1}. ${ddmmyyyy(tanggal)} ${c.jam} · ${c.judul} · ${formatNumber(c.liter, 1)} L`, fotos: c.r.bukti }))
    await lampiranFoto(doc, grup, fotoData, 'LAMPIRAN EVIDENCE PUMP TEST', `${nama.toUpperCase()} · No. BA ${noBa} · ${ddmmyyyy(tanggal)}`)
  }

  kakiHalaman(doc, noBa, verif)
  cekBatal()
  doc.save(filename)
}
