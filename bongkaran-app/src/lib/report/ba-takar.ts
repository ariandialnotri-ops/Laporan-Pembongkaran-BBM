/**
 * PDF Berita Acara Uji Takar (tera bejana ukur 20 L) untuk satu tanggal uji, mengikuti format
 * laporan uji takar SPBU: info SPBU, hasil per nozzle, ringkasan, tanda tangan.
 * dan evidence (struk pump test, pengembalian minyak ke tangki, paraf security), lalu tanda tangan
 * petugas, security SPBU, dan pengawas. Versi lengkap menambah lampiran semua foto per hasil.
 */
import { jsPDF } from 'jspdf'
import type { TakarRecord } from '@/lib/daily'
import { parseAngka } from '@/lib/format'
import type { Settings } from '@/lib/sop'
import { FOTO_TAKAR, fotoTakar, opsiLabel, takarStatus, TOLERANSI_TAKAR_ML } from '@/lib/takar'
import { ABU, adaTidak, baris, blokTtd, ddmmyyyy, hash, HIJAU, kakiHalaman, kepala, kotakRingkas, lampiranFoto, LEBAR, M, MERAH, BAWAH, penandaUnik, pita, tabel } from '@/lib/report/ba-umum'
import { cekBatal } from '@/lib/ekspor'

export interface BaTakarInput {
  tanggal: string
  records: TakarRecord[]
  settings: Settings
  /** Isi foto (dataURL) per id foto; wajib untuk versi dengan lampiran. */
  fotoData?: Record<string, string>
}

/** Baris hasil, urut nomor nozzle lalu P sebelum M. */
export function barisTakar(records: TakarRecord[]) {
  return [...records].sort(
    (a, b) => a.data.nozzle.localeCompare(b.data.nozzle, 'id', { numeric: true }) || a.data.opsi.localeCompare(b.data.opsi) * -1 || a.createdAt - b.createdAt,
  )
}

export function nomorBaTakar(kode: string, tanggal: string, records: TakarRecord[]) {
  const isi = barisTakar(records).map((r) => `${r.id}:${r.data.hasilMl}`).join('|')
  return `UT/${kode || 'SPBU'}/${hash(`${tanggal}|${isi}`).slice(0, 4)}`
}

function kodeVerifikasi(tanggal: string, records: TakarRecord[]) {
  const isi = barisTakar(records)
    .map((r) => `${r.data.nozzle}|${r.data.produk}|${r.data.opsi}|${r.data.hasilMl}|${r.data.jam}|${r.data.petugas}`)
    .join(';')
  const h = hash(`${tanggal};${isi}`)
  return `${h.slice(0, 4)}-${h.slice(4, 8)}`
}

const qtyVar = (hasilMl: string) => {
  const v = parseAngka(hasilMl)
  return v === null ? '-' : `${((v / 20000) * 100).toFixed(2)}%`
}

