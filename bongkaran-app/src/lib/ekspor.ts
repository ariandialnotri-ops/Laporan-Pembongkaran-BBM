import { prosesStore } from '@/lib/proses'

/**
 * Pelacak ekspor / unduh file (PDF, Excel, JPG, ZIP) untuk lembar progres global berpersentase.
 * Pemanggil membungkus pekerjaannya dengan `ekspor(judul, async (lapor) => ...)` dan melaporkan
 * tahap nyata (mis. foto ke-3 dari 12). Di antara laporan, lembar merambat pelan sendiri agar
 * pengguna tahu aplikasi tidak macet.
 *
 * Bisa dibatalkan: `eksporStore.batal()` menutup lembar saat itu juga. Pekerjaan berhenti pada laporan
 * tahap berikutnya (`lapor` melempar EksporBatal) dan tidak ada file yang disimpan (`cekBatal()` dipanggil
 * tepat sebelum setiap penyimpanan file). Halaman mengabaikan galat ini lewat `dibatalkan(e)`.
 */
export type Lapor = (persen: number, tahap?: string) => void

export interface KeadaanEkspor {
  fase: 'diam' | 'proses' | 'sukses' | 'gagal'
  judul: string
  tahap: string
  /** Persentase nyata terakhir yang dilaporkan (0-100). */
  persen: number
  /** Waktu mulai (ms) untuk penghitung durasi. */
  mulai: number
  pesan: string
}

/** Dilempar ke pekerjaan ekspor yang dibatalkan pengguna; bukan kesalahan. */
class EksporBatal extends Error {
  constructor() {
    super('Dibatalkan')
    this.name = 'EksporBatal'
  }
}
export const dibatalkan = (e: unknown) => e instanceof EksporBatal

interface Sesi {
  batal: boolean
  /** Menolak saat dibatalkan, supaya unduhan yang menunggu jaringan tidak ditunggu lagi. */
  janji: Promise<never>
  hentikan: () => void
}
function sesiBaru(): Sesi {
  let tolak!: (e: unknown) => void
  const janji = new Promise<never>((_, r) => (tolak = r))
  janji.catch(() => {})
  const s: Sesi = { batal: false, janji, hentikan: () => ((s.batal = true), tolak(new EksporBatal())) }
  return s
}
let sesi: Sesi | null = null
/** Pekerjaan terakhir (termasuk yang sudah dibatalkan tetapi belum berhenti). */
let terakhir: Promise<unknown> = Promise.resolve()

/** Panggil tepat sebelum menyimpan file: melempar bila ekspor ini sudah dibatalkan. */
export function cekBatal() {
  if (sesi?.batal) throw new EksporBatal()
}

const KOSONG: KeadaanEkspor = { fase: 'diam', judul: '', tahap: '', persen: 0, mulai: 0, pesan: '' }
let keadaan = KOSONG
const pendengar = new Set<() => void>()
let tundaTutup: ReturnType<typeof setTimeout> | null = null

const ubah = (patch: Partial<KeadaanEkspor>) => {
  keadaan = { ...keadaan, ...patch }
  pendengar.forEach((f) => f())
}

export const eksporStore = {
  subscribe(f: () => void) {
    pendengar.add(f)
    return () => pendengar.delete(f)
  },
  get: () => keadaan,
  batal: () => {
    if (keadaan.fase !== 'proses') return
    sesi?.hentikan()
    eksporStore.tutup()
  },
  tutup: () => {
    if (tundaTutup) clearTimeout(tundaTutup)
    tundaTutup = null
    // Simpan otomatis sebelum ekspor sudah tercakup lembar ini; jangan munculkan "Berhasil!" sesudahnya.
    if (prosesStore.get().fase === 'sukses') prosesStore.tutup()
    keadaan = KOSONG
    pendengar.forEach((f) => f())
  },
}

const pesanGalat = (e: unknown) => (e instanceof Error ? e.message : String(e))
/** Beri kesempatan browser menggambar lembar sebelum pekerjaan berat (canvas/PDF) memblokir thread. */
const jeda = () => new Promise<void>((r) => setTimeout(r, 30))

/** Jalankan ekspor dengan lembar progres. Galat tetap dilempar ulang agar halaman dapat menampilkan pesannya. */
export async function ekspor<T>(judul: string, fn: (lapor: Lapor) => Promise<T>): Promise<T> {
  // Ekspor bersarang memakai lembar yang sama.
  if (keadaan.fase === 'proses' && sesi) return fn(laporUntuk(sesi))
  if (tundaTutup) clearTimeout(tundaTutup)
  tundaTutup = null
  ubah({ ...KOSONG, fase: 'proses', judul, tahap: 'Menyiapkan…', persen: 2, mulai: Date.now() })
  // Ekspor yang baru saja dibatalkan dibiarkan berhenti dulu (paling lama 8 detik) agar tidak ikut menyimpan file.
  await Promise.race([terakhir, new Promise((r) => setTimeout(r, 8000))])
  const s = (sesi = sesiBaru())
  await jeda()
  const kerja = (async () => {
    cekBatal()
    return fn(laporUntuk(s))
  })()
  const usai = () => {
    if (sesi === s) sesi = null
  }
  terakhir = kerja.then(usai, usai)
  try {
    const hasil = await Promise.race([kerja, s.janji])
    ubah({ fase: 'sukses', persen: 100, tahap: 'File sedang diunduh ke perangkat Anda' })
    tundaTutup = setTimeout(eksporStore.tutup, 1800)
    return hasil
  } catch (e) {
    if (s.batal) throw new EksporBatal()
    ubah({ fase: 'gagal', pesan: pesanGalat(e) })
    throw e
  }
}

const laporUntuk = (s: Sesi): Lapor => (persen, tahap) => {
  if (s.batal) throw new EksporBatal()
  if (keadaan.fase !== 'proses') return
  ubah({ persen: Math.max(keadaan.persen, Math.min(99, persen)), ...(tahap ? { tahap } : {}) })
}

/** Lapor bertahap untuk n butir (foto, halaman) dalam rentang persen [dari, sampai]. */
export function laporBertahap(lapor: Lapor, dari: number, sampai: number, n: number, teks: (i: number, n: number) => string) {
  return (i: number) => lapor(dari + ((sampai - dari) * i) / Math.max(1, n), teks(i, n))
}

/** Satu langkah dengan jeda singkat agar persentase sempat tergambar sebelum pekerjaan sinkron berikutnya. */
export async function tahap(lapor: Lapor, persen: number, teks: string) {
  lapor(persen, teks)
  await jeda()
}

/** Tunggu unduhan; langsung berhenti menunggu bila ekspor dibatalkan. */
export const tungguAtauBatal = <T,>(p: Promise<T>): Promise<T> => (sesi ? Promise.race([p, sesi.janji]) : p)

/** Muat isi foto (maks. 4 sekaligus) untuk disisipkan ke file; progres naik per foto dalam [dari, sampai]. Foto gagal = ''. */
export async function muatFoto<P extends { id: string }>(fotos: P[], ambil: (p: P) => Promise<string>, lapor: Lapor, dari: number, sampai: number) {
  const out: Record<string, string> = {}
  const antre = [...fotos]
  let selesai = 0
  const kerja = async () => {
    for (let p = antre.shift(); p; p = antre.shift()) {
      out[p.id] = await tungguAtauBatal(ambil(p).catch(() => ''))
      selesai++
      lapor(dari + ((sampai - dari) * selesai) / fotos.length, `Memuat foto ${selesai}/${fotos.length}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, fotos.length) }, kerja))
  return out
}
