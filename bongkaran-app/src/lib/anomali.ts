/**
 * Daftar temuan Executive Summary, dikelompokkan per kategori utama:
 * Kualitas (kualitas harian, pasca penerimaan, kaleng sample), Kuantitas (uji tera / takaran),
 * HSSE (laporan kejadian & kerusakan, pengecekan APAR/APAB), Finance (laporan sales/closing, petty cash),
 * Operation (losses, kepatuhan housekeeping & perawatan, pembongkaran). Hanya fakta dari data aplikasi.
 */
import { kondisiSemua, type KondisiUnit } from '@/lib/apar'
import type { ClosingData } from '@/lib/closing'
import type { Catatan } from '@/lib/catatan'
import { bejanaStatus, qqD15, type AparRecord, type InsidenRecord, type QqRecord, type TakarRecord } from '@/lib/daily'
import { formatTanggalIso } from '@/lib/date'
import { berlakuSertifikat, statusSertifikat } from '@/lib/berlaku'
import { hentiDari, jenisLabel, labelMenit, menitHenti, statusMeta } from '@/lib/insiden'
import type { DailyRecord } from '@/lib/daily'
import { kepatuhanBulan, type OpsRecord } from '@/lib/ops'
import type { PettyRecord } from '@/lib/petty'
import { acuanD15 } from '@/lib/ringkasan'
import type { ReportSummary, Rules, Settings } from '@/lib/sop'
import { takarStatus } from '@/lib/takar'
import { tripLoss, kunciNopol, tampilNopol } from '@/lib/losses'
import { semuaHenti } from '@/lib/bongkar-jendela'

export type KategoriAnomali = 'Kualitas' | 'Kuantitas' | 'HSSE' | 'Losses' | 'Operation'
export const KATEGORI_ANOMALI: { key: KategoriAnomali; label: string; desc: string }[] = [
  { key: 'Kualitas', label: 'Kualitas', desc: 'Kualitas harian, pasca penerimaan, kaleng sample' },
  { key: 'Kuantitas', label: 'Kuantitas', desc: 'Uji tera / takaran per nozzle' },
  { key: 'HSSE', label: 'HSSE', desc: 'Laporan kejadian & kerusakan, pengecekan APAR/APAB' },
  { key: 'Losses', label: 'Bongkaran & Losses', desc: 'Transport & discharge loss, pembongkaran' },
  { key: 'Operation', label: 'Operation', desc: 'Kepatuhan housekeeping & perawatan' },
]

/** Batas discharge loss (persen volume DO) yang dianggap anomali; di bawah 2× batas = tingkat tinggi. */
export const BATAS_DISCHARGE_PCT = -0.5

export interface Anomali {
  kategori: KategoriAnomali
  /** Sub kategori, mis. "Kualitas harian". */
  sub: string
  /** Produk terkait (temuan Kualitas). */
  produk?: string
  tanggal: string
  judul: string
  detail: string
  /** Tingkat: tinggi (merah) atau sedang (kuning). */
  tingkat: 'tinggi' | 'sedang'
  ke: string
  /** Personil yang mengisi data ini (akun, atau nama petugas pada catatan lama). */
  pic?: { id: string | null; nama: string }
}

