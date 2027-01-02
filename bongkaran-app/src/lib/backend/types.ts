import type { AbsenManualInput, JenisAbsen } from '@/lib/absen'
import type { IsiTemuan, JenisAksiTemuan } from '@/lib/temuan'
import type { DailyRecord } from '@/lib/daily'
import type { OpsRecord } from '@/lib/ops'
import type { AirRecord } from '@/lib/air'
import type { PettyRecord } from '@/lib/petty'
import type { Catatan, JenisCatatan } from '@/lib/catatan'
import type { ArsipDrive, StatusDrive } from '@/lib/drive'
import type { FeedbackInput, RekapFeedback } from '@/lib/asesmen'
import type { GtsRecord } from '@/lib/gts'
import type { StatusWbs, WbsData, WbsInput, WbsRecord } from '@/lib/wbs'
import type { Photo, Plan, Report, ReportSummary, Settings } from '@/lib/sop'
import type { TankDef } from '@/lib/tank'

import type { Role } from '@/lib/roles'

export type { Role }

export interface Member {
  user_id: string
  email: string
  nama: string | null
  role: Role
  spbu_id: string | null
  created_at: string
}

/** Satu SPBU (unit bisnis). Nama & kode mengikuti Identitas SPBU. */
export interface Spbu {
  id: string
  kode: string | null
  nama: string
}

/** Ringkasan satu SPBU untuk dashboard Unit Bisnis ABH. */
export interface RingkasanUnit {
  spbuId: string
  kode: string | null
  nama: string
  identitasLengkap: boolean
  tangki: number
  anggota: number
  pengawas: number
  bongkaranBulan: number
  anomaliBulan: number
  draft: number
  /** Jumlah shift yang sudah uji Q&Q, 7 hari terakhir (lama ke baru). */
  qq7Hari: number[]
  stokHariIni: number
  aparUnit: number
  aparCekBulan: number
  insidenTerbuka: number
  terakhirAktif: string | null
}

/** Satu absen: QR terpindai, posisi GPS, tanggal perangkat (untuk absen masuk). */
export interface AbsenInput {
  personilId: string
  jenis: JenisAbsen
  tanggal: string
  lat: number
  lng: number
  akurasi: number
  /** Tidak dipakai lagi (absensi tanpa QR). */
  kode?: string
}

export type SettingsTerbatas = Pick<Settings, 'namaSpbu' | 'kodeSpbu' | 'alamatSpbu' | 'jumlahPulau' | 'jumlahDispenser' | 'apar' | 'apab' | 'aparArea' | 'soldTo' | 'shipTo' | 'fasilitas' | 'dispensers' | 'nozzles' | 'hargaProduk' | 'personil' | 'absensi'>

export interface FotoArsip {
  path: string
  ukuran: number
  dibuat: string
  /** Foto yang diunggah sebelum batas ini dihapus pada cut-off. */
  batas: string
}

/** Ringkasan foto per bulan (WIB) & modul untuk Report > Arsip Foto. */
export interface FotoRingkas {
  /** Hari pertama bulan, YYYY-MM-DD. */
  bulan: string
  /** Kunci modul dari folder penyimpanan, mis. "r_", "daily-apar", "totalizer-", "lainnya". */
  modul: string
  jumlah: number
  ukuran: number
  /** Foto yang diunggah sebelum batas ini dihapus pada cut-off berikutnya. */
  batas: string
}

export interface FotoBulan {
  path: string
  modul: string
  ukuran: number
  dibuat: string
}

export interface SessionInfo {
  user: { id: string; email: string } | null
  /** null = login berhasil tetapi belum terdaftar sebagai anggota. */
  role: Role | null
  nama: string | null
  /** ABH Super Admin: mengendalikan semua SPBU dan boleh mengelola akun ABH lain. */
  superadmin?: boolean
}

/**
 * Satu antarmuka untuk dua penyimpanan: Supabase (data bersama, wajib login)
 * dan lokal (IndexedDB perangkat ini, tanpa login).
 */
