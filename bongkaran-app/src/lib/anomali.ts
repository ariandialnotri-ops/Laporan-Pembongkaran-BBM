/**
 * Daftar anomali Executive Summary, dikelompokkan per kategori utama:
 * Kualitas (kualitas harian, pasca penerimaan, kaleng sample), Kuantitas (uji tera / takaran),
 * HSSE (laporan kejadian & kerusakan, pengecekan APAR/APAB), Finance (laporan sales/closing, petty cash),
 * Operation (losses, kepatuhan housekeeping & perawatan, pembongkaran). Hanya fakta dari data aplikasi.
 */
import { kondisiSemua, type KondisiUnit } from '@/lib/apar'
import { ringkasClosing, type ClosingData } from '@/lib/closing'
import type { Catatan } from '@/lib/catatan'
import { bejanaStatus, qqD15, type AparRecord, type InsidenRecord, type QqRecord, type TakarRecord } from '@/lib/daily'
import { formatTanggalIso } from '@/lib/date'
import { jenisLabel, statusMeta } from '@/lib/insiden'
import { kepatuhanBulan, type OpsRecord } from '@/lib/ops'
import { perluSettlement, rupiah, type PettyRecord } from '@/lib/petty'
import { acuanD15 } from '@/lib/ringkasan'
import type { ReportSummary, Rules, Settings } from '@/lib/sop'
import { takarStatus } from '@/lib/takar'
import { tripLoss, kunciNopol, tampilNopol } from '@/lib/losses'

export type KategoriAnomali = 'Kualitas' | 'Kuantitas' | 'HSSE' | 'Finance' | 'Operation'
export const KATEGORI_ANOMALI: { key: KategoriAnomali; desc: string }[] = [
  { key: 'Kualitas', desc: 'Kualitas harian, pasca penerimaan, kaleng sample' },
  { key: 'Kuantitas', desc: 'Uji tera / takaran' },
  { key: 'HSSE', desc: 'Laporan kejadian & kerusakan, pengecekan APAR/APAB' },
  { key: 'Finance', desc: 'Laporan sales (closing shift), petty cash' },
  { key: 'Operation', desc: 'Losses, housekeeping, perawatan, pembongkaran' },
]

export interface Anomali {
  kategori: KategoriAnomali
  /** Sub kategori, mis. "Kualitas harian". */
  sub: string
  tanggal: string
  judul: string
  detail: string
  /** Tingkat: tinggi (merah) atau sedang (kuning). */
  tingkat: 'tinggi' | 'sedang'
  ke: string
}

export interface DataAnomali {
  dari: string
  sampai: string
  hariIni: string
  daily: { kind: string }[]
  reports: ReportSummary[]
  rules: Rules
  settings: Settings
  ops: OpsRecord[] | null
  formRawat: string[]
  formHk: string[]
  closing: Catatan<ClosingData>[] | null
  petty: PettyRecord[] | null
}