/** Kunci tetap satu temuan otomatis, untuk mengaitkan dengan temuan yang sudah dikirim ke PIC. */
export const kunciAnomali = (a: Pick<Anomali, 'sub' | 'tanggal' | 'judul' | 'detail'>) => `${a.sub}|${a.tanggal}|${a.judul}|${a.detail}`.slice(0, 300)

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
  closing?: Catatan<ClosingData>[] | null
  petty?: PettyRecord[] | null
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
    if (r.data.terlambat) out.push({ kategori: 'Kualitas', sub: 'Kualitas harian', tanggal: r.tanggal, judul: 'Uji density harian terlambat', detail: `Selesai setelah batas 10.00${r.data.petugas ? ` · ${r.data.petugas}` : ''}`, tingkat: 'sedang', ke: '/kualitas/density', pic: { id: r.createdBy, nama: r.data.petugas } })
    for (const k of r.data.kualitas) {
      const d15 = qqD15(k).d15
      const ref = acuanD15(d.reports, k.produk, r.tanggal)
      if (!d15 || !ref) continue
      const sel = d15.value - ref.d15
      if (Math.abs(sel) > tol + 1e-9)
        out.push({ kategori: 'Kualitas', sub: 'Kualitas harian', produk: k.produk, tanggal: r.tanggal, judul: `Density ${k.produk} di luar toleransi`, detail: `D15 ${fmtD(d15.value)} vs acuan ${fmtD(ref.d15)} (selisih ${bertanda(sel, 4)}; toleransi ±${fmtD(tol)})`, tingkat: 'tinggi', ke: '/laporan/kualitas', pic: k.pic ?? { id: r.createdBy, nama: r.data.petugas } })
    }
  }
  const selesai = d.reports.filter((r) => r.status !== 'draft' && dalam(r.tanggal))
  for (const r of selesai) {
    if (r.sample2Jam && r.sample2Jam.ok === false)
      out.push({ kategori: 'Kualitas', sub: 'Pasca penerimaan', produk: r.produk, tanggal: r.sample2Jam.tanggal || r.tanggal, judul: `Uji pasca penerimaan ${r.produk} tidak sesuai`, detail: `${r.nopol || 'MT'} · selisih D15 ${r.sample2Jam.selisih !== null ? bertanda(r.sample2Jam.selisih, 4) : '-'} terhadap dokumen depot`, tingkat: 'tinggi', ke: `/sample/${encodeURIComponent(r.id)}`, pic: r.sample2Jam.pic })
    if (r.densityAnomaly || r.densityOk === false)
      out.push({ kategori: 'Kualitas', sub: 'Kaleng sample', produk: r.produk, tanggal: r.tanggal, judul: `Density sample MT ${r.produk} tidak sesuai`, detail: `${r.nopol || 'MT'} · D15 ${r.d15 !== null ? fmtD(r.d15) : '-'} vs depot ${r.d15Depot !== null ? fmtD(r.d15Depot) : '-'}`, tingkat: 'tinggi', ke: '/kaleng', pic: { id: r.createdBy, nama: r.petugas ?? '' } })
  }
  for (const produk of [...new Set(selesai.map((r) => r.produk).filter(Boolean))]) {
    const xs = selesai.filter((r) => r.produk === produk)
    const belum = xs.filter((r) => r.status === 'selesai' && !r.sample2Jam).length
    if (belum) out.push({ kategori: 'Kualitas', sub: 'Pasca penerimaan', produk, tanggal: d.sampai, judul: `${belum} penerimaan ${produk} belum diuji pasca penerimaan`, detail: `Dari ${xs.length} bongkaran ${produk} selesai pada periode`, tingkat: 'sedang', ke: '/sample' })
  }

  // ================= KUANTITAS (uji tera) =================
  const takar = d.daily.filter((x): x is TakarRecord => x.kind === 'takar' && dalam((x as TakarRecord).tanggal))
  for (const r of takar)
    if (takarStatus(r.data.hasilMl) === 'lewat')
      out.push({ kategori: 'Kuantitas', sub: 'Uji tera / takaran', tanggal: r.tanggal, judul: `Uji takaran nozzle ${r.data.nozzle} ${r.data.produk} di luar toleransi`, detail: `Selisih ${r.data.hasilMl} ml per 20 L${r.data.petugas ? ` · ${r.data.petugas}` : ''}`, tingkat: 'tinggi', ke: '/laporan/takaran', pic: r.data.pic ?? { id: r.createdBy, nama: r.data.petugas } })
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
  for (const x of hentiDari(d.daily as DailyRecord[]).filter((x) => dalam(x.h.mulai.slice(0, 10))))
    out.push({
      kategori: 'HSSE',
      sub: 'Stop penyaluran',
      tanggal: x.h.mulai.slice(0, 10),
      judul: `Stop penyaluran ${x.h.produk.join(', ') || '-'}${x.h.selesai ? '' : ' (masih berhenti)'}`,
      detail: `${x.h.nozzle?.length ? `Nozzle ${x.h.nozzle.join(', ')} · ` : ''}${x.alasan || '-'} · ${labelMenit(menitHenti(x.h))}`,
      tingkat: x.h.selesai ? 'sedang' : 'tinggi',
      ke: '/stop-penyaluran',
    })
  const apar: KondisiUnit[] = kondisiSemua(d.settings, d.daily.filter((x): x is AparRecord => x.kind === 'apar'), d.hariIni)
  for (const k of apar) {
    const nama = `${k.tipe === 'apab' ? 'APAB' : 'APAR'} ${k.unit.kode}${k.unit.lokasi ? ` (${k.unit.lokasi})` : ''}`
    if (k.status === 'temuan') out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: k.terakhir?.tanggal ?? d.hariIni, judul: `${nama}: ada temuan`, detail: 'Hasil pemeriksaan terakhir tidak sesuai', tingkat: 'tinggi', ke: `/apar/unit/${encodeURIComponent(k.unit.id)}` })
    else if (!k.bulanIni) out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: d.hariIni, judul: `${nama}: belum diperiksa bulan ini`, detail: k.terakhir ? `Pemeriksaan terakhir ${formatTanggalIso(k.terakhir.tanggal)}` : 'Belum pernah diperiksa', tingkat: 'sedang', ke: '/apar/inspeksi' })
    if (k.isiUlang === 'lewat') out.push({ kategori: 'HSSE', sub: 'Pengecekan APAR/APAB', tanggal: d.hariIni, judul: `${nama}: masa isi ulang lewat`, detail: `Kedaluwarsa ${k.unit.kedaluwarsa ? formatTanggalIso(k.unit.kedaluwarsa) : '-'}`, tingkat: 'tinggi', ke: '/apar/data' })
  }

  // ================= BONGKARAN & LOSSES / OPERATION =================
  const { trips: tTrans, tidakWajar } = tripLoss(d.reports, (r) => dalam(r.tanggal), 'transport')
  // Hanya 10 transport loss & 10 discharge loss terbesar yang melewati batas.
  const transLewat = tTrans.filter((t) => t.r.volumeDO && t.nilai < -0.0015 * t.r.volumeDO).sort((a, b) => a.nilai - b.nilai).slice(0, 10)
  for (const t of transLewat) {
    const batas = t.r.volumeDO ? -0.0015 * t.r.volumeDO : null
    if (batas !== null && t.nilai < batas)
      out.push({ kategori: 'Losses', sub: 'Losses', tanggal: t.r.tanggal, judul: `Transport loss ${bertanda(t.nilai, 0, ' L')} melewati batas`, detail: `${t.r.namaDriver || '-'} · ${tampilNopol(kunciNopol(t.r.nopol))} · ${t.r.produk} · batas ${bertanda(batas, 0, ' L')}`, tingkat: 'tinggi', ke: '/losses' })
  }
  const { trips: tDis } = tripLoss(d.reports, (r) => dalam(r.tanggal), 'discharge')
  const pctDis = (t: (typeof tDis)[number]) => (t.r.volumeDO ? (t.nilai / t.r.volumeDO) * 100 : 0)
  const disLewat = tDis.filter((t) => t.r.volumeDO && pctDis(t) < BATAS_DISCHARGE_PCT).sort((a, b) => pctDis(a) - pctDis(b)).slice(0, 10)
  for (const t of disLewat) {
    const pct = t.r.volumeDO ? (t.nilai / t.r.volumeDO) * 100 : null
    if (pct !== null && pct < BATAS_DISCHARGE_PCT)
      out.push({ kategori: 'Losses', sub: 'Losses', tanggal: t.r.tanggal, judul: `Discharge loss ${bertanda(t.nilai, 0, ' L')} (${bertanda(pct, 2, '%')} DO)`, detail: `${t.r.nopol || 'MT'} · ${t.r.produk} · batas ${String(BATAS_DISCHARGE_PCT).replace('.', ',')}% volume DO`, tingkat: pct < BATAS_DISCHARGE_PCT * 2 ? 'tinggi' : 'sedang', ke: '/losses' })
  }
  for (const t of tidakWajar) out.push({ kategori: 'Losses', sub: 'Losses', tanggal: t.r.tanggal, judul: `Transport loss ${bertanda(t.nilai, 0, ' L')} perlu dicek`, detail: `Lebih dari 5% volume DO, kemungkinan salah isi · ${t.r.nopol || 'MT'}`, tingkat: 'sedang', ke: `/input/${encodeURIComponent(t.r.id)}` })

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
    out.push({ kategori: 'Losses', sub: 'Pembongkaran', tanggal: r.tanggal, judul: `Bongkaran ${r.produk} ditutup dengan temuan`, detail: `${r.nopol || 'MT'}${r.noLOs.length ? ` · LO ${r.noLOs.join(', ')}` : ''}`, tingkat: 'tinggi', ke: `/input/${encodeURIComponent(r.id)}` })
  const kemarin = d.hariIni
  for (const r of d.reports.filter((x) => x.status === 'draft' && dalam(x.tanggal) && x.tanggal < kemarin))
    out.push({ kategori: 'Losses', sub: 'Pembongkaran', tanggal: r.tanggal, judul: `Bongkaran ${r.produk || ''} belum diselesaikan`, detail: `${r.nopol || 'MT'} · masih draft (langkah ${r.doneCount}/14)`, tingkat: 'sedang', ke: `/input/${encodeURIComponent(r.id)}` })

  return out.sort((a, b) => (a.tingkat === b.tingkat ? b.tanggal.localeCompare(a.tanggal) : a.tingkat === 'tinggi' ? -1 : 1))
}