export interface Backend {
  mode: 'local' | 'supabase'
  getSession(): Promise<SessionInfo>
  onAuthChange(cb: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Lupa kata sandi: kirim kode 6 angka ke email (jawaban sama walau email tidak terdaftar). */
  lupaSandi(email: string): Promise<void>
  /** Ganti kata sandi dengan kode dari email. */
  gantiSandiKode(email: string, kode: string, password: string): Promise<void>
  signOut(): Promise<void>

  /** SPBU yang boleh diakses: tempat bertugas, atau semua unit bisnis yang dikendalikan ABH. */
  listSpbu(): Promise<Spbu[]>
  /** SPBU aktif: semua data di bawah ini dibaca/ditulis untuk SPBU ini. */
  pilihSpbu(id: string): void
  /** ABH menambah unit bisnis baru; mengembalikan id-nya. */
  buatSpbu(nama: string, kode: string): Promise<string>
  /** Ringkasan semua SPBU yang dikendalikan (dashboard Unit Bisnis). */
  ringkasanUnit(hariIni: string): Promise<RingkasanUnit[]>

  getSettings(): Promise<Partial<Settings> | null>
  saveSettings(settings: Settings): Promise<void>
  /** Sebagian pengaturan yang boleh diubah pengawas: identitas SPBU, dispenser, nozzle & tera, data utama APAR/APAB & area, Sold To, Ship To. */
  saveSettingsTerbatas(data: SettingsTerbatas): Promise<void>

  /** Database tangki SPBU aktif. */
  listTanks(): Promise<TankDef[]>
  saveTank(tank: TankDef): Promise<void>
  deleteTank(id: string): Promise<void>

  listPlans(): Promise<Plan[]>
  savePlan(plan: Plan): Promise<void>
  deletePlan(id: string): Promise<void>

  listReports(): Promise<ReportSummary[]>
  getReport(id: string): Promise<Report | null>
  saveReport(report: Report, summary: ReportSummary): Promise<void>
  deleteReport(id: string): Promise<void>

  /** Foto sudah dikompres; mode Supabase langsung mengunggah blob tanpa menyimpan salinan di memori. */
  /** Catatan harian (stok shift, Q&Q harian) sejak tanggal tertentu. */
  listDaily(sinceIso: string): Promise<DailyRecord[]>
  saveDaily(rec: DailyRecord): Promise<void>
  /** Inspeksi APAR/APAB pada rentang tanggal (untuk kalender kepatuhan setahun, di luar 120 hari terakhir). */
  listApar(fromIso: string, toIso: string): Promise<DailyRecord[]>
  deleteDaily(id: string): Promise<void>

  /** Catatan Operasional SPBU (kartu perawatan, housekeeping, sumur pantau, oil catcher) pada rentang tanggal. */
  listOps(fromIso: string, toIso: string): Promise<OpsRecord[]>
  saveOps(rec: OpsRecord): Promise<void>
  deleteOps(id: string): Promise<void>
  /** Kirim laporan WBS (lewat server: laporan anonim tidak menyimpan akun pelapor). Foto = JPEG terkompres. */
  kirimWbs(id: string, data: WbsInput, foto: Blob[]): Promise<void>
  /** Laporan WBS SPBU aktif (hanya ABH yang mendapat data). */
  listWbs(): Promise<WbsRecord[]>
  /** Tindak lanjut ABH. */
  updateWbs(id: string, status: StatusWbs, data: WbsData): Promise<void>
  /** Sampling Guard Tour System pada rentang tanggal operasional. */
  listGts(fromIso: string, toIso: string): Promise<GtsRecord[]>
  saveGts(rec: GtsRecord): Promise<void>
  deleteGts(id: string): Promise<void>
  /** Water content tangki pendam (per tanggal & shift). */
  listAir(fromIso: string, toIso: string): Promise<AirRecord[]>
  saveAir(rec: AirRecord): Promise<void>
  deleteAir(id: string): Promise<void>
  /** Petty cash: pengajuan pengadaan barang/jasa & realisasi anggaran. */
  listPetty(fromIso: string, toIso: string): Promise<PettyRecord[]>
  /** Tambah (status awal ditentukan server menurut peran) atau ubah pengajuan. */
  savePetty(rec: PettyRecord, baru: boolean): Promise<PettyRecord>
  deletePetty(id: string): Promise<void>
  /** Totalizer digital per shift, closing shift, stock opname bulanan (rentang tanggal inklusif). */
  listCatatan<T>(jenis: JenisCatatan, fromIso: string, toIso: string): Promise<Catatan<T>[]>
  saveCatatan<T>(jenis: JenisCatatan, rec: Catatan<T>): Promise<void>
  deleteCatatan(jenis: JenisCatatan, id: string): Promise<void>
  /** 360 feedback: id personil yang sudah saya nilai pada bulan (YYYY-MM-01). */
  listFeedbackSaya(bulan: string): Promise<string[]>
  saveFeedback(x: FeedbackInput): Promise<void>
  /** Rekap anonim: ABH semua personil; lainnya hanya diri sendiri (bila penilai ≥ 2). */
  rekapFeedback(bulan: string): Promise<RekapFeedback[]>
  /** Absen personil (masuk/istirahat/kembali/keluar) setelah pindai QR & GPS; jam dicatat server. */
  absen(input: AbsenInput): Promise<void>
  /** Absen manual tanpa GPS (ABH/pengawas): catatan baru atau melengkapi jam keluar; alasan wajib. */
  absenManual(input: AbsenManualInput): Promise<void>
  /** Teks QR absensi SPBU aktif (ABH/pengawas); `baru` mengganti token sehingga QR lama tidak berlaku. */
  absenQr(baru?: boolean): Promise<string>
  /** Foto yang akan terhapus pada cut-off tanggal 5 berikutnya (mode Supabase; lokal: kosong). */
  /** Arsip Google Drive: status sambungan (null = belum tersambung / peran tidak berhak). */
  driveStatus(): Promise<StatusDrive | null>
  driveArsip(): Promise<ArsipDrive[]>
  /** Ambil giliran mengirim satu laporan; false = sudah terkirim atau sedang dikirim HP lain. */
  driveKlaim(kunci: string, versi: number): Promise<boolean>
  driveGagal(kunci: string, galat: string): Promise<void>
  driveKirim(x: { kunci: string; ext: 'pdf' | 'xlsx'; nama: string; terakhir: boolean; simpanLama: boolean }, isi: Blob): Promise<void>
  /** Pengaturan sambungan (ABH): siapkan, sambung, ubah, putus. */
  driveAtur(x: { aksi: 'siapkan' | 'sambung' | 'ubah' | 'putus'; url?: string; sejak?: string; foto?: boolean; semua?: boolean }): Promise<{ skrip?: string; jumlah?: number }>
  fotoArsip(): Promise<FotoArsip[]>
  /** Ringkasan semua foto di server per bulan & modul (mode Supabase; lokal: kosong). */
  fotoRingkas(): Promise<FotoRingkas[]>
  /** Daftar foto satu bulan (YYYY-MM-01), opsional satu modul, untuk ZIP arsip. */
  fotoBulan(bulan: string, modul?: string | null): Promise<FotoBulan[]>
  /** Unduh isi foto berdasarkan path penyimpanan (arsip ZIP). */
  unduhFoto(path: string): Promise<Blob | null>

  uploadPhoto(reportId: string, blob: Blob, name: string): Promise<Photo>
  deletePhoto(photo: Photo): Promise<void>
  /** URL tampilan thumbnail per id foto (mode Supabase). */
  signedUrls(photos: Photo[]): Promise<Record<string, string>>
  /** Isi foto sebagai dataURL, untuk PDF/JPG. */
  photoDataUrl(photo: Photo): Promise<string>

  /** Kirim temuan ke PIC (ABH/pengawas); `id` dari perangkat agar kirim ulang tidak menggandakan. */
  kirimTemuan(id: string, isi: IsiTemuan): Promise<void>
  /** PIC menindaklanjuti, atau ABH/pengawas menutup/mengembalikan. */
  aksiTemuan(id: string, jenis: JenisAksiTemuan, catatan: string, foto: Photo[]): Promise<void>

  listMembers(): Promise<Member[]>
  addMember(email: string, nama: string, role: Role): Promise<void>
  setMemberRole(userId: string, role: Role): Promise<void>
  removeMember(userId: string): Promise<void>
  /** ABH membuat akun login baru (langsung aktif) dan mendaftarkannya sebagai anggota SPBU aktif. */
  createAccount(email: string, password: string, nama: string, role: Role): Promise<void>
  /** ABH mengatur ulang kata sandi anggota. */
  resetPassword(userId: string, password: string): Promise<void>
  /** Pengguna mengganti kata sandinya sendiri. */
  changePassword(password: string): Promise<void>
}
