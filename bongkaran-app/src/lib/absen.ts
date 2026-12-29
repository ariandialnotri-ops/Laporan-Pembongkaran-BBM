/**
 * Absensi personil SPBU: masuk, istirahat (mulai/selesai, boleh beberapa kali), dan keluar. Setiap
 * absen wajib memindai QR absensi SPBU (dipasang di lokasi, isi "FLOQ-ABSEN|<id SPBU>|<token>") dan
 * lokasi GPS di dalam radius titik absensi SPBU. Satu catatan per personil per tanggal masuk
 * (tabel bbm_absen, id "<tanggal>_<id personil>"); shift 3 keluar keesokan pagi tetap di catatan masuk.
 * Di Supabase jam dicatat server dan QR/jarak diperiksa ulang oleh RPC bbm_absen. Token QR disimpan di tabel
 * privat (tidak terbaca anggota); teks QR hanya diberikan ke ABH/pengawas lewat RPC bbm_absen_qr. Personil
 * hanya dapat absen untuk dirinya sendiri (Personil.akunId = akun pemanggil), kecuali ABH/pengawas.
 * ABH/pengawas juga dapat mengisi absen manual tanpa GPS (RPC bbm_absen_manual, alasan wajib, ditandai manual).
 */
import type { Catatan } from '@/lib/catatan'
import { todayIso } from '@/lib/date'
import { defKode, type KodeDefs, type KodeJadwal } from '@/lib/personil'
import type { Personil } from '@/lib/sop'

export type JenisAbsen = 'masuk' | 'istirahat' | 'kembali' | 'keluar'
export const LABEL_ABSEN: Record<JenisAbsen, string> = { masuk: 'Absen masuk', istirahat: 'Mulai istirahat', kembali: 'Selesai istirahat', keluar: 'Absen keluar' }

export interface TitikAbsen {
  /** Waktu absen (ISO, jam server di Supabase). */
  at: string
  /** Lokasi GPS; kosong pada absen manual. */
  lat?: number
  lng?: number
  /** Akurasi GPS (m). */
  akurasi?: number
  /** Jarak ke titik absensi SPBU (m). */
  jarak?: number
  /** Akun yang melakukan absen (bisa HP personil sendiri atau HP kepala shift). */
  oleh: string | null
  olehNama: string
  /** Diisi manual oleh ABH/pengawas (tanpa GPS), dengan alasan dan waktu pencatatan. */
  manual?: true
  alasan?: string
  dicatat?: string
}

export interface AbsenData {
  personilId: string
  nama: string
  jabatan: string
  masuk: TitikAbsen
  istirahat: { mulai: TitikAbsen; selesai?: TitikAbsen }[]
  keluar?: TitikAbsen
  /** Kode jadwal yang dipilih saat absen manual (mis. MS2 = Middle); mengalahkan jadwal bulanan. */
  kode?: KodeJadwal
}
export type AbsenRecord = Catatan<AbsenData>

/** Pengaturan absensi SPBU (settings.absensi), diatur ABH/pengawas. */
export interface AbsensiSetting {
  lat: number | null
  lng: number | null
  /** Radius area absensi (m). */
  radius: number
}
export const RADIUS_BAWAAN = 100
/** Toleransi akurasi GPS yang diperhitungkan (m). */
export const AKURASI_MAKS = 50
/** Batas catatan masuk dianggap masih terbuka (shift 3 keluar keesokan pagi). */
const JAM_TERBUKA = 20

export const tokenBaru = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
export const teksQr = (spbuId: string, token: string) => `FLOQ-ABSEN|${spbuId}|${token}`
export const idAbsen = (tanggal: string, personilId: string) => `${tanggal}_${personilId}`

/** Jarak dua koordinat (m), rumus haversine. */
export function jarakMeter(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = (x: number) => (x * Math.PI) / 180
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(a))
}

export const absensiSiap = (a: AbsensiSetting | undefined): a is AbsensiSetting & { lat: number; lng: number } => typeof a?.lat === 'number' && typeof a?.lng === 'number'
/** ABH/pengawas: mengatur lokasi & QR, dan boleh mengabsenkan personil lain. */
export const bolehAbsenkanLain = (role: string | null | undefined) => role === 'abh' || role === 'pengawas'