// ================= Ringkasan per produk (Kualitas) & per nozzle (uji tera) =================

export interface NozzleTera {
  id: string
  nama: string
  /** Uji takaran / bejana terakhir: selisih ml per 20 L. */
  ml: string | null
  tanggal: string | null
  status: 'ok' | 'lewat' | 'kosong'
  /** Sertifikat tera metrologi: tanggal berlaku sampai. */
  sertifikatSampai: string | null
  sertifikat: 'lewat' | 'segera' | 'ok' | 'belum' | null
}

export interface KualitasProduk {
  produk: string
  harian: { tanggal: string; d15: number; acuan: number | null; selisih: number | null; ok: boolean | null } | null
  pasca: { tanggal: string; d15: number | null; selisih: number | null; ok: boolean | null; nopol: string } | null
  kaleng: { tanggal: string; d15: number | null; depot: number | null; ok: boolean | null; nopol: string } | null
  nozzle: NozzleTera[]
}

/** Kondisi terbaru tiap produk: density harian, pasca penerimaan, kaleng sample, dan uji tera tiap nozzle. */
export function kualitasPerProduk(d: Pick<DataAnomali, 'daily' | 'reports' | 'rules' | 'settings' | 'sampai' | 'hariIni'>): KualitasProduk[] {
  const nozzles = d.settings.nozzles ?? []
  const produkList = [...new Set([...nozzles.map((n) => n.produk), ...d.reports.map((r) => r.produk)].filter(Boolean))]
  const qq = d.daily.filter((x): x is QqRecord => x.kind === 'qq' && (x as QqRecord).tanggal <= d.sampai).sort((a, b) => (b.tanggal + b.shift).localeCompare(a.tanggal + a.shift))
  const takar = d.daily.filter((x): x is TakarRecord => x.kind === 'takar' && (x as TakarRecord).tanggal <= d.sampai).sort((a, b) => (b.tanggal + b.data.jam).localeCompare(a.tanggal + a.data.jam))
  const selesai = d.reports.filter((r) => r.status !== 'draft' && r.tanggal <= d.sampai).sort((a, b) => (b.tanggal + b.jam).localeCompare(a.tanggal + a.jam))
  const tol = d.rules.densityTolerance
  return produkList.map((produk) => {
    let harian: KualitasProduk['harian'] = null
    for (const r of qq) {
      const k = r.data.kualitas.find((x) => x.produk === produk && qqD15(x).d15)
      if (!k) continue
      const d15 = qqD15(k).d15!.value
      const ref = acuanD15(d.reports, produk, r.tanggal)
      const sel = ref ? d15 - ref.d15 : null
      harian = { tanggal: r.tanggal, d15, acuan: ref?.d15 ?? null, selisih: sel, ok: sel === null ? null : Math.abs(sel) <= tol + 1e-9 }
      break
    }
    const rp = selesai.find((r) => r.produk === produk && r.sample2Jam)
    const pasca = rp?.sample2Jam ? { tanggal: rp.sample2Jam.tanggal || rp.tanggal, d15: rp.sample2Jam.d15, selisih: rp.sample2Jam.selisih, ok: rp.sample2Jam.ok, nopol: rp.nopol } : null
    const rk = selesai.find((r) => r.produk === produk && r.d15 !== null)
    const kaleng = rk ? { tanggal: rk.tanggal, d15: rk.d15, depot: rk.d15Depot, ok: rk.densityOk, nopol: rk.nopol } : null
    const nozzle = nozzles
      .filter((n) => n.produk === produk)
      .map((n): NozzleTera => {
        const t = takar.find((x) => x.data.nozzle.trim() === n.nama.trim())
        const q = qq.find((x) => x.data.kuantitas.some((k) => k.nozzleId === n.id && k.selisihMl.trim() !== ''))
        const qk = q?.data.kuantitas.find((k) => k.nozzleId === n.id)
        const pakaiTakar = t && (!q || t.tanggal >= q.tanggal)
        const ml = pakaiTakar ? t!.data.hasilMl : (qk?.selisihMl ?? null)
        const tanggal = pakaiTakar ? t!.tanggal : (q?.tanggal ?? null)
        const st = ml ? bejanaStatus(ml) : 'kosong'
        const sampai = n.teraTanggal ? berlakuSertifikat(n.teraTanggal) : null
        return { id: n.id, nama: n.nama, ml, tanggal, status: st === 'lewat' ? 'lewat' : st === 'ok' ? 'ok' : 'kosong', sertifikatSampai: sampai, sertifikat: sampai ? statusSertifikat(n.teraTanggal, d.hariIni) : null }
      })
    return { produk, harian, pasca, kaleng, nozzle }
  })
}