export async function exportBaTakarPdf({ tanggal, records, settings, fotoData }: BaTakarInput, lampiran: boolean, filename: string) {
  const rows = barisTakar(records)
  const kode = settings.kodeSpbu?.trim() || ''
  const nama = settings.namaSpbu?.trim() || 'SPBU'
  const noBa = nomorBaTakar(kode, tanggal, rows)
  const verif = kodeVerifikasi(tanggal, rows)
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' })
  doc.setProperties({ title: `Berita Acara Uji Takar ${noBa}`, subject: 'Berita Acara Uji Takar SPBU', creator: `HERMES · ${nama}` })
  const judul = 'BERITA ACARA UJI TAKAR - TERA BEJANA UKUR 20 L'
  const sub = nama.toUpperCase()
  const lanjut = () => kepala(doc, judul, sub)

  let y = kepala(doc, judul, sub)

  // Informasi SPBU & uji
  y = pita(doc, y, 'INFORMASI SPBU & UJI TAKAR')
  const petugas = [...new Set(rows.map((r) => r.data.petugas).filter(Boolean))].join(', ') || '-'
  const jam = rows.map((r) => r.data.jam).filter(Boolean).sort()
  const info: [string, string, string, string][] = [
    ['Nomor SPBU', kode || '-', 'Nama SPBU', nama],
    ['Alamat', settings.alamatSpbu?.trim() || '-', 'No. Berita Acara', noBa],
    ['Tanggal Uji', ddmmyyyy(tanggal), 'Tanggal Laporan', ddmmyyyy(new Date().toISOString().slice(0, 10))],
    ['Petugas Uji', petugas, 'Jam Uji', jam.length ? (jam[0] === jam[jam.length - 1] ? jam[0] : `${jam[0]} - ${jam[jam.length - 1]}`) : '-'],
  ]
  const li = [100, LEBAR / 2 - 100, 100, LEBAR / 2 - 100]
  for (const [a, b, c, d] of info) y = baris(doc, y, li, [{ t: a, bold: true, align: 'left' }, { t: b, align: 'left' }, { t: c, bold: true, align: 'left' }, { t: d, align: 'left' }], { minH: 21 })
  y += 12

  // Hasil per nozzle
  y = pita(doc, y, 'HASIL UJI TAKAR PER NOZZLE')
  const ln = [50, 86, 118, 40, 72, 70, LEBAR - 50 - 86 - 118 - 40 - 72 - 70]
  y = tabel(
    doc,
    y,
    ln,
    ['Nozzle Number', 'Tanggal & Jam', 'Product', 'Mode', 'Hasil Tera (ml)', 'Qty Var (%)', 'Keterangan'],
    rows.map((r) => {
      const lewat = takarStatus(r.data.hasilMl) === 'lewat'
      const v = parseAngka(r.data.hasilMl)
      return [
        { t: r.data.nozzle },
        { t: `${ddmmyyyy(r.tanggal)} ${r.data.jam || ''}`.trim() },
        { t: r.data.produk.toUpperCase() },
        { t: r.data.opsi },
        { t: v === null ? '-' : String(v) },
        { t: qtyVar(r.data.hasilMl) },
        { t: lewat ? 'Tidak Sesuai' : 'Sesuai', bold: true, color: lewat ? MERAH : HIJAU },
      ]
    }),
    lanjut,
  )
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...ABU)
  doc.text(`Mode: P = Preset, M = Manual · Batas tera ${TOLERANSI_TAKAR_ML} ml/20 L · Qty Var = hasil tera / 20.000 ml`, M, y + 12)
  doc.setTextColor(0, 0, 0)
  y += 26

  // Evidence & saksi pengembalian minyak
  if (y + 80 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y = pita(doc, y, 'EVIDENCE & SAKSI PENGEMBALIAN MINYAK KE TANGKI')
  const le = [28, 112, 70, 90, LEBAR - 28 - 112 - 70 - 90 - 96, 96]
  y = tabel(
    doc,
    y,
    le,
    ['No', 'Nozzle · Produk · Mode', 'Struk pump test', 'Pengembalian minyak', 'Saksi security', 'Paraf security'],
    rows.map((r, i) => [
      { t: String(i + 1) },
      { t: `${r.data.nozzle} · ${r.data.produk} · ${r.data.opsi}`, align: 'left' as const },
      adaTidak(fotoTakar(r.data, 'struk').length > 0),
      adaTidak(fotoTakar(r.data, 'kembali').length > 0),
      { t: r.data.ttd?.security?.nama || '-', align: 'left' as const },
      r.data.ttd?.security?.img ? { t: '', img: r.data.ttd.security.img } : { t: '-' },
    ]),
    lanjut,
  )
  y += 10

  // Ringkasan
  const nozzleSpbu = settings.nozzles ?? []
  const nozzleDiuji = new Set(rows.map((r) => r.data.nozzle.trim().toUpperCase())).size
  const totalNozzle = Math.max(nozzleSpbu.length, nozzleDiuji)
  const lewat = rows.filter((r) => takarStatus(r.data.hasilMl) === 'lewat').length
  const lengkap = rows.filter((r) => fotoTakar(r.data, 'struk').length && fotoTakar(r.data, 'kembali').length && r.data.ttd?.security?.img).length
  if (y + 80 > BAWAH) {
    doc.addPage()
    y = lanjut()
  }
  y = kotakRingkas(doc, y, [
    { t: `Nozzle diperiksa: ${nozzleDiuji} dari ${totalNozzle}` },
    { t: `Di bawah toleransi: ${lewat}`, warna: lewat ? MERAH : undefined },
    { t: `Evidence lengkap: ${lengkap}/${rows.length}`, warna: lengkap === rows.length ? HIJAU : MERAH },
  ])
  y += 14
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  const pernyataan = doc.splitTextToSize(
    `Demikian berita acara ini dibuat dengan sebenarnya. BBM hasil uji takar sebanyak ${rows.length * 20} liter (${rows.length} x 20 L) telah dikembalikan ke tangki pendam dan disaksikan oleh security SPBU, dibuktikan dengan struk pump test dan foto pengembalian minyak pada lampiran.`,
    LEBAR,
  ) as string[]
  doc.text(pernyataan, M, y)
  y += pernyataan.length * 11

  // Tanda tangan: petugas & security dari e-sign di form uji (terbaru per nama), pengawas tanda tangan basah.
  const petugasTtd = penandaUnik(rows.map((r) => r.data.ttd?.petugas))
  const securityTtd = penandaUnik(rows.map((r) => r.data.ttd?.security))
  const pt = petugasTtd[petugasTtd.length - 1]
  const sc = securityTtd[securityTtd.length - 1]
  blokTtd(
    doc,
    y,
    [
      { jabatan: 'Petugas Uji', nama: petugasTtd.map((t) => t.nama).join(', ') || rows[0]?.data.petugas || '', img: petugasTtd.length === 1 ? pt?.img : undefined },
      { jabatan: 'Security SPBU', nama: securityTtd.map((t) => t.nama).join(', ') || settings.namaSecurityDefault?.trim() || '', img: securityTtd.length === 1 ? sc?.img : undefined },
      { jabatan: 'Manajer / Pengawas SPBU', nama: settings.namaPengawasDefault?.trim() || '' },
    ],
    lanjut,
    `${settings.alamatSpbu?.split(',').pop()?.trim() || nama}, ${ddmmyyyy(tanggal)}`,
  )

  // Lampiran foto
  if (lampiran) {
    const grup = rows.map((r, i) => {
      const lw = takarStatus(r.data.hasilMl) === 'lewat'
      const v = parseAngka(r.data.hasilMl)
      return {
        judul: `${i + 1}. ${ddmmyyyy(r.tanggal)} ${r.data.jam} · Nozzle ${r.data.nozzle} · ${r.data.produk.toUpperCase()} · ${opsiLabel(r.data.opsi)} (${r.data.opsi}) · ${v === null ? '-' : v} ml · ${lw ? 'Tidak Sesuai' : 'Sesuai'}`,
        fotos: FOTO_TAKAR.flatMap((f) => fotoTakar(r.data, f.key).map((p) => ({ p, label: f.label }))),
      }
    })
    await lampiranFoto(doc, grup, fotoData, 'LAMPIRAN EVIDENCE UJI TAKAR', `${nama.toUpperCase()} · No. BA ${noBa} · ${ddmmyyyy(tanggal)}`)
  }

  kakiHalaman(doc, noBa, verif)
  cekBatal()
  doc.save(filename)
}
