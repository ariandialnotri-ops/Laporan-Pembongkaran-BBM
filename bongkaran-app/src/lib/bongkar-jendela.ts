/**
 * Jendela waktu pembongkaran BBM: dari jam mulai penginputan form bongkaran (laporan dibuat) sampai bongkar
 * selesai (jam selesai bongkar di form; bila kosong, saat laporan ditutup). Dipakai untuk:
 * - menjeda guard tour / sampling subsidi, karena security mengawasi pembongkaran;
 * - mencatat stop penyaluran otomatis untuk nozzle produk yang dibongkar.
 * Berlaku untuk pembongkaran yang mulai diinput sejak BERLAKU_SEJAK (data lama tidak diubah).
 */
import { hentiDari, type HentiItem } from '@/lib/insiden'
import type { DailyRecord } from '@/lib/daily'
import type { ReportSummary, Settings } from '@/lib/sop'
import { selesaiBongkar } from '@/lib/sla'

/** Awal berlaku aturan (waktu lokal). */
export const BERLAKU_SEJAK = '2026-12-03T00:00'
/** Form yang masih draf lebih lama dari ini dianggap terbengkalai (tidak menjeda / tidak dihitung berhenti). */
export const MAKS_DRAF_MENIT = 8 * 60
export const ALASAN_BONGKAR = 'Pembongkaran BBM'

export interface JendelaBongkar {
  id: string
  produk: string
  nopol: string
  mulai: number
  /** null = pembongkaran masih berjalan. */
  selesai: number | null
}

const p2 = (n: number) => String(n).padStart(2, '0')
const lokal = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`
}

export function jendelaBongkar(reports: ReportSummary[], now = Date.now()): JendelaBongkar[] {
  const sejak = new Date(BERLAKU_SEJAK).getTime()
  const out: JendelaBongkar[] = []
  for (const r of reports) {
    const mulai = r.createdAt
    if (!mulai || mulai < sejak) continue
    let selesai: number | null
    if (r.status === 'draft') {
      const jamSelesai = selesaiBongkar(r)
      if (jamSelesai && jamSelesai > mulai) selesai = jamSelesai
      else if (now - mulai > MAKS_DRAF_MENIT * 60000) continue
      else selesai = null
    } else {
      selesai = selesaiBongkar(r) ?? r.finishedAt ?? r.updatedAt
      if (!selesai || selesai <= mulai) continue
    }
    out.push({ id: r.id, produk: r.produk, nopol: r.nopol, mulai, selesai })
  }
  return out.sort((a, b) => a.mulai - b.mulai)
}

/** Pembongkaran yang sedang berjalan pada `now`. */
export const bongkarAktif = (j: JendelaBongkar[], now = Date.now()) => j.filter((x) => x.mulai <= now && (x.selesai === null || x.selesai > now))

/** Ada pembongkaran yang beririsan dengan rentang [a, b). */
export const adaBongkar = (j: JendelaBongkar[], a: number, b: number, now = Date.now()) => j.some((x) => x.mulai < b && (x.selesai ?? now) > a)

/** Stop penyaluran otomatis: produk yang dibongkar, semua nozzle produk itu, mulai input sampai bongkar selesai. */
export function hentiBongkar(reports: ReportSummary[], settings: Pick<Settings, 'nozzles'>, now = Date.now()): HentiItem[] {
  return jendelaBongkar(reports, now).map((j) => ({
    id: `bongkar_${j.id}`,
    tanggal: lokal(j.mulai).slice(0, 10),
    alasan: ALASAN_BONGKAR,
    ke: `/input/${encodeURIComponent(j.id)}`,
    otomatis: true,
    h: {
      produk: [j.produk],
      nozzle: (settings.nozzles ?? []).filter((n) => n.produk === j.produk).map((n) => n.nama),
      mulai: lokal(j.mulai),
      selesai: j.selesai ? lokal(j.selesai) : undefined,
    },
  }))
}

/** Semua stop penyaluran: laporan manual + otomatis dari pembongkaran. */
export const semuaHenti = (daily: DailyRecord[], reports: ReportSummary[], settings: Pick<Settings, 'nozzles'>, now = Date.now()) => [
  ...hentiDari(daily),
  ...hentiBongkar(reports, settings, now),
]