export interface StatusAparUnit {
  id: string
  kode: string
  lokasi: string
  tipe: 'APAR' | 'APAB'
  /** Unit cadangan (disimpan, belum dipasang). */
  cadangan: boolean
  status: 'sesuai' | 'bermasalah' | 'belum'
  alasan: string
  /** Sertifikat pemeriksaan instansi (berlaku 12 bulan dari tanggal periksa). */
  sertifikat: { status: 'belum' | 'lewat' | 'segera' | 'ok'; sampai?: string; instansi?: string }
}

/** Status tiap unit APAR/APAB: sesuai, bermasalah (temuan / isi ulang lewat), atau belum diperiksa bulan ini. */
export function statusApar(d: Pick<DataAnomali, 'daily' | 'settings' | 'hariIni'>): StatusAparUnit[] {
  return kondisiSemua(d.settings, d.daily.filter((x): x is AparRecord => x.kind === 'apar'), d.hariIni).map((k) => {
    const masalah = k.status === 'temuan' ? 'Ada temuan pemeriksaan' : k.isiUlang === 'lewat' ? 'Masa isi ulang lewat' : k.instansi === 'lewat' ? 'Pemeriksaan instansi lewat' : ''
    return {
      id: k.unit.id,
      kode: k.unit.kode,
      lokasi: k.unit.lokasi,
      tipe: k.tipe === 'apab' ? 'APAB' : 'APAR',
      cadangan: !!k.unit.cadangan,
      status: masalah ? 'bermasalah' : k.bulanIni ? 'sesuai' : 'belum',
      alasan: masalah || (k.bulanIni ? `Diperiksa ${k.terakhir ? formatTanggalIso(k.terakhir.tanggal) : 'bulan ini'}` : 'Belum diperiksa bulan ini'),
      sertifikat: { status: k.instansi, sampai: berlakuSertifikat(k.unit.periksaInstansi) ?? undefined, instansi: k.unit.instansi?.trim() || undefined },
    }
  })
}

