import type { AppState } from '@/lib/app-state'
import type { ClosingData } from '@/lib/closing'
import { addDays, todayIso } from '@/lib/date'
import { eksporStore } from '@/lib/ekspor'
import { statusBa } from '@/lib/persetujuan'

/**
 * Arsip laporan ke Google Drive ABH: BA pembongkaran (setelah disetujui ABH), closing shift, dan stock opname.
 * File dibuat di HP pengirim, dikirim lewat fungsi server bbm-drive, lalu disimpan skrip Google di Drive ABH.
 * Yang gagal atau tertinggal dikirim lagi saat aplikasi dibuka oleh peran yang berhak.
 */
export type JenisDrive = 'ba' | 'closing' | 'so'

export interface StatusDrive {
  aktif: boolean
  /** Laporan yang selesai sejak tanggal ini ikut dikirim. */
  sejak: string
  /** PDF BA memuat lampiran foto bukti. */
  foto: boolean
  folderUrl: string
  terhubungAt: string | null
}
export interface FileDrive {
  id: string
  nama: string
  url: string
}
export interface ArsipDrive {
  /** `ba:<id laporan>`, `closing:<tanggal_shift>`, `so:<YYYY-MM>`. */
  kunci: string
  jenis: JenisDrive
  tanggal: string | null
  versi: number
  status: 'proses' | 'terkirim' | 'gagal'
  file: Partial<Record<'pdf' | 'xlsx', FileDrive>>
  galat: string
  percobaan: number
  updatedAt: number
}
export interface TugasDrive {
  kunci: string
  versi: number
}

export const NAMA_JENIS: Record<JenisDrive, string> = { ba: 'BA pembongkaran', closing: 'Closing shift', so: 'Stock opname' }
const PERAN: Record<JenisDrive, string[]> = { ba: ['abh', 'pengawas'], closing: ['abh', 'pengawas', 'kashift'], so: ['abh', 'pengawas', 'admin'] }
export const bolehDrive = (role: string | null, j: JenisDrive) => !!role && PERAN[j].includes(role)
const jenisDari = (kunci: string) => kunci.split(':')[0] as JenisDrive
const idDari = (kunci: string) => kunci.slice(kunci.indexOf(':') + 1)
/** Setelah sekian kali gagal, laporan hanya dikirim lagi lewat tombol "Kirim sekarang". */
const MAKS_OTOMATIS = 6

export interface KeadaanDrive {
  spbuId: string | null
  status: StatusDrive | null
  arsip: ArsipDrive[] | null
  /** Laporan yang sedang dikirim dari HP ini. */
  sedang: string | null
  sisa: number
}
const KOSONG: KeadaanDrive = { spbuId: null, status: null, arsip: null, sedang: null, sisa: 0 }
let keadaan = KOSONG
const pendengar = new Set<() => void>()
const ubah = (p: Partial<KeadaanDrive>) => {
  keadaan = { ...keadaan, ...p }
  pendengar.forEach((f) => f())
}
/** Dipanggil halaman setelah laporan final disimpan; SinkronDrive yang mengirimnya. */
const pemicu = new Set<() => void>()

export const driveStore = {
  subscribe(f: () => void) {
    pendengar.add(f)
    return () => void pendengar.delete(f)
  },
  get: () => keadaan,
  saatDiminta(f: () => void) {
    pemicu.add(f)
    return () => void pemicu.delete(f)
  },
}

// ---------------------------------------------------------------- antrean di HP ini (stock opname & yang baru dikirim)
const namaAntre = (spbuId: string) => `hermes:drive:${spbuId}`
const bacaAntre = (spbuId: string): TugasDrive[] => {
  try {
    const x = JSON.parse(localStorage.getItem(namaAntre(spbuId)) ?? '[]')
    return Array.isArray(x) ? x.filter((t) => typeof t?.kunci === 'string' && typeof t?.versi === 'number') : []
  } catch {
    return []
  }
}
const tulisAntre = (spbuId: string, t: TugasDrive[]) => {
  try {
    if (t.length) localStorage.setItem(namaAntre(spbuId), JSON.stringify(t.slice(-50)))
    else localStorage.removeItem(namaAntre(spbuId))
  } catch {
    // Penyimpanan penuh: BA & closing tetap ditemukan lagi dari server.
  }
}