/** Posisi GPS terhadap area absensi: di dalam bila jarak − akurasi (maks. 50 m) ≤ radius. */
export function cekArea(a: AbsensiSetting & { lat: number; lng: number }, pos: { lat: number; lng: number; akurasi: number }) {
  const jarak = jarakMeter(a.lat, a.lng, pos.lat, pos.lng)
  return { jarak, ok: jarak - Math.min(pos.akurasi, AKURASI_MAKS) <= a.radius }
}

export type StatusAbsen = 'belum' | 'bekerja' | 'istirahat' | 'pulang'
export function statusAbsen(d: AbsenData | undefined): StatusAbsen {
  if (!d) return 'belum'
  if (d.keluar) return 'pulang'
  const t = d.istirahat.at(-1)
  return t && !t.selesai ? 'istirahat' : 'bekerja'
}
export const AKSI: Record<StatusAbsen, JenisAbsen[]> = { belum: ['masuk'], bekerja: ['istirahat', 'keluar'], istirahat: ['kembali', 'keluar'], pulang: [] }

/** Catatan masuk personil yang belum keluar (≤ 20 jam lalu). */
export function catatanTerbuka(recs: AbsenRecord[], personilId: string, now = new Date()) {
  return recs
    .filter((r) => r.data.personilId === personilId && !r.data.keluar && now.getTime() - Date.parse(r.data.masuk.at) < JAM_TERBUKA * 3600_000)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]
}

/**
 * Terapkan satu absen (dipakai mode lokal; aturan sama dengan RPC bbm_absen). Mengembalikan catatan
 * baru/yang diubah, atau melempar Error berisi alasan penolakan.
 */
export function prosesAbsen(recs: AbsenRecord[], p: Personil, jenis: JenisAbsen, titik: TitikAbsen, tanggal: string, now = new Date()): AbsenRecord {
  const buka = catatanTerbuka(recs, p.id, now)
  const t = now.getTime()
  if (jenis === 'masuk') {
    if (buka) throw new Error(`${p.nama} sudah absen masuk dan belum absen keluar.`)
    if (recs.some((r) => r.id === idAbsen(tanggal, p.id))) throw new Error(`${p.nama} sudah absen masuk & keluar pada tanggal ini.`)
    return { id: idAbsen(tanggal, p.id), tanggal, shift: 0, data: { personilId: p.id, nama: p.nama, jabatan: p.jabatan, masuk: titik, istirahat: [] }, createdAt: t, updatedAt: t, createdBy: titik.oleh }
  }
  if (!buka) throw new Error(`${p.nama} belum absen masuk.`)
  const d: AbsenData = { ...buka.data, istirahat: buka.data.istirahat.map((x) => ({ ...x })) }
  const st = statusAbsen(d)
  if (jenis === 'istirahat') {
    if (st === 'istirahat') throw new Error(`${p.nama} sedang istirahat.`)
    d.istirahat.push({ mulai: titik })
  } else if (jenis === 'kembali') {
    if (st !== 'istirahat') throw new Error(`${p.nama} belum mulai istirahat.`)
    d.istirahat[d.istirahat.length - 1].selesai = titik
  } else {
    if (st === 'istirahat') d.istirahat[d.istirahat.length - 1].selesai = titik
    d.keluar = titik
  }
  return { ...buka, data: d, updatedAt: t }
}

/** Absen manual oleh ABH/pengawas: catatan baru, atau melengkapi jam keluar catatan yang belum keluar. */
export interface AbsenManualInput {
  personilId: string
  tanggal: string
  /** ISO; diabaikan bila catatan tanggal itu sudah ada. */
  masuk: string | null
  keluar: string | null
  kode?: KodeJadwal
  alasan: string
}

/** Waktu ISO dari tanggal + jam "HH:MM"; `setelah` (ISO): digeser ke keesokan hari bila tidak lebih lambat. */
export function isoJam(tanggal: string, jam: string, setelah?: string | null) {
  const t = new Date(`${tanggal}T${jam}:00`)
  if (setelah && t.getTime() <= Date.parse(setelah)) t.setDate(t.getDate() + 1)
  return t.toISOString()
}