/** Tren discharge loss (% volume DO) per titik waktu: rata-rata bongkaran pada titik itu. */
export function trenDischarge(reports: ReportSummary[], titik: { dari: string; sampai: string; label: string; judul: string }[]) {
  const { trips } = tripLoss(reports, () => true, 'discharge')
  return titik.map((p) => {
    const isi = trips.filter((t) => t.r.tanggal >= p.dari && t.r.tanggal <= p.sampai && t.r.volumeDO)
    const vol = isi.reduce((n, t) => n + (t.r.volumeDO ?? 0), 0)
    return { label: p.label, judul: p.judul, value: isi.length && vol ? Math.round((isi.reduce((n, t) => n + t.nilai, 0) / vol) * 10000) / 100 : null, n: isi.length }
  })
}

export interface StopProduk {
  produk: string
  kejadian: number
  menit: number
  berhenti: boolean
  nozzle: string[]
  alasan: string[]
  /** Rincian tiap kejadian: mulai/selesai "YYYY-MM-DDTHH:MM" (selesai kosong = masih berhenti). */
  detail: { mulai: string; selesai?: string; menit: number; nozzle: string[]; alasan: string }[]
}

/** Stop penyaluran pada periode, dirinci per produk (jumlah kejadian, lama, nozzle, alasan, masih berhenti). */
export function stopPerProduk(d: Pick<DataAnomali, 'daily' | 'dari' | 'sampai' | 'reports' | 'settings'>): StopProduk[] {
  const items = semuaHenti(d.daily as DailyRecord[], d.reports, d.settings).filter((x) => x.h.mulai.slice(0, 10) >= d.dari && x.h.mulai.slice(0, 10) <= d.sampai)
  return [...new Set(items.flatMap((x) => x.h.produk))]
    .map((produk) => {
      const xs = items.filter((x) => x.h.produk.includes(produk))
      return {
        produk,
        kejadian: xs.length,
        menit: xs.reduce((n, x) => n + menitHenti(x.h), 0),
        berhenti: xs.some((x) => !x.h.selesai),
        nozzle: [...new Set(xs.flatMap((x) => x.h.nozzle ?? []))],
        alasan: [...new Set(xs.map((x) => x.alasan).filter(Boolean))],
        detail: xs
          .map((x) => ({ mulai: x.h.mulai, selesai: x.h.selesai || undefined, menit: menitHenti(x.h), nozzle: x.h.nozzle ?? [], alasan: x.alasan }))
          .sort((a, b) => a.mulai.localeCompare(b.mulai)),
      }
    })
    .sort((a, b) => b.menit - a.menit)
}
