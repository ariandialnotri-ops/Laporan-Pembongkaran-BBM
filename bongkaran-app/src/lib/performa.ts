/**
 * Performance personil per bulan: kehadiran (absensi QR + GPS dibanding jadwal shift) dan aktivitas input
 * di HERMES (data yang dibuat dari akun personil). Hanya data tercatat; tanpa skor perkiraan.
 */
import { ketepatanMasuk, menitKerja, type AbsenData, type KategoriMasuk } from '@/lib/absen'
import type { Catatan } from '@/lib/catatan'
import type { DailyRecord } from '@/lib/daily'
import type { GtsRecord } from '@/lib/gts'
import type { AirRecord } from '@/lib/air'
import type { OpsRecord } from '@/lib/ops'
import type { PettyRecord } from '@/lib/petty'
import { kodeInfo, type JadwalData } from '@/lib/personil'
import type { Personil, ReportSummary } from '@/lib/sop'

export interface SumberPerforma {
  bulan: string
  /** Hari terakhir yang dihitung (hari ini untuk bulan berjalan). */
  sampai: string
  jadwal: JadwalData | null | undefined
  absen: Catatan<AbsenData>[]
  reports: ReportSummary[]
  daily: DailyRecord[]
  gts: GtsRecord[]
  air: AirRecord[]
  ops: OpsRecord[]
  petty: PettyRecord[]
  totalizer: Catatan<unknown>[]
  closing: Catatan<unknown>[]
  grounding: Catatan<unknown>[]
}

export interface Aktivitas {
  key: string
  label: string
  n: number
}

export interface Performa {
  p: Personil
  /** Hari kerja terjadwal s.d. `sampai`. */
  terjadwal: number
  /** Hari terjadwal yang ada absen masuk. */
  hadirTerjadwal: number
  /** Semua hari dengan absen masuk (termasuk di luar jadwal). */
  hadir: number
  terlambat: number
  menitTelat: number
  /** Jumlah absen masuk per kategori ketepatan (Excellent/Good/Cukup/Late). */
  kategori: Record<KategoriMasuk, number>
  tanpaKeluar: number
  /** Rata-rata jam kerja bersih per hari (menit), dari absen yang lengkap. */
  rataKerja: number | null
  /** null = akun belum ditautkan, aktivitas input tidak bisa dihitung. */
  aktivitas: Aktivitas[] | null
  totalInput: number
  /** Uji Q&Q yang diselesaikan lewat batas 10:00. */
  qqTerlambat: number
  /** Persen; null bila tidak ada pembagi. */
  kehadiran: number | null
  tepatWaktu: number | null
}

const persen = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null)

export function hitungPerforma(p: Personil, s: SumberPerforma): Performa {
  const dalam = (t: string) => t.slice(0, 7) === s.bulan && t <= s.sampai
  const roster = s.jadwal?.roster?.[p.id] ?? {}
  const defs = s.jadwal?.kode
  const hariKerja = new Set(
    Object.entries(roster)
      .filter(([, k]) => kodeInfo(k, defs)?.kerja)
      .map(([h]) => `${s.bulan}-${h.padStart(2, '0')}`)
      .filter(dalam),
  )
  const absen = s.absen.filter((r) => r.data.personilId === p.id && dalam(r.tanggal))
  let terlambat = 0
  let menitTelat = 0
  const kategori: Record<KategoriMasuk, number> = { excellent: 0, good: 0, cukup: 0, late: 0 }
  let kerja = 0
  let lengkap = 0
  for (const r of absen) {
    const k = ketepatanMasuk(r.data, roster[String(Number(r.tanggal.slice(8)))], r.tanggal, defs)
    if (k) kategori[k.kategori]++
    if (k?.kategori === 'late') {
      terlambat++
      menitTelat += k.selisih
    }
    if (r.data.keluar) {
      kerja += menitKerja(r.data)
      lengkap++
    }
  }
  const hadirTerjadwal = absen.filter((r) => hariKerja.has(r.tanggal)).length

  let aktivitas: Aktivitas[] | null = null
  let qqTerlambat = 0
  const uid = p.akunId
  if (uid) {
    const daily = s.daily.filter((r) => r.createdBy === uid && dalam(r.tanggal))
    const jenis = (k: DailyRecord['kind']) => daily.filter((r) => r.kind === k).length
    qqTerlambat = daily.filter((r) => r.kind === 'qq' && r.data.terlambat).length
    const milik = <T extends { tanggal: string; createdBy: string | null }>(xs: T[]) => xs.filter((r) => r.createdBy === uid && dalam(r.tanggal)).length
    aktivitas = [
      { key: 'bongkar', label: 'Pembongkaran BBM', n: s.reports.filter((r) => r.createdBy === uid && r.status !== 'draft' && dalam(r.tanggal)).length },
      { key: 'stok', label: 'Stok awal shift', n: jenis('stok') },
      { key: 'qq', label: 'Uji Q&Q harian', n: jenis('qq') },
      { key: 'air', label: 'Water content', n: milik(s.air) },
      { key: 'takar', label: 'Uji takaran', n: jenis('takar') },
      { key: 'totalizer', label: 'Totalizer', n: milik(s.totalizer) },
      { key: 'closing', label: 'Closing shift', n: milik(s.closing) },
      { key: 'gts', label: 'Sampling subsidi', n: milik(s.gts) },
      { key: 'apar', label: 'Inspeksi APAR/APAB', n: jenis('apar') },
      { key: 'grounding', label: 'Pengukuran grounding', n: milik(s.grounding) },
      { key: 'ops', label: 'Operasional & housekeeping', n: s.ops.filter((r) => r.updatedBy === uid && dalam(r.tanggal)).length },
      { key: 'insiden', label: 'Lapor kejadian & stop', n: jenis('insiden') },
      { key: 'petty', label: 'Pengajuan petty cash', n: milik(s.petty) },
    ]
  }
  return {
    p,
    terjadwal: hariKerja.size,
    hadirTerjadwal,
    hadir: absen.length,
    terlambat,
    menitTelat,
    kategori,
    tanpaKeluar: absen.length - lengkap,
    rataKerja: lengkap ? Math.round(kerja / lengkap) : null,
    aktivitas,
    totalInput: aktivitas?.reduce((n, a) => n + a.n, 0) ?? 0,
    qqTerlambat,
    kehadiran: persen(hadirTerjadwal, hariKerja.size),
    tepatWaktu: persen(absen.length - terlambat, absen.length),
  }
}
