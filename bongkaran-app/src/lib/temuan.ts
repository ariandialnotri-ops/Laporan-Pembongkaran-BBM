/**
 * Temuan pengawas/ABH dengan PIC tindak lanjut (tabel bbm_temuan, ditulis lewat RPC bbm_temuan_kirim & bbm_temuan_aksi).
 * terbuka -> dikerjakan (sebagian PIC sudah) -> menunggu (semua PIC sudah) -> ditutup, atau dikembalikan ke PIC.
 */
import type { Catatan } from '@/lib/catatan'
import type { Role } from '@/lib/roles'
import type { Photo } from '@/lib/sop'

export type StatusTemuan = 'terbuka' | 'dikerjakan' | 'menunggu' | 'dikembalikan' | 'ditutup'
export type JenisAksiTemuan = 'tindak' | 'kembali' | 'tutup'

export interface RiwayatTemuan {
  jenis: 'kirim' | JenisAksiTemuan
  id: string
  nama: string
  peran: string
  at: string
  catatan: string
  foto: Photo[]
}

export interface IsiTemuan {
  judul: string
  /** Fakta temuan (mis. dari Executive Summary). */
  detail: string
  /** Tindak lanjut yang diminta dari PIC. */
  instruksi: string
  kategori: string
  tingkat: 'tinggi' | 'sedang'
  /** YYYY-MM-DD */
  tenggat: string
  /** Kunci temuan otomatis asal (kunciAnomali); '' bila dibuat manual. */
  sumber: string
  /** Halaman data terkait. */
  ke: string
  pic: string[]
}

export interface TemuanData extends IsiTemuan {
  picNama: Record<string, { nama: string; peran: string }>
  status: StatusTemuan
  riwayat: RiwayatTemuan[]
}
export type TemuanRecord = Catatan<TemuanData>

export const STATUS_TEMUAN: Record<StatusTemuan, { label: string; tone: 'error' | 'cyan' | 'primary' | 'success' | 'neutral' }> = {
  terbuka: { label: 'Belum dikerjakan', tone: 'error' },
  dikerjakan: { label: 'Dikerjakan sebagian', tone: 'cyan' },
  menunggu: { label: 'Menunggu verifikasi', tone: 'primary' },
  dikembalikan: { label: 'Dikembalikan', tone: 'error' },
  ditutup: { label: 'Ditutup', tone: 'success' },
}
export const LABEL_RIWAYAT: Record<RiwayatTemuan['jenis'], string> = { kirim: 'Temuan dikirim', tindak: 'Tindak lanjut', kembali: 'Dikembalikan ke PIC', tutup: 'Ditutup' }
export const KATEGORI_TEMUAN = ['Kualitas', 'Kuantitas', 'HSSE', 'Losses', 'Operation', 'Pelayanan', 'Lainnya']

/** Yang membuat & memverifikasi temuan. */
export const bolehKirimTemuan = (role: Role | null | undefined) => role === 'abh' || role === 'pengawas'

/** PIC yang sudah menindaklanjuti sejak terakhir dikembalikan. */
export function picSelesai(d: Pick<TemuanData, 'riwayat'>): Set<string> {
  const mulai = d.riwayat.map((r) => r.jenis).lastIndexOf('kembali') + 1
  return new Set(d.riwayat.slice(mulai).filter((r) => r.jenis === 'tindak').map((r) => r.id))
}
/** Temuan ini menunggu tindak lanjut `uid`. */
export const menungguSaya = (d: TemuanData, uid: string | null | undefined) => !!uid && d.status !== 'ditutup' && d.pic.includes(uid) && !picSelesai(d).has(uid)
export const lewatTenggat = (d: TemuanData, hariIni: string) => d.status !== 'ditutup' && d.tenggat < hariIni

/** Terapkan satu aksi (mode lokal; aturan sama dengan RPC bbm_temuan_aksi). */
export function prosesTemuan(d: TemuanData, x: RiwayatTemuan & { jenis: JenisAksiTemuan }): TemuanData {
  if (d.status === 'ditutup') throw new Error('Temuan sudah ditutup')
  const atas = bolehKirimTemuan(x.peran as Role)
  if (x.jenis === 'tindak' && !d.pic.includes(x.id)) throw new Error('Hanya PIC yang mengisi tindak lanjut')
  if (x.jenis !== 'tindak' && !atas) throw new Error('Hanya ABH atau pengawas yang dapat memverifikasi temuan')
  if (x.catatan.trim().length < (x.jenis === 'tindak' ? 10 : 5)) throw new Error('Catatan terlalu pendek')
  const riwayat = [...d.riwayat, x]
  const selesai = picSelesai({ riwayat })
  const status: StatusTemuan = x.jenis === 'tutup' ? 'ditutup' : x.jenis === 'kembali' ? 'dikembalikan' : d.pic.every((p) => selesai.has(p)) ? 'menunggu' : 'dikerjakan'
  return { ...d, riwayat, status }
}