/** Minta laporan final dikirim ke Drive (di latar belakang). Aman dipanggil walau Drive belum tersambung. */
export function kirimKeDrive(app: Pick<AppState, 'spbuId' | 'backend'>, kunci: string, versi = Date.now()) {
  if (!app.spbuId || app.backend.mode !== 'supabase') return
  tulisAntre(app.spbuId, [...bacaAntre(app.spbuId).filter((t) => t.kunci !== kunci), { kunci, versi }])
  pemicu.forEach((f) => f())
}

/** Muat status & daftar arsip dari server. */
export async function muatDrive(app: Pick<AppState, 'spbuId' | 'backend'>) {
  const spbuId = app.spbuId
  const status = await app.backend.driveStatus()
  const arsip = status?.aktif ? await app.backend.driveArsip() : []
  if (spbuId !== app.spbuId) return keadaan
  ubah({ spbuId, status, arsip })
  return keadaan
}

/** Laporan final yang belum ada di Drive: antrean HP ini + BA closed & closing sejak tanggal mulai. */
export async function tugasDrive(app: AppState, k: KeadaanDrive, paksa = false): Promise<TugasDrive[]> {
  if (!k.status?.aktif || !app.spbuId) return []
  const sejak = Date.parse(`${k.status.sejak}T00:00:00+07:00`)
  const arsip = new Map((k.arsip ?? []).map((a) => [a.kunci, a]))
  const semua = new Map<string, TugasDrive>()
  if (bolehDrive(app.role, 'ba')) for (const r of app.reports) if (r.updatedAt >= sejak && statusBa(r) === 'closed') semua.set(`ba:${r.id}`, { kunci: `ba:${r.id}`, versi: r.updatedAt })
  if (bolehDrive(app.role, 'closing'))
    for (const c of await app.backend.listCatatan<ClosingData>('closing', [k.status.sejak, todayIso(addDays(new Date(), -45))].sort()[1], todayIso())) semua.set(`closing:${c.id}`, { kunci: `closing:${c.id}`, versi: c.updatedAt })
  for (const t of bacaAntre(app.spbuId)) if (!semua.has(t.kunci) && bolehDrive(app.role, jenisDari(t.kunci))) semua.set(t.kunci, t)
  return [...semua.values()].filter((t) => {
    const a = arsip.get(t.kunci)
    if (!a || a.versi < t.versi) return true
    if (a.status === 'terkirim') return false
    return a.status === 'gagal' ? paksa || a.percobaan < MAKS_OTOMATIS : Date.now() - a.updatedAt > 5 * 60_000
  })
}

const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms))
let berjalan = false

/** Kirim semua tugas satu per satu. Berhenti di kegagalan jaringan; sisanya dicoba pada kesempatan berikutnya. */
export async function jalankanDrive(ambilApp: () => AppState, paksa = false) {
  if (berjalan) return
  berjalan = true
  const spbuId = ambilApp().spbuId
  const masih = () => ambilApp().spbuId === spbuId
  try {
    const k = await muatDrive(ambilApp())
    const tugas = await tugasDrive(ambilApp(), k, paksa)
    ubah({ sisa: tugas.length })
    let gagalBeruntun = 0
    for (const t of tugas) {
      // Jangan bersaing dengan unduhan yang sedang ditunggu pengguna.
      while (eksporStore.get().fase === 'proses') await tunggu(1500)
      if (!masih() || gagalBeruntun >= 2) break
      if (await ambilApp().backend.driveKlaim(t.kunci, t.versi)) {
        ubah({ sedang: t.kunci })
        try {
          const { buatBerkas } = await import('@/lib/drive-berkas')
          const berkas = await buatBerkas(ambilApp(), jenisDari(t.kunci), idDari(t.kunci), k.status!.foto)
          for (const [i, b] of berkas.entries()) await ambilApp().backend.driveKirim({ kunci: t.kunci, ext: b.ext, nama: b.nama, terakhir: i === berkas.length - 1, simpanLama: !!b.simpanLama }, b.isi)
          gagalBeruntun = 0
        } catch (e) {
          gagalBeruntun++
          await ambilApp().backend.driveGagal(t.kunci, e instanceof Error ? e.message : String(e)).catch(() => {})
          ubah({ sisa: keadaan.sisa - 1 })
          continue
        }
      }
      if (spbuId) tulisAntre(spbuId, bacaAntre(spbuId).filter((x) => x.kunci !== t.kunci || x.versi > t.versi))
      ubah({ sisa: keadaan.sisa - 1 })
    }
    if (tugas.length && masih()) await muatDrive(ambilApp())
  } finally {
    berjalan = false
    ubah({ sedang: null, sisa: 0 })
  }
}