/** Terapkan absen manual (mode lokal; aturan sama dengan RPC bbm_absen_manual). */
export function prosesAbsenManual(recs: AbsenRecord[], p: Personil, x: AbsenManualInput, olehNama: string, now = new Date()): AbsenRecord {
  const t = now.getTime()
  const alasan = x.alasan.trim()
  if (x.tanggal > todayIso(now)) throw new Error('Tanggal absen manual tidak boleh lewat dari hari ini')
  if (alasan.length < 5) throw new Error('Isi alasan absen manual (5 sampai 300 huruf)')
  const titik = (at: string): TitikAbsen => ({ at, manual: true, alasan, dicatat: now.toISOString(), oleh: null, olehNama })
  const lama = recs.find((r) => r.id === idAbsen(x.tanggal, p.id))
  if (lama?.data.keluar) throw new Error(`Absensi ${p.nama} tanggal ini sudah lengkap. Hapus dulu di Rekap absensi bila salah.`)
  if (lama && !x.keluar) throw new Error(`${p.nama} sudah absen masuk. Isi jam keluar untuk melengkapi.`)
  if (!lama && !x.masuk) throw new Error('Isi jam masuk')
  if (!lama && Date.parse(x.masuk!) > t) throw new Error('Jam masuk tidak sesuai tanggal atau belum terjadi')
  const d: AbsenData = lama
    ? { ...lama.data, istirahat: lama.data.istirahat.map((i) => ({ ...i })) }
    : { personilId: p.id, nama: p.nama, jabatan: p.jabatan, masuk: titik(x.masuk!), istirahat: [], ...(x.kode ? { kode: x.kode } : {}) }
  if (x.keluar) {
    const k = Date.parse(x.keluar)
    const m = Date.parse(d.masuk.at)
    if (k <= m || k > m + JAM_TERBUKA * 3600_000 || k > t) throw new Error('Jam keluar harus setelah jam masuk (maksimal 20 jam) dan sudah terjadi')
    const i = d.istirahat.at(-1)
    if (i && k < Date.parse(i.selesai?.at ?? i.mulai.at)) throw new Error('Jam keluar harus setelah jam istirahat terakhir')
    if (i && !i.selesai) i.selesai = titik(x.keluar)
    d.keluar = titik(x.keluar)
  }
  return { id: idAbsen(x.tanggal, p.id), tanggal: x.tanggal, shift: 0, data: d, createdAt: lama?.createdAt ?? t, updatedAt: t, createdBy: lama?.createdBy ?? null }
}

const menit = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000))
/** Total menit istirahat (istirahat berjalan dihitung sampai `now`). */
export const menitIstirahat = (d: AbsenData, now = new Date()) => d.istirahat.reduce((n, x) => n + menit(x.mulai.at, x.selesai?.at ?? now.toISOString()), 0)
/** Menit kerja bersih = masuk s.d. keluar (atau sekarang) − istirahat. */
export const menitKerja = (d: AbsenData, now = new Date()) => Math.max(0, menit(d.masuk.at, d.keluar?.at ?? now.toISOString()) - menitIstirahat(d, now))
export const labelMenit = (m: number) => (m < 60 ? `${m} mnt` : `${Math.floor(m / 60)} j ${String(m % 60).padStart(2, '0')} mnt`)
export const jamDari = (iso: string | undefined) => (iso ? new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':') : '-')

/** Briefing pergantian shift dimulai 15 menit sebelum jam pergantian shift. */
export const BRIEFING_MENIT = 15

/**
 * Ketepatan waktu absen masuk terhadap jam pergantian shift:
 * Excellent = masuk ≥ 15 menit sebelumnya (ikut briefing), Good = 5–14 menit sebelumnya,
 * Cukup = 0–4 menit sebelumnya, Late = lewat jam pergantian shift.
 */
export type KategoriMasuk = 'excellent' | 'good' | 'cukup' | 'late'
export const KATEGORI_MASUK: Record<KategoriMasuk, { label: string; ket: string; kelas: string }> = {
  excellent: { label: 'Excellent', ket: '≥ 15 menit sebelum shift', kelas: 'bg-emerald-100 text-emerald-900' },
  good: { label: 'Good', ket: '5–14 menit sebelum shift', kelas: 'bg-sky-100 text-sky-900' },
  cukup: { label: 'Cukup', ket: '0–4 menit sebelum shift', kelas: 'bg-amber-100 text-amber-900' },
  late: { label: 'Late', ket: 'lewat jam shift', kelas: 'bg-red-100 text-red-900' },
}
export const URUT_KATEGORI: KategoriMasuk[] = ['excellent', 'good', 'cukup', 'late']

