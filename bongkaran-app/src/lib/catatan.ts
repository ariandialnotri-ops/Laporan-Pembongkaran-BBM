/**
 * Catatan per tanggal & shift (atau per bulan) yang disimpan di tabel tersendiri dengan bentuk sama:
 * totalizer digital (bbm_totalizer), closing shift (bbm_closing), stock opname bulanan (bbm_so),
 * pengukuran grounding (bbm_grounding, per tanggal), jadwal shift personil (bbm_jadwal, per bulan), dan absensi
 * personil (bbm_absen, per tanggal & personil; ditulis lewat backend.absen), briefing pergantian shift (bbm_briefing).
 */
export type JenisCatatan = 'totalizer' | 'closing' | 'so' | 'grounding' | 'jadwal' | 'absen' | 'briefing' | 'asesmen' | 'nfr_produk' | 'nfr_trx' | 'nfr_stok' | 'nfr_bos' | 'izin' | 'temuan'

export const TABEL_CATATAN: Record<JenisCatatan, string> = { totalizer: 'bbm_totalizer', closing: 'bbm_closing', so: 'bbm_so', grounding: 'bbm_grounding', jadwal: 'bbm_jadwal', absen: 'bbm_absen', briefing: 'bbm_briefing', asesmen: 'bbm_asesmen', nfr_produk: 'bbm_nfr_produk', nfr_trx: 'bbm_nfr_trx', nfr_stok: 'bbm_nfr_stok', nfr_bos: 'bbm_nfr_bos', izin: 'bbm_izin', temuan: 'bbm_temuan' }

export interface Catatan<T> {
  /** `${tanggal}_${shift}`; stock opname: `YYYY-MM`. */
  id: string
  tanggal: string
  /** 1–3; stock opname: 0. */
  shift: number
  data: T
  createdAt: number
  updatedAt: number
  createdBy: string | null
}

export const idShift = (tanggal: string, shift: number) => `${tanggal}_${shift}`
