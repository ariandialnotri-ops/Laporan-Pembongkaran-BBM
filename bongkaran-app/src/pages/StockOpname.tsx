import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight, CircleAlert, CircleCheck, FileSpreadsheet, FileText, ChevronDown, LoaderCircle, Save, TriangleAlert } from 'lucide-react'
import { Tanya } from '@/components/insiden/form-ui'
import { BilahAksi } from '@/components/bongkaran/form-ringkas'
import { InputLiter } from '@/components/bongkaran/input-liter'
import { literDariSimpan } from '@/lib/ketik-liter'
import { IkonIlustrasi, type NamaIlustrasi } from '@/components/ui/ikon-ilustrasi'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { PemilihBulan } from '@/components/bongkaran/pemilih-periode'
import { Input } from '@/components/ui/input'
import { Pill } from '@/components/ui/pill'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { ekspor, tahap, dibatalkan } from '@/lib/ekspor'
import { useApp, useSyncOnOpen } from '@/lib/app-state'
import { kirimKeDrive } from '@/lib/drive'
import { PECAHAN } from '@/lib/closing'
import type { ClosingData } from '@/lib/closing'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { formatLiter, formatNumber, parseAngka } from '@/lib/format'
import { barisPumpTest, rekapTeraNozzle } from '@/lib/pumptest'
import { downloadBlob } from '@/lib/report/export'
import {
  CASH_SO,
  hitungArus,
  hitungCashSo,
  hitungNozzle,
  hitungTangki,
  JABATAN_SO,
  kosongCash,
  NON_TUNAI_SO,
  nozzleKosong,
  penerimaanBulan,
  soKosong,
  tangkiKosong,
  terbilang,
  type JenisCash,
  type SoArus,
  type SoData,
  type SoNozzle,
  type SoRecord,
  type SoTangki,
} from '@/lib/so'
import { akhirBulan, bulanDepan, cekSo, lengkapiOtomatis, type BagianSo, type ItemCek } from '@/lib/so-cek'
import { TANKS, volumeTank, type Tank } from '@/lib/tank'
import type { TotalizerData } from '@/lib/totalizer'
import { useAir } from '@/lib/use-air'
import { useCatatan } from '@/lib/use-catatan'
import { warnaProduk } from '@/lib/warna-produk'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const stamp = () => Date.now()
const bulanLalu = (bulan: string) => todayIso(new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)) - 2, 1)).slice(0, 7)
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const labelBulan = (b: string) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '-' : formatNumber(v, d))
const rp = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`
/** Volume (L) dari tinggi cm lewat tabel kalibrasi tangki (mm). */
const literDariCm = (t: Tank, cm: string) => {
  const v = parseAngka(cm)
  if (v === null) return ''
  const r = volumeTank(t, v * 10)
  return r.error === undefined ? String(Math.round(r.volume)) : ''
}

/** Lembar BA di halaman lembar: hanya lembar yang sedang dibuka yang dirender. */
function Bagian({ no, judul, ringkas, children, aktif }: { no: number; judul: string; ringkas?: string; children: ReactNode; aktif: number | null }) {
  if (aktif !== no) return null
  return (
    <GlassCard level={2} id={`so-bagian-${no}`} aria-label={judul} className="animate-entrance-2 flex flex-col gap-space-sm p-space-md">
      {ringkas && <span className="text-body-sm font-semibold text-on-surface-variant">{ringkas}</span>}
      {children}
    </GlassCard>
  )
}

/** Lembar BA Laporan Bulanan: alamat, ikon, dan item periksa (modul lain) yang ikut menandai lembar ini. */
const LEMBAR: { slug: string; no: number; judul: string; ikon: NamaIlustrasi; dari?: string[] }[] = [
  { slug: 'tangki', no: 1, judul: 'Stock Opname Tangki & Meter Listrik', ikon: 'stok', dari: ['air'] },
  { slug: 'totalisator', no: 2, judul: 'Totalisator', ikon: 'totalizer', dari: ['totalizer'] },
  { slug: 'arus-minyak', no: 3, judul: 'Arus Minyak', ikon: 'kualitas', dari: ['stok', 'closing'] },
  { slug: 'penerimaan', no: 4, judul: 'Penerimaan BBM & BBK', ikon: 'bongkar', dari: ['bongkaran'] },
  { slug: 'tera', no: 5, judul: 'Rekap Tera Nozzle', ikon: 'takaran', dari: ['qq'] },
  { slug: 'cash-bbm', no: 6, judul: 'Cash Opname Penjualan BBM & BBK', ikon: 'closing' },
  { slug: 'cash-lpg', no: 7, judul: 'Cash Opname Penjualan LPG', ikon: 'closing' },
  { slug: 'cash-enduro', no: 8, judul: 'Cash Opname Penjualan Enduro Express', ikon: 'closing' },
  { slug: 'petty-cash', no: 9, judul: 'Cash Opname Petty Cash', ikon: 'petty' },
  { slug: 'justifikasi', no: 10, judul: 'Justifikasi Sales, Losses & Pertamina Way', ikon: 'riwayat' },
  { slug: 'pekerja', no: 11, judul: 'Update Pekerja SPBU', ikon: 'jadwal' },
  { slug: 'penanda-tangan', no: 12, judul: 'Penanda Tangan BA', ikon: 'ba' },
]
const lembarDari = (x: ItemCek) => LEMBAR.find((l) => (x.bagian ? l.no === x.bagian : l.dari?.includes(x.key)))?.no ?? null

/** Bilah kemajuan tipis. */
const Kemajuan = ({ nilai, maks }: { nilai: number; maks: number }) => (
  <span aria-hidden="true" className="mt-space-xs block h-2 overflow-hidden rounded-full bg-surface-container">
    <span className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${maks ? (nilai / maks) * 100 : 0}%` }} />
  </span>
)