const fmtD = (n: number) => n.toLocaleString('id-ID', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const bertanda = (n: number, d = 0, sat = '') => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })}${sat}`

export function daftarAnomali(d: DataAnomali): Anomali[] {
  const out: Anomali[] = []
  const dalam = (t: string) => !!t && t >= d.dari && t <= d.sampai
  const tol = d.rules.densityTolerance

  // ================= KUALITAS =================
  const qq = d.daily.filter((x): x is QqRecord => x.kind === 'qq' && dalam((x as QqRecord).tanggal))
  for (const r of qq) {
    if (r.data.terlambat) out.push({ kategori: 'Kualitas', sub: 'Kualitas harian', tanggal: r.tanggal, judul: 'Uji density harian terlambat', detail: `Selesai setelah batas 10.00${r.data.petugas ? ` · ${r.data.petugas}` : ''}`, tingkat: 'sedang', ke: '/kualitas/density' })
    for (const k of r.data.kualitas) {
      const d15 = qqD15(k).d15
      const ref = acuanD15(d.reports, k.produk, r.tanggal)
      if (!d15 || !ref) continue
      const sel = d15.value - ref.d15
      if (Math.abs(sel) > tol + 1e-9)
        out.push({ kategori: 'Kualitas', sub: 'Kualitas harian', tanggal: r.tanggal, judul: `Density ${k.produk} di luar toleransi`, detail: `D15 ${fmtD(d15.value)} vs acuan ${fmtD(ref.d15)} (selisih ${bertanda(sel, 4)}; toleransi ±${fmtD(tol)})`, tingkat: 'tinggi', ke: '/laporan/kualitas' })
    }
  }
  const selesai = d.reports.filter((r) => r.status !== 'draft' && dalam(r.tanggal))
  for (const r of selesai) {
    if (r.sample2Jam && r.sample2Jam.ok === false)
      out.push({ kategori: 'Kualitas', sub: 'Pasca penerimaan', tanggal: r.sample2Jam.tanggal || r.tanggal, judul: `Uji pasca penerimaan ${r.produk} tidak sesuai`, detail: `${r.nopol || 'MT'} · selisih D15 ${r.sample2Jam.selisih !== null ? bertanda(r.sample2Jam.selisih, 4) : '-'} terhadap dokumen depot`, tingkat: 'tinggi', ke: `/sample/${encodeURIComponent(r.id)}` })
    if (r.densityAnomaly || r.densityOk === false)
      out.push({ kategori: 'Kualitas', sub: 'Kaleng sample', tanggal: r.tanggal, judul: `Density sample MT ${r.produk} tidak sesuai`, detail: `${r.nopol || 'MT'} · D15 ${r.d15 !== null ? fmtD(r.d15) : '-'} vs depot ${r.d15Depot !== null ? fmtD(r.d15Depot) : '-'}`, tingkat: 'tinggi', ke: '/kaleng' })
  }
  const belumPasca = selesai.filter((r) => r.status === 'selesai' && !r.sample2Jam).length
  if (belumPasca)
    out.push({ kategori: 'Kualitas', sub: 'Pasca penerimaan', tanggal: d.sampai, judul: `${belumPasca} penerimaan belum diuji pasca penerimaan`, detail: `Dari ${selesai.length} bongkaran selesai pada periode`, tingkat: 'sedang', ke: '/sample' })

  // ================= KUANTITAS (uji tera) =================
  const takar = d.daily.filter((x): x is TakarRecord => x.kind === 'takar' && dalam((x as TakarRecord).tanggal))
  for (const r of takar)
    if (takarStatus(r.data.hasilMl) === 'lewat')
      out.push({ kategori: 'Kuantitas', sub: 'Uji tera / takaran', tanggal: r.tanggal, judul: `Uji takaran nozzle ${r.data.nozzle} ${r.data.produk} di luar toleransi`, detail: `Selisih ${r.data.hasilMl} ml per 20 L${r.data.petugas ? ` · ${r.data.petugas}` : ''}`, tingkat: 'tinggi', ke: '/laporan/takaran' })
  for (const r of qq)
    for (const k of r.data.kuantitas)
      if (bejanaStatus(k.selisihMl) === 'lewat')
        out.push({ kategori: 'Kuantitas', sub: 'Uji tera harian', tanggal: r.tanggal, judul: `Bejana ukur nozzle ${k.nozzle} ${k.produk} di luar toleransi`, detail: `Selisih ${k.selisihMl} ml per 20 L`, tingkat: 'tinggi', ke: '/kualitas/density' })

  // ================= HSSE =================
  const insiden = d.daily.filter((x): x is InsidenRecord => x.kind === 'insiden' && dalam((x as InsidenRecord).tanggal) && (x as InsidenRecord).data.jenis !== 'henti')
  for (const r of insiden)
    out.push({
      kategori: 'HSSE',
      sub: 'Laporan kejadian & kerusakan',
      tanggal: r.tanggal,
      judul: `${jenisLabel(r.data.jenis)}: ${r.data.kategori || r.data.aset || r.data.uraian.slice(0, 40) || '-'}`,
      detail: `${r.data.lokasi || '-'} · status ${statusMeta(r.data.status).label.toLowerCase()}${r.data.tingkat ? ` · risiko ${r.data.tingkat}` : ''}`,
      tingkat: r.data.status === 'selesai' ? 'sedang' : 'tinggi',
      ke: '/laporan/insiden',
    })
  const apar: KondisiUnit[] = kondisiSemua(d.settings, d.daily.filter((x): x is AparRecord => x.kind === 'apar'), d.hariIni)
  for (const k of apar) {
    const nama = `${k.tipe === 'apab' ? 'APAB' : 'APAR'} ${k.unit.kode}${k.unit.lokasi ? ` (${k.unit.lokasi})` : ''}`
    if (k.status === 'temuan') out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: k.terakhir?.tanggal ?? d.hariIni, judul: `${nama}: ada temuan`, detail: 'Hasil pemeriksaan terakhir tidak sesuai', tingkat: 'tinggi', ke: `/apar/unit/${encodeURIComponent(k.unit.id)}` })
    else if (!k.bulanIni) out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: d.hariIni, judul: `${nama}: belum diperiksa bulan ini`, detail: k.terakhir ? `Pemeriksaan terakhir ${formatTanggalIso(k.terakhir.tanggal)}` : 'Belum pernah diperiksa', tingkat: 'sedang', ke: '/apar/inspeksi' })
    if (k.isiUlang === 'lewat') out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: d.hariIni, judul: `${nama}: masa isi ulang lewat`, detail: `Kedaluwarsa ${k.unit.kedaluwarsa ? formatTanggalIso(k.unit.kedaluwarsa) : '-'}`, tingkat: 'tinggi', ke: '/apar/data' })
  }

  // ================= FINANCE =================
  for (const r of (d.closing ?? []).filter((x) => dalam(x.tanggal))) {
    const sel = ringkasClosing(r.data).selisih
    if (sel !== null && sel < 0) out.push({ kategori: 'Finance', sub: 'Laporan sales (closing shift)', tanggal: r.tanggal, judul: `Closing shift ${r.shift} kurang ${rupiah(-sel)}`, detail: 'Uang fisik lebih kecil dari setoran seharusnya', tingkat: 'tinggi', ke: '/finance/closing' })
  }
  const tigaHari = 3 * 86400_000
  for (const r of d.petty ?? []) {
    if (!dalam(r.tanggal)) continue
    if (perluSettlement(r) && r.data.keputusan?.at && Date.now() - Date.parse(r.data.keputusan.at) > tigaHari)
      out.push({ kategori: 'Finance', sub: 'Petty cash', tanggal: r.tanggal, judul: `${r.no}: settlement lewat 3 hari`, detail: `${r.data.uraian} · ${rupiah(r.total)}`, tingkat: 'sedang', ke: '/finance/petty' })
    if (r.status === 'Ditolak') out.push({ kategori: 'Finance', sub: 'Petty cash', tanggal: r.tanggal, judul: `${r.no}: pengajuan ditolak`, detail: `${r.data.uraian} · ${rupiah(r.total)}`, tingkat: 'sedang', ke: '/finance/petty' })
  }

  // ================= OPERATION =================
  const { trips: tTrans, tidakWajar } = tripLoss(d.reports, (r) => dalam(r.tanggal), 'transport')
  for (const t of tTrans) {
    const batas = t.r.volumeDO ? -0.0015 * t.r.volumeDO : null
    if (batas !== null && t.nilai < batas)
      out.push({ kategori: 'Operation', sub: 'Losses', tanggal: t.r.tanggal, judul: `Transport loss ${bertanda(t.nilai, 0, ' L')} melewati batas`, detail: `${t.r.namaDriver || '-'} · ${tampilNopol(kunciNopol(t.r.nopol))} · ${t.r.produk} · batas ${bertanda(batas, 0, ' L')}`, tingkat: 'tinggi', ke: '/losses' })
  }
  const { trips: tDis } = tripLoss(d.reports, (r) => dalam(r.tanggal), 'discharge')
  for (const t of tDis) {
    const pct = t.r.volumeDO ? (t.nilai / t.r.volumeDO) * 100 : null
    if (pct !== null && pct < -0.15)
      out.push({ kategori: 'Operation', sub: 'Losses', tanggal: t.r.tanggal, judul: `Discharge loss ${bertanda(t.nilai, 0, ' L')} (${bertanda(pct, 2, '%')} DO)`, detail: `${t.r.nopol || 'MT'} · ${t.r.produk} · batas -0,15% volume DO`, tingkat: pct < -0.3 ? 'tinggi' : 'sedang', ke: '/losses' })
  }
  for (const t of tidakWajar) out.push({ kategori: 'Operation', sub: 'Losses', tanggal: t.r.tanggal, judul: `Transport loss ${bertanda(t.nilai, 0, ' L')} perlu dicek`, detail: `Lebih dari 5% volume DO, kemungkinan salah isi · ${t.r.nopol || 'MT'}`, tingkat: 'sedang', ke: `/input/${encodeURIComponent(t.r.id)}` })

  if (d.ops)
    for (const [forms, sub, ke] of [
      [d.formHk, 'Kepatuhan housekeeping', '/ops/kalender?kategori=hk'],
      [d.formRawat, 'Kepatuhan perawatan', '/ops?grup=operasional&kategori=rawat'],
    ] as const) {
      if (!forms.length) continue
      const bulan: string[] = []
      for (let b = d.dari.slice(0, 7); b <= d.sampai.slice(0, 7); ) {
        bulan.push(b)
        const [y, m] = b.split('-').map(Number)
        b = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
      }
      const hari = bulan.flatMap((b) => kepatuhanBulan(forms as string[], d.ops!, b, d.hariIni).hari).filter((h) => dalam(h.tanggal) && !h.nanti && h.total && h.lengkap < h.total)
      const semua = bulan.flatMap((b) => kepatuhanBulan(forms as string[], d.ops!, b, d.hariIni).hari).filter((h) => dalam(h.tanggal) && !h.nanti && h.total)
      if (!hari.length) continue
      const kosong = hari.filter((h) => h.lengkap === 0).length
      const pct = Math.round((semua.reduce((n, h) => n + h.lengkap, 0) / Math.max(1, semua.reduce((n, h) => n + h.total, 0))) * 100)
      const contoh = hari.slice(-5).map((h) => formatTanggalIso(h.tanggal)).join(', ')
      out.push({ kategori: 'Operation', sub, tanggal: hari[hari.length - 1].tanggal, judul: `${sub} ${pct}%: ${hari.length} dari ${semua.length} hari belum lengkap`, detail: `${kosong ? `${kosong} hari tidak diisi sama sekali · ` : ''}terakhir: ${contoh}`, tingkat: pct < 80 ? 'tinggi' : 'sedang', ke })
    }

  for (const r of selesai.filter((x) => x.status === 'anomali'))
    out.push({ kategori: 'Operation', sub: 'Pembongkaran', tanggal: r.tanggal, judul: `Bongkaran ${r.produk} ditutup sebagai anomali`, detail: `${r.nopol || 'MT'}${r.noLOs.length ? ` · LO ${r.noLOs.join(', ')}` : ''}`, tingkat: 'tinggi', ke: `/input/${encodeURIComponent(r.id)}` })
  const kemarin = d.hariIni
  for (const r of d.reports.filter((x) => x.status === 'draft' && dalam(x.tanggal) && x.tanggal < kemarin))
    out.push({ kategori: 'Operation', sub: 'Pembongkaran', tanggal: r.tanggal, judul: `Bongkaran ${r.produk || ''} belum diselesaikan`, detail: `${r.nopol || 'MT'} · masih draft (langkah ${r.doneCount}/14)`, tingkat: 'sedang', ke: `/input/${encodeURIComponent(r.id)}` })

  return out.sort((a, b) => (a.tingkat === b.tingkat ? b.tanggal.localeCompare(a.tanggal) : a.tingkat === 'tinggi' ? -1 : 1))
}