const pad2 = (n: number) => String(n).padStart(2, '0')
const hm = (t: Date) => `${pad2(t.getHours())}:${pad2(t.getMinutes())}`
/** Security berganti shift pukul 06:00 dan 18:00. */
const JAM_SECURITY = ['06:00', '18:00']
export const isSecurity = (jabatan: string | undefined) => /security|satpam/i.test(jabatan ?? '')

/**
 * Jam pergantian shift acuan absen masuk: jam mulai kode jadwal; untuk security selalu 06:00 atau 18:00
 * (kode di luar itu atau tanpa jadwal: yang terdekat dengan jam masuk). null = tidak terjadwal.
 */
export function jamAcuan(d: AbsenData, kode: KodeJadwal | undefined, tanggal: string, defs?: KodeDefs): Date | null {
  const mulai = defKode(d.kode ?? kode, defs)?.mulai
  if (!(d.kode && mulai) && isSecurity(d.jabatan) && !(mulai && JAM_SECURITY.includes(mulai))) {
    const masuk = Date.parse(d.masuk.at)
    const besok = todayIso(new Date(new Date(`${tanggal}T00:00:00`).getTime() + 86400000))
    const calon = [`${tanggal}T06:00:00`, `${tanggal}T18:00:00`, `${besok}T06:00:00`].map((x) => new Date(x))
    return calon.sort((a, b) => Math.abs(a.getTime() - masuk) - Math.abs(b.getTime() - masuk))[0]
  }
  return mulai ? new Date(`${tanggal}T${mulai}:00`) : null
}

export function ketepatanMasuk(d: AbsenData, kode: KodeJadwal | undefined, tanggal: string, defs?: KodeDefs) {
  const acuan = jamAcuan(d, kode, tanggal, defs)
  if (!acuan) return null
  // Selisih menit menurut jam dinding (05:45:40 = 15 menit sebelum 06:00).
  const selisih = Math.floor((Date.parse(d.masuk.at) - acuan.getTime()) / 60000)
  const awal = -selisih
  const kategori: KategoriMasuk = selisih >= 1 ? 'late' : awal >= BRIEFING_MENIT ? 'excellent' : awal >= 5 ? 'good' : 'cukup'
  return { kategori, selisih, acuan: hm(acuan), briefing: hm(new Date(acuan.getTime() - BRIEFING_MENIT * 60000)) }
}

/** Keterlambatan (menit) lewat jam pergantian shift; 0 bila tidak terlambat, null bila tidak terjadwal. */
export function menitTerlambat(d: AbsenData, kode: KodeJadwal | undefined, tanggal: string, defs?: KodeDefs) {
  const k = ketepatanMasuk(d, kode, tanggal, defs)
  return k ? Math.max(0, k.selisih) : null
}

/** Label singkat ketepatan, mis. "Excellent · 17 mnt sebelum 06:00" / "Late · 8 mnt setelah 06:00". */
export function labelKetepatan(k: NonNullable<ReturnType<typeof ketepatanMasuk>>) {
  const m = Math.abs(k.selisih)
  return `${KATEGORI_MASUK[k.kategori].label} · ${m === 0 ? 'tepat' : `${m} mnt ${k.selisih > 0 ? 'setelah' : 'sebelum'}`} ${k.acuan}`
}

/** Tanggal absen masuk = tanggal perangkat saat ini. */
export const tanggalAbsen = (now = new Date()) => todayIso(now)

/** Keterangan absen manual, mis. "Masuk & keluar manual: HP rusak"; kosong bila seluruhnya lewat GPS. */
export function ketManual(d: AbsenData) {
  const m = d.masuk.manual
  const k = d.keluar?.manual
  if (!m && !k) return ''
  const a = [...new Set([m && d.masuk.alasan, k && d.keluar?.alasan].filter(Boolean))].join('; ')
  return `${m && k ? 'Masuk & keluar' : m ? 'Masuk' : 'Keluar'} manual: ${a}`
}