/** Daftar lembar di halaman utama: ikon, status kelengkapan, ketuk untuk membuka lembar. */
function DaftarLembar({ cek }: { cek: CekSo }) {
  const beres = LEMBAR.filter((l) => ![...cek.wajib, ...cek.saran].some((x) => !x.ok && lembarDari(x) === l.no)).length
  return (
    <GlassCard level={2} className="animate-entrance-2 flex flex-col p-space-md">
      <span className="flex items-baseline justify-between gap-space-sm">
        <span className="text-body-lg font-bold text-on-surface">Lembar laporan</span>
        <span className="tabular text-body-md text-on-surface-variant">
          {beres} dari {LEMBAR.length} lengkap
        </span>
      </span>
      <Kemajuan nilai={beres} maks={LEMBAR.length} />
      <ul className="mt-space-xs flex flex-col divide-y divide-outline-variant/40">
        {LEMBAR.map((l) => {
          const wajib = cek.wajib.filter((x) => !x.ok && lembarDari(x) === l.no).length
          const saran = cek.saran.filter((x) => !x.ok && lembarDari(x) === l.no).length
          return (
            <li key={l.slug}>
              <Link to={`/laporan/so/${l.slug}`} className="flex min-h-16 items-center gap-space-sm py-space-sm active:bg-surface-container-low">
                <span className="relative shrink-0">
                  <IkonIlustrasi nama={l.ikon} className="size-12" />
                  {(wajib > 0 || saran > 0) && (
                    <span aria-hidden="true" className={cn('absolute -right-0.5 -top-0.5 size-3.5 rounded-full ring-2 ring-surface-container-lowest', wajib ? 'bg-error' : 'bg-amber-500')} />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-md font-semibold leading-tight text-on-surface">
                                        {l.judul}
                  </span>
                  {wajib > 0 ? (
                    <span className="flex items-center gap-1 text-body-sm font-semibold text-error">
                      <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                      {wajib} data wajib belum diisi
                    </span>
                  ) : saran > 0 ? (
                    <span className="flex items-center gap-1 text-body-sm font-semibold text-amber-900">
                      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                      {saran} data disarankan belum diisi
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-body-sm text-on-tertiary-fixed-variant">
                      <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
                      Lengkap
                    </span>
                  )}
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
              </Link>
            </li>
          )
        })}
      </ul>
    </GlassCard>
  )
}

/** Satu kelompok isian (mis. satu tangki/nozzle/produk): judul, lalu isian tersusun ke bawah. */
function Kelompok({ judul, kanan, children }: { judul: string; kanan?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-space-sm border-b border-outline-variant/50 pb-space-lg pt-space-xs last:border-0 last:pb-0">
      <span className="flex items-center justify-between gap-space-sm">
        <span className="text-body-lg font-bold text-on-surface">{judul}</span>
        {kanan}
      </span>
      {children}
    </section>
  )
}

/** Sub-judul kecil di dalam kelompok. */
const SubJudul = ({ children }: { children: ReactNode }) => <span className="pt-space-xs text-body-md font-semibold text-on-surface-variant">{children}</span>

/** Kotak hasil hitungan di akhir kelompok. */
const Hasil = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-1.5 rounded-md bg-surface-container-low p-space-sm">{children}</div>

/** Dua isian berpasangan (cm & liter, awal & akhir) bersebelahan. */
const Pasang = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-space-sm">{children}</div>

function Nilai({ k, v, tebal, merah }: { k: string; v: string; tebal?: boolean; merah?: boolean }) {
  return (
    <span className="flex justify-between gap-space-sm text-body-md">
      <span className="text-on-surface-variant">{k}</span>
      <span className={cn('tabular text-right text-on-surface', tebal && 'font-bold', merah && 'font-bold text-error')}>{v}</span>
    </span>
  )
}

type CekSo = ReturnType<typeof cekSo>

/** Satu baris daftar periksa: hijau = lengkap, merah = wajib kosong, kuning = disarankan. */
function BarisCek({ x, wajib, keBagian }: { x: ItemCek; wajib: boolean; keBagian: (no: BagianSo) => void }) {
  const [semua, setSemua] = useState(false)
  const Ikon = x.ok ? CircleCheck : wajib ? CircleAlert : TriangleAlert
  const tampil = semua ? x.kurang : x.kurang.slice(0, 4)
  const aksi = 'inline-flex min-h-11 shrink-0 items-center gap-0.5 text-body-md font-semibold text-primary'
  return (
    <li className="flex items-start gap-space-sm py-space-sm">
      <Ikon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', x.ok ? 'text-tertiary' : wajib ? 'text-error' : 'text-amber-900')} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-md font-semibold text-on-surface">{x.judul}</span>
        <span className="text-body-sm text-on-surface-variant">
          {x.detail} · untuk {x.untuk}
        </span>
        {!x.ok && x.kurang.length > 0 && (
          <span className="flex flex-wrap gap-1 pt-1">
            {tampil.map((k) => (
              <span key={k} className={cn('tabular rounded-md px-1.5 py-0.5 text-xs font-semibold', wajib ? 'bg-error-container text-on-error-container' : 'bg-amber-100 text-amber-900')}>
                {k}
              </span>
            ))}
            {x.kurang.length > 4 && (
              <button type="button" onClick={() => setSemua(!semua)} className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-primary">
                {semua ? 'Ringkas' : `+${x.kurang.length - 4} lainnya`}
              </button>
            )}
          </span>
        )}
      </span>
      {!x.ok && x.to && (
        <Link to={x.to} className={aksi}>
          Isi <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      )}
      {!x.ok && !x.to && x.bagian && (
        <button type="button" onClick={() => keBagian(x.bagian!)} className={aksi}>
          Isi <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      )}
    </li>
  )
}

/**
 * Generate Laporan SO 1 klik: periode tarikan (tgl 1 s.d. akhir bulan), rangkuman angka BA, daftar data
 * wajib yang masih kosong (menahan generate) dan yang disarankan, lalu unduh PDF / Excel format SO.
 */
function PanelGenerate({
  bulan,
  setBulan,
  cek,
  otomatis,
  jamSo,
  busy,
  bolehDraf,
  keBagian,
  generate,
  error,
  sisip,
}: {
  sisip?: ReactNode
  bulan: string
  setBulan: (b: string) => void
  cek: CekSo
  otomatis: string[]
  jamSo: string
  busy: string | null
  bolehDraf: boolean
  keBagian: (no: BagianSo) => void
  generate: (jenis: 'excel' | 'pdf', draf?: boolean) => void
  error: string | null
}) {
  const r = cek.rangkuman
  const siap = cek.kurangWajib === 0
  const saranKurang = cek.saran.filter((x) => !x.ok).length
  const tile = (label: string, nilai: string, sub: string, ok: boolean) => (
    <div className="flex min-h-12 items-center justify-between gap-space-sm border-b border-outline-variant/40 py-1 last:border-0">
      <span className="flex min-w-0 flex-col">
        <span className="text-body-md text-on-surface">{label}</span>
        <span className="text-body-sm text-on-surface-variant">{sub}</span>
      </span>
      <span className={cn('tabular shrink-0 text-body-lg font-bold', ok ? 'text-on-surface' : 'text-amber-900')}>{nilai}</span>
    </div>
  )
  const persen = (a: number, b: number) => (b ? `${a} dari ${b}` : '-')
  const semua = [...cek.wajib, ...cek.saran]
  const beres = semua.filter((x) => x.ok)
  const [lihatBeres, setLihatBeres] = useState(false)
  return (
    <>
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
        <PemilihBulan id="so-bulan" label="Periode laporan" value={bulan} onChange={(b) => setBulan(b)} />
        <div className="flex flex-col">
          <span className="flex items-baseline justify-between gap-space-sm">
            <span className={cn('text-headline-md font-bold', siap ? 'text-emerald-900' : 'text-on-surface')}>{siap ? 'Siap diunduh' : `${cek.kurangWajib} data wajib belum lengkap`}</span>
            <span className="tabular shrink-0 text-body-md text-on-surface-variant">
              {beres.length}/{semua.length}
            </span>
          </span>
          <Kemajuan nilai={beres.length} maks={semua.length} />
          <span className="pt-space-xs text-body-sm text-on-surface-variant">
            SO {formatTanggalIso(r.tanggalSo)} {jamSo}
            {r.selesai ? '' : '. Periode masih berjalan.'}
          </span>
        </div>
        <ErrorBox text={error} />
        <div className="grid grid-cols-2 gap-space-sm">
          <Button size="lg" disabled={!siap || busy !== null} onClick={() => generate('pdf')}>
            {busy === 'pdf' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileText aria-hidden="true" />}
            Unduh PDF
          </Button>
          <Button size="lg" variant="glass" className="border-[1.5px] border-primary shadow-none" disabled={!siap || busy !== null} onClick={() => generate('excel')}>
            {busy === 'excel' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileSpreadsheet aria-hidden="true" />}
            Unduh Excel
          </Button>
        </div>
        {!siap && bolehDraf && (
          <div className="flex flex-wrap items-center gap-x-space-md text-body-md text-on-surface-variant">
            <span>Unduh draf:</span>
            <button type="button" disabled={busy !== null} onClick={() => generate('pdf', true)} className="min-h-11 font-semibold text-primary">
              PDF
            </button>
            <button type="button" disabled={busy !== null} onClick={() => generate('excel', true)} className="min-h-11 font-semibold text-primary">
              Excel
            </button>
          </div>
        )}
      </GlassCard>

      {(cek.kurangWajib > 0 || saranKurang > 0) && (
        <GlassCard level={2} className="animate-entrance-2 flex flex-col p-space-md">
          {cek.kurangWajib > 0 && (
            <>
              <span className="text-body-lg font-bold text-on-surface">Wajib dilengkapi</span>
              <ul className="flex flex-col divide-y divide-outline-variant/40">{cek.wajib.filter((x) => !x.ok).map((x) => <BarisCek key={x.key} x={x} wajib keBagian={keBagian} />)}</ul>
            </>
          )}
          {saranKurang > 0 && (
            <>
              <span className={cn('text-body-lg font-bold text-on-surface', cek.kurangWajib > 0 && 'mt-space-md')}>Sebaiknya dilengkapi</span>
              <ul className="flex flex-col divide-y divide-outline-variant/40">{cek.saran.filter((x) => !x.ok).map((x) => <BarisCek key={x.key} x={x} wajib={false} keBagian={keBagian} />)}</ul>
            </>
          )}
          {beres.length > 0 && (
            <button type="button" aria-expanded={lihatBeres} onClick={() => setLihatBeres(!lihatBeres)} className="flex min-h-12 items-center gap-1 border-t border-outline-variant/40 text-body-md font-semibold text-primary">
              {lihatBeres ? 'Sembunyikan' : 'Lihat'} {beres.length} data yang sudah lengkap
              <ChevronDown aria-hidden="true" className={cn('size-5 transition-transform', lihatBeres && 'rotate-180')} />
            </button>
          )}
          {lihatBeres && <ul className="flex flex-col divide-y divide-outline-variant/40">{beres.map((x) => <BarisCek key={x.key} x={x} wajib keBagian={keBagian} />)}</ul>}
        </GlassCard>
      )}

      {sisip}

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <span className="text-body-lg font-bold text-on-surface">Losses per produk</span>
        <ul className="flex flex-col divide-y divide-outline-variant/40">
          {r.arus.map((a, i) => (
            <li key={a.produk} className="flex flex-col gap-1 py-space-sm">
              <span className="flex items-baseline justify-between gap-space-sm">
                <span className="flex items-center gap-2 text-body-md font-bold text-on-surface">
                  <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: warnaProduk(a.produk, i) }} />
                  {a.produk}
                </span>
                <span className={cn('tabular text-body-lg font-bold', (a.g ?? 0) < 0 ? 'text-error' : 'text-on-surface')}>{a.g === null ? 'Belum lengkap' : `${fmt(a.g, 0)} L (${fmt(a.h)}%)`}</span>
              </span>
              <span className="tabular grid grid-cols-2 gap-x-space-md text-body-sm text-on-surface-variant">
                {(
                  [
                    ['Stok awal', a.a],
                    ['Penerimaan', a.b],
                    ['Penjualan', a.d],
                    ['Stok akhir', a.f],
                  ] as const
                ).map(([k, v]) => (
                  <span key={k} className="flex justify-between gap-2">
                    {k}
                    <span className="text-on-surface">{fmt(v, 0)}</span>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <span className="text-body-lg font-bold text-on-surface">Sumber data</span>
        <div className="flex flex-col">
          {tile('Totalizer', persen(r.shift.totalizer, r.shift.total), 'shift awal dan akhir', r.shift.totalizer === r.shift.total)}
          {tile('Stok awal', persen(r.shift.stok, r.shift.total), 'shift', r.shift.stok === r.shift.total)}
          {tile('Closing', persen(r.shift.closing, r.shift.total), 'shift', r.shift.closing === r.shift.total)}
          {tile('Penerimaan BBM', String(r.penerimaan.jumlah), `order ${formatLiter(r.penerimaan.order)}`, true)}
          {tile('Pump test', formatLiter(r.pumpTest, 1), 'dikurangkan dari penjualan', true)}
        </div>
        {otomatis.length > 0 && <span className="text-body-sm text-on-surface-variant">Diisi otomatis: {otomatis.join('; ')}.</span>}
      </GlassCard>
    </>
  )
}

/** Report > Laporan Stock Opname: BA Laporan Bulanan SPBU per bulan (isian + tarikan data HERMES), unduh Excel. */
export function LaporanStockOpname() {
  const app = useApp()
  const toast = useToast()
  useSyncOnOpen()
  const [bulan, setBulan] = useState(() => {
    // Sebelum tanggal 10, bawaan bulan lalu (SO dilakukan awal bulan berikutnya).
    const t = todayIso()
    return Number(t.slice(8, 10)) < 10 ? bulanLalu(t.slice(0, 7)) : t.slice(0, 7)
  })
  const lalu = bulanLalu(bulan)
  const so = useCatatan<SoData>('so', `${lalu}-01`, `${bulan}-01`)
  const tot = useCatatan<TotalizerData>('totalizer', `${bulan}-01`, akhirBulan(bulan))
  const closing = useCatatan<ClosingData>('closing', `${bulan}-01`, akhirBulan(bulan))
  const air = useAir(`${bulan}-01`, bulanDepan(bulan))
  const [draft, setDraft] = useState<{ bulan: string; data: SoData } | null>(null)
  const [busy, setBusy] = useState<'simpan' | 'excel' | 'pdf' | null>(null)
  const navigate = useNavigate()
  // /laporan/so = daftar lembar; /laporan/so/<lembar> = isi satu lembar. Satu komponen agar isian draf tidak hilang saat pindah lembar.
  const { '*': sub = '' } = useParams()
  const lembar = LEMBAR.find((l) => l.slug === sub) ?? null
  const aktif = lembar?.no ?? null
  const keBagian = (no: BagianSo) => {
    const l = LEMBAR.find((x) => x.no === no)
    if (l) navigate(`/laporan/so/${l.slug}`)
  }
  const [error, setError] = useState<string | null>(null)
  const bolehUbah = ['abh', 'pengawas', 'admin'].includes(app.role ?? '')
  const guard = useLeaveGuard({ active: !!draft, title: 'Keluar tanpa menyimpan?', detail: 'Isian stock opname yang belum disimpan akan hilang.', izinkan: (p) => p === '/laporan/so' || p.startsWith('/laporan/so/') })

  if (!app.loaded || !so.recs || !tot.recs || !closing.recs || !air.recs) return <Loading />
  const rec = so.recs.find((r) => r.id === bulan)
  const recLalu = so.recs.find((r) => r.id === lalu)?.data ?? null
  const s = app.settings
  const nozzles = s.nozzles ?? []
  const dispensers = s.dispensers ?? []

  // Data efektif: isian tersimpan/draf + nilai otomatis dari SO bulan lalu.
  const dasar: SoData = draft?.bulan === bulan ? draft.data : { ...soKosong(), ...rec?.data, cash: { ...soKosong().cash, ...rec?.data.cash }, ttd: { ...soKosong().ttd, ...rec?.data.ttd } }
  // Isian efektif: tersimpan/draf + tarikan otomatis (SO bulan lalu, water content, closing shift, personil).
  const sumber = { bulan, settings: s, tanks: TANKS, nozzles, lalu: recLalu, totalizer: tot.recs, closing: closing.recs, air: air.recs, daily: app.daily, reports: app.reports }
  const { data } = lengkapiOtomatis(dasar, sumber)
  // Sumber tarikan otomatis yang tersedia (dipakai untuk kolom yang belum diisi).
  const otomatis = lengkapiOtomatis(soKosong(), sumber).otomatis
  const ubah = (patch: Partial<SoData>) => {
    setError(null)
    setDraft({ bulan, data: { ...data, ...patch } })
  }
  const ubahTangki = (id: string, p: Partial<SoTangki>) => ubah({ tangki: { ...data.tangki, [id]: { ...(data.tangki[id] ?? tangkiKosong()), ...p } } })
  const ubahNozzle = (id: string, p: Partial<SoNozzle>) => ubah({ nozzle: { ...data.nozzle, [id]: { ...(data.nozzle[id] ?? nozzleKosong()), ...p } } })
  const ubahArus = (produk: string, p: Partial<SoArus>) => ubah({ arus: { ...data.arus, [produk]: { ...{ stokAwal: '', penerimaan: '', penjualan: '' }, ...data.arus[produk], ...p } } })
  const ubahCash = (k: JenisCash, p: Partial<SoData['cash'][JenisCash]>) => ubah({ cash: { ...data.cash, [k]: { ...kosongCash(), ...data.cash[k], ...p } } })

  const pumpTest = barisPumpTest(app.daily, nozzles).filter((r) => r.tanggal.startsWith(bulan))
  const penerimaan = penerimaanBulan(app.reports, bulan)
  const produk = [...new Set([...TANKS.map((t) => t.produk), ...nozzles.map((n) => n.produk)])]
  const arus = produk.map((p) => hitungArus(p, { tanks: TANKS, data, lalu: recLalu, totalizer: tot.recs!, nozzles, penerimaan, pumpTest }))
  const rekapTera = rekapTeraNozzle(pumpTest)
  const cek = cekSo(data, sumber, pumpTest)

  const tulis = async () => {
    const r: SoRecord = { id: bulan, tanggal: `${bulan}-01`, shift: 0, data, createdAt: rec?.createdAt ?? stamp(), updatedAt: stamp(), createdBy: rec?.createdBy ?? app.session.user?.id ?? null }
    await app.backend.saveCatatan('so', r)
    setDraft(null)
    await so.muat()
  }
  const simpan = async () => {
    setBusy('simpan')
    try {
      await tulis()
      toast(`Stock opname ${labelBulan(bulan)} tersimpan`)
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }
  /** Generate 1 klik: simpan isian (termasuk tarikan otomatis) lalu unduh BA Laporan Bulanan. */
  const generate = async (jenis: 'excel' | 'pdf', drafSaja = false) => {
    setBusy(jenis)
    setError(null)
    try {
      await ekspor(`Membuat ${jenis === 'pdf' ? 'PDF' : 'Excel'} BA Laporan Bulanan`, async (lapor) => {
        if (bolehUbah && !drafSaja) {
          lapor(6, 'Menyimpan isian stock opname')
          await tulis()
        }
        lapor(15, 'Memuat modul laporan')
        const { soXlsx, soPdf } = await import('@/lib/report/so-xlsx')
        const x = { bulan, settings: s, data, lalu: recLalu, tanks: TANKS, nozzles, dispensers, totalizer: tot.recs!, reports: app.reports, pumpTest }
        await tahap(lapor, 30, 'Menghitung stok, penjualan & losses')
        const blob = jenis === 'pdf' ? await soPdf(x) : await soXlsx(x)
        lapor(95, 'Menyimpan file')
        downloadBlob(blob, `${drafSaja ? 'DRAF ' : ''}BA Laporan Bulanan ${s.namaSpbu || 'SPBU'} ${labelBulan(bulan)}.${jenis === 'pdf' ? 'pdf' : 'xlsx'}`)
      })
      if (!drafSaja) kirimKeDrive(app, `so:${bulan}`)
      toast(`Laporan SO ${labelBulan(bulan)} ${jenis === 'pdf' ? 'PDF' : 'Excel'} terunduh`)
    } catch (e) {
      if (dibatalkan(e)) return
      setError(`Gagal membuat laporan: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  const angkaInput = (id: string, label: string, value: string, onChange: (v: string) => void, o: { suffix?: string; placeholder?: string; opsional?: boolean } = {}) => (
    <Tanya label={label} htmlFor={id} opsional={o.opsional}>
      {o.suffix === 'cm' ? (
        <Input id={id} numeric inputMode="decimal" suffix="cm" placeholder={o.placeholder} disabled={!bolehUbah} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <InputLiter id={id} suffix={o.suffix} placeholder={o.placeholder} disabled={!bolehUbah} value={value.includes('.') ? literDariSimpan(value) : value} onChange={onChange} />
      )}
    </Tanya>
  )
  /** Isian angka satu baris (label kiri, kotak kanan) untuk daftar panjang: pecahan uang, EDC, jabatan. */
  const barisAngka = (id: string, label: string, value: string, onChange: (v: string) => void, satuan?: string) => (
    <div key={id} className="flex min-h-12 items-center gap-space-sm border-b border-outline-variant/40 py-1 last:border-0">
      <label htmlFor={id} className="min-w-0 flex-1 text-body-md text-on-surface">
        {label}
      </label>
      <InputLiter id={id} suffix={satuan} disabled={!bolehUbah} value={value.includes('.') ? literDariSimpan(value) : value} onChange={onChange} className="w-40" />
    </div>
  )

  const tombolSimpan = bolehUbah && (
    <BilahAksi>
      <Button size="lg" disabled={busy !== null || (!draft && !!rec)} className={cn(!draft && !!rec && 'bg-surface-container-high text-on-surface shadow-none disabled:opacity-100')} onClick={() => void simpan()}>
        {busy === 'simpan' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : draft || !rec ? <Save aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
        {busy === 'simpan' ? 'Menyimpan…' : draft || !rec ? 'Simpan' : 'Semua tersimpan'}
      </Button>
    </BilahAksi>
  )
  if (sub && !lembar) return <Navigate to="/laporan/so" replace />
  const berikut = lembar ? (LEMBAR[LEMBAR.indexOf(lembar) + 1] ?? null) : null

  if (!lembar)
    return (
      <div className="flex flex-col gap-space-md">
        <PanelGenerate
          bulan={bulan}
          setBulan={(b) => (setDraft(null), setBulan(b))}
          cek={cek}
          otomatis={otomatis}
          jamSo={data.jamSo}
          busy={busy}
          bolehDraf={app.canManage || app.role === 'admin'}
          keBagian={keBagian}
          generate={(j, d) => void generate(j, d)}
          error={error}
          sisip={
            <>
              <DaftarLembar cek={cek} />
              <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-body-lg font-bold text-on-surface">Tanggal & jam SO</span>
                  {rec ? <Pill tone="success">Tersimpan</Pill> : <Pill>Belum disimpan</Pill>}
                </span>
                <Pasang>
                  <Tanya label="Tanggal SO" htmlFor="so-tgl">
                    <Input id="so-tgl" type="date" disabled={!bolehUbah} value={data.tanggalSo} onChange={(e) => ubah({ tanggalSo: e.target.value })} />
                  </Tanya>
                  <Tanya label="Jam SO" htmlFor="so-jam">
                    <Input id="so-jam" type="time" disabled={!bolehUbah} value={data.jamSo} onChange={(e) => ubah({ jamSo: e.target.value })} />
                  </Tanya>
                </Pasang>
                {!bolehUbah && <span className="text-body-sm text-on-surface-variant">Hanya dapat dilihat.</span>}
              </GlassCard>
            </>
          }
        />
        {draft && tombolSimpan}
        {guard.dialog}
      </div>
    )

  return (
    <div className="flex flex-col gap-space-md">
      <div className="animate-entrance-1 flex items-center gap-space-sm px-space-xs">
        <IkonIlustrasi nama={lembar.ikon} className="size-14" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm text-on-surface-variant">
            Lembar {lembar.no} dari {LEMBAR.length} · SO {labelBulan(bulan)}
          </span>
          <span className="text-headline-md font-bold leading-tight text-on-surface">{lembar.judul}</span>
        </span>
      </div>
      <Link to="/laporan/so" className="flex min-h-11 items-center gap-1 self-start rounded-full px-space-xs text-body-sm font-semibold text-primary">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Semua lembar
      </Link>
      {!bolehUbah && <span className="px-space-xs text-body-sm font-semibold text-on-surface-variant">Hanya dapat dilihat. Isian diisi ABH, pengawas, atau admin.</span>}

      <Bagian no={1} aktif={aktif} judul="Stock Opname Tangki & Meter Listrik" ringkas={`${TANKS.length} tangki`}>
        {TANKS.map((t) => {
          const x = data.tangki[t.id] ?? tangkiKosong()
          const h = hitungTangki(x)
          return (
            <Kelompok key={t.id} judul={t.label.includes(t.produk) ? t.label : `${t.label} · ${t.produk}`} kanan={h.konsisten !== null && <Pill tone={h.konsisten ? 'success' : 'error'}>{h.konsisten ? 'Konsisten' : 'Tidak konsisten'}</Pill>}>
              <SubJudul>Saat SO</SubJudul>
              {angkaInput(`so-air-${t.id}`, 'Tinggi air', x.airCm, (v) => ubahTangki(t.id, { airCm: v }), { suffix: 'cm' })}
              <Pasang>
                {angkaInput(`so-dip-${t.id}`, 'Dipping', x.dipCm, (v) => ubahTangki(t.id, { dipCm: v, dipL: literDariCm(t, v) || x.dipL }), { suffix: 'cm' })}
                {angkaInput(`so-dipl-${t.id}`, 'Volume dipping', x.dipL, (v) => ubahTangki(t.id, { dipL: v }), { suffix: 'L' })}
              </Pasang>
              <Pasang>
                {angkaInput(`so-atg-${t.id}`, 'ATG', x.atgCm, (v) => ubahTangki(t.id, { atgCm: v, atgL: literDariCm(t, v) || x.atgL }), { suffix: 'cm' })}
                {angkaInput(`so-atgl-${t.id}`, 'Volume ATG', x.atgL, (v) => ubahTangki(t.id, { atgL: v }), { suffix: 'L' })}
              </Pasang>
              <SubJudul>SO bulan lalu</SubJudul>
              <Pasang>
                {angkaInput(`so-ld-${t.id}`, 'Dipping', x.laluDipCm, (v) => ubahTangki(t.id, { laluDipCm: v }), { suffix: 'cm' })}
                {angkaInput(`so-la-${t.id}`, 'ATG', x.laluAtgCm, (v) => ubahTangki(t.id, { laluAtgCm: v }), { suffix: 'cm' })}
              </Pasang>
              <Hasil>
                <Nilai k="Selisih dipping − ATG" v={`${fmt(h.selisih)} cm`} />
                <Nilai k="Konsistensi (maks. 2,5 cm)" v={`${fmt(h.konsistensiCm)} cm`} merah={h.konsisten === false} />
                <Nilai k="Volume SO dipakai" v={h.volume === null ? '-' : formatLiter(h.volume)} tebal />
              </Hasil>
            </Kelompok>
          )
        })}
        <Kelompok judul="Meter listrik">
          <Pasang>
            {angkaInput('so-la', 'Awal bulan', data.listrikAwal, (v) => ubah({ listrikAwal: v }), { suffix: 'kWh' })}
            {angkaInput('so-lb', 'Akhir bulan', data.listrikAkhir, (v) => ubah({ listrikAkhir: v }), { suffix: 'kWh' })}
          </Pasang>
          <Hasil>
            <Nilai k="Pemakaian" v={(() => { const a = parseAngka(data.listrikAwal); const b = parseAngka(data.listrikAkhir); return a !== null && b !== null ? `${formatNumber(b - a, 2)} kWh` : '-' })()} tebal />
          </Hasil>
        </Kelompok>
        <Tanya label="Catatan ATG" opsional htmlFor="so-catatg" hint="Mis. ATG rusak atau belum adjusting.">
          <Input id="so-catatg" disabled={!bolehUbah} value={data.catatanAtg} onChange={(e) => ubah({ catatanAtg: e.target.value })} />
        </Tanya>
      </Bagian>

      <Bagian no={2} aktif={aktif} judul="Totalisator" ringkas={`${nozzles.length} nozzle · angka digital otomatis dari Totalizer`}>
        {nozzles.map((nz) => {
          const x = data.nozzle[nz.id] ?? nozzleKosong()
          const h = hitungNozzle(nz, x, tot.recs!)
          return (
            <Kelompok key={nz.id} judul={`Nozzle ${nz.nama} · ${nz.produk}`} kanan={<span className="text-body-sm text-on-surface-variant">{dispensers.find((d) => d.id === nz.dispenserId)?.nama ?? ''}</span>}>
              <Tanya label="Keterangan" opsional htmlFor={`so-k-${nz.id}`}>
                <Input id={`so-k-${nz.id}`} disabled={!bolehUbah} placeholder="R2 / R4" value={x.keterangan} onChange={(e) => ubahNozzle(nz.id, { keterangan: e.target.value })} />
              </Tanya>
              <SubJudul>Manual (mekanik)</SubJudul>
              <Pasang>
                {angkaInput(`so-ma-${nz.id}`, 'Awal', x.manualAwal, (v) => ubahNozzle(nz.id, { manualAwal: v }))}
                {angkaInput(`so-mb-${nz.id}`, 'Akhir', x.manualAkhir, (v) => ubahNozzle(nz.id, { manualAkhir: v }))}
              </Pasang>
              <SubJudul>Digital{h.otomatis ? ' · otomatis' : ''}</SubJudul>
              <Pasang>
                {angkaInput(`so-da-${nz.id}`, 'Awal', x.digitalAwal, (v) => ubahNozzle(nz.id, { digitalAwal: v }), { placeholder: fmt(h.dAwal) })}
                {angkaInput(`so-db-${nz.id}`, 'Akhir', x.digitalAkhir, (v) => ubahNozzle(nz.id, { digitalAkhir: v }), { placeholder: fmt(h.dAkhir) })}
              </Pasang>
              <Hasil>
                <Nilai k="Sales manual" v={fmt(h.manual)} />
                <Nilai k="Sales digital" v={fmt(h.digital)} />
                <Nilai k="Selisih digital − manual" v={fmt(h.selisih)} tebal />
              </Hasil>
            </Kelompok>
          )
        })}
        {!nozzles.length && <span className="text-body-sm text-on-surface-variant">Database nozzle belum diisi.</span>}
        <Tanya label="Catatan totalisator" opsional htmlFor="so-cattot">
          <Input id="so-cattot" disabled={!bolehUbah} value={data.catatanTotalisator} onChange={(e) => ubah({ catatanTotalisator: e.target.value })} />
        </Tanya>
      </Bagian>

      <Bagian no={3} aktif={aktif} judul="Arus Minyak" ringkas="Kosongkan isian untuk memakai angka otomatis (abu-abu).">
        {arus.map((a) => (
          <Kelompok key={a.produk} judul={a.produk} kanan={a.h !== null && <span className={cn('tabular text-body-md font-bold', a.h < 0 ? 'text-error' : 'text-on-surface')}>{formatNumber(a.h, 2)}%</span>}>
            {angkaInput(`so-aa-${a.produk}`, 'Stok awal', data.arus[a.produk]?.stokAwal ?? '', (v) => ubahArus(a.produk, { stokAwal: v }), { placeholder: fmt(a.otomatisA ? a.a : null, 0), suffix: 'L' })}
            {angkaInput(`so-ab-${a.produk}`, 'Penerimaan', data.arus[a.produk]?.penerimaan ?? '', (v) => ubahArus(a.produk, { penerimaan: v }), { placeholder: fmt(a.otomatisB ? a.b : null, 0), suffix: 'L' })}
            {angkaInput(`so-ad-${a.produk}`, 'Penjualan bersih', data.arus[a.produk]?.penjualan ?? '', (v) => ubahArus(a.produk, { penjualan: v }), { placeholder: fmt(a.otomatisD ? a.d : null, 0), suffix: 'L' })}
            <Hasil>
              <Nilai k="Stok awal + penerimaan" v={fmt(a.c)} />
              <Nilai k="Pump test / tera" v={formatNumber(a.tera, 1)} />
              <Nilai k="Stok akhir teoritis" v={fmt(a.e)} />
              <Nilai k="Stok akhir real" v={fmt(a.f)} />
              <Nilai k="Losses" v={a.g === null ? '-' : `${fmt(a.g)} (${a.h === null ? '-' : `${formatNumber(a.h, 2)}%`})`} tebal merah={(a.g ?? 0) < 0} />
            </Hasil>
          </Kelompok>
        ))}
      </Bagian>

      <Bagian no={4} aktif={aktif} judul="Penerimaan BBM & BBK" ringkas={`${penerimaan.length} penerimaan, otomatis dari Input Bongkaran`}>
        {penerimaan.map(({ r, order, real }) => (
          <Kelompok key={r.id} judul={`${formatTanggalIso(r.tanggal)} · ${r.produk}`} kanan={<span className="tabular text-body-sm text-on-surface-variant">{r.nopol}</span>}>
            <Hasil>
              <Nilai k="No. SO / LO" v={`${r.noSO || '-'} / ${r.noLOs.join(', ') || '-'}`} />
              <Nilai k="Order" v={formatLiter(order)} />
              <Nilai k="Diterima" v={real === null ? '-' : formatLiter(real, 2)} />
              <Nilai k="Losses" v={real === null ? '-' : formatNumber(real - order, 2)} tebal merah={real !== null && real - order < 0} />
            </Hasil>
          </Kelompok>
        ))}
        {!penerimaan.length && <span className="text-body-sm text-on-surface-variant">Belum ada penerimaan bulan ini.</span>}
      </Bagian>

      <Bagian no={5} aktif={aktif} judul="Rekap Tera Nozzle" ringkas={`${formatLiter(pumpTest.reduce((n, r) => n + r.liter, 0), 1)} pump test bulan ini, otomatis dari Kualitas Harian & Uji Takaran`}>
        {rekapTera.length > 0 && (
          <Hasil>
            {rekapTera.map((x) => (
              <Nilai key={`${x.nozzle}|${x.produk}`} k={`${x.nozzle ? `Nozzle ${x.nozzle}` : 'Nozzle -'} · ${x.produk} · ${x.perHari.size} hari`} v={formatLiter(x.total, 1)} />
            ))}
          </Hasil>
        )}
        {!rekapTera.length && <span className="text-body-sm text-on-surface-variant">Belum ada pump test bulan ini.</span>}
      </Bagian>

      {CASH_SO.map((c, i) => {
        const x = data.cash[c.key] ?? kosongCash()
        const h = hitungCashSo(x, c.key)
        return (
          <Bagian key={c.key} no={6 + i} aktif={aktif} judul={c.judul.replace('Berita Acara ', '')}>
            <Tanya label="Tanggal transaksi" htmlFor={`so-ct-${c.key}`}>
              <Input id={`so-ct-${c.key}`} type="date" disabled={!bolehUbah} value={x.tanggal} onChange={(e) => ubahCash(c.key, { tanggal: e.target.value })} />
            </Tanya>
            {angkaInput(`so-cj-${c.key}`, c.key === 'petty' ? 'Saldo per book' : 'Transaksi penjualan', x.penjualan, (v) => ubahCash(c.key, { penjualan: v }), { suffix: 'Rp' })}
            {c.key === 'bbm' && (
              <Kelompok judul="Non tunai">
                <div className="flex flex-col">{NON_TUNAI_SO.map((k) => barisAngka(`so-cn-${c.key}-${k}`, k, x.nonTunai[k] ?? '', (v) => ubahCash(c.key, { nonTunai: { ...x.nonTunai, [k]: v } }), 'Rp'))}</div>
              </Kelompok>
            )}
            {c.key !== 'bbm' && c.key !== 'petty' && angkaInput(`so-cn-${c.key}`, 'Non tunai', x.nonTunai.non_tunai ?? '', (v) => ubahCash(c.key, { nonTunai: { ...x.nonTunai, non_tunai: v } }), { suffix: 'Rp' })}
            <Kelompok judul="Hitung uang fisik" kanan={<span className="text-body-sm text-on-surface-variant">lembar / keping</span>}>
              <div className="flex flex-col">{PECAHAN.map(([k, l, , t]) => barisAngka(`so-cp-${c.key}-${k}`, `Rp ${l}${t === 'l' ? ' (logam)' : ''}`, x.pecahan[k] ?? '', (v) => ubahCash(c.key, { pecahan: { ...x.pecahan, [k]: v } })))}</div>
            </Kelompok>
            <Hasil>
              {c.key !== 'petty' && <Nilai k="Penjualan tunai seharusnya" v={rp(h.seharusnya)} />}
              <Nilai k="Uang fisik" v={rp(h.fisik)} tebal />
              <Nilai k="Selisih" v={rp(h.selisih)} tebal merah={h.selisih < 0} />
              <span className="text-body-sm italic text-on-surface-variant">{terbilang(h.fisik)}</span>
            </Hasil>
          </Bagian>
        )
      })}

      <Bagian no={10} aktif={aktif} judul="Justifikasi Sales, Losses & Pertamina Way">
        {(
          [
            ['justifikasiSales', 'Sales naik / turun karena apa?'],
            ['justifikasiLosses', 'Losses dan tindakannya'],
            ['justifikasiPw', 'Pertamina Way'],
          ] as const
        ).map(([k, l]) => (
          <Tanya key={k} label={l} htmlFor={`so-${k}`}>
            <Textarea id={`so-${k}`} className="min-h-[88px]" disabled={!bolehUbah} value={data[k]} onChange={(e) => ubah({ [k]: e.target.value })} />
          </Tanya>
        ))}
      </Bagian>

      <Bagian no={11} aktif={aktif} judul="Update Pekerja SPBU" ringkas={`Total ${JABATAN_SO.reduce((n, j) => n + (parseAngka(data.pekerja[j] ?? '') ?? 0), 0)} orang`}>
        <div className="flex flex-col">{JABATAN_SO.map((j) => barisAngka(`so-pk-${j}`, j, data.pekerja[j] ?? '', (v) => ubah({ pekerja: { ...data.pekerja, [j]: v } }), 'orang'))}</div>
      </Bagian>

      <Bagian no={12} aktif={aktif} judul="Penanda Tangan BA" ringkas="Nama yang tercetak di semua lembar BA">
        {(
          [
            ['pengawas', 'Pengawas BBM'],
            ['admin', 'Administrasi'],
            ['abh', 'ABH'],
            ['kasir', 'Kasir (cash opname)'],
          ] as const
        ).map(([k, l]) => (
          <Tanya key={k} label={l} htmlFor={`so-ttd-${k}`}>
            <Input id={`so-ttd-${k}`} autoComplete="name" disabled={!bolehUbah} value={data.ttd[k]} onChange={(e) => ubah({ ttd: { ...data.ttd, [k]: e.target.value } })} />
          </Tanya>
        ))}
      </Bagian>

      <ErrorBox text={error} />
      <Link to={berikut ? `/laporan/so/${berikut.slug}` : '/laporan/so'} className="flex min-h-14 items-center justify-between gap-space-sm rounded-md border-[1.5px] border-outline-variant bg-surface-container-lowest px-space-md text-body-md font-semibold text-primary">
        <span className="flex min-w-0 flex-col">
          <span className="text-body-sm font-normal text-on-surface-variant">{berikut ? 'Lembar berikutnya' : 'Semua lembar sudah dilihat'}</span>
          <span className="truncate">{berikut ? berikut.judul : 'Periksa dan unduh laporan'}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
      {tombolSimpan}
      {guard.dialog}
    </div>
  )
}
