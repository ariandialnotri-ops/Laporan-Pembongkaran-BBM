import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Beaker, ChartPie, CircleCheck, ClipboardCheck, Columns3, Droplet, FileDown, FireExtinguisher, Fuel, Gauge, LoaderCircle, Ruler, ShieldAlert, Sparkles, Truck, TriangleAlert, UserRound, Users, type LucideIcon } from 'lucide-react'
import { Loading } from '@/components/bongkaran/load-state'
import { TrendChart, warnaProduk } from '@/components/dashboard/charts'
import { kodeProduk } from '@/lib/warna-produk'
import { useKpiHsse, useKpiOperation, type HasilKpi } from '@/components/dashboard/kpi-highlight'
import { labelPeriode, periodeDari, PilihPeriode, titikPeriode, type PeriodeDashboard } from '@/components/dashboard/periode'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { BATAS_DISCHARGE_PCT, daftarAnomali, KATEGORI_ANOMALI, kunciAnomali, kualitasPerProduk, statusApar, stopPerProduk, trenDischarge, type Anomali, type KategoriAnomali, type KualitasProduk, type StatusAparUnit } from '@/lib/anomali'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { ekspor } from '@/lib/ekspor'
import type { StatusKpi } from '@/lib/kpi'
import { grupLoss, ringkasLoss, tripLoss } from '@/lib/losses'
import { formKategori } from '@/lib/ops'
import { labelMenit } from '@/lib/insiden'
import { useOps } from '@/lib/use-ops'
import { useCatatan } from '@/lib/use-catatan'
import { bolehKirimTemuan, STATUS_TEMUAN, type TemuanData, type TemuanRecord } from '@/lib/temuan'
import { profilSpbu, rincianManPower, type ProfilSpbu } from '@/lib/profil-spbu'
import { cn } from '@/lib/utils'

const IKON: Record<KategoriAnomali, LucideIcon> = { Kualitas: Beaker, Kuantitas: Ruler, HSSE: ShieldAlert, Losses: Truck, Operation: ClipboardCheck }
const labelKat = (k: KategoriAnomali) => KATEGORI_ANOMALI.find((x) => x.key === k)?.label ?? k
const fmtD = (n: number | null | undefined) => (n === null || n === undefined ? '-' : n.toLocaleString('id-ID', { minimumFractionDigits: 4, maximumFractionDigits: 4 }))
const bertanda = (n: number, d = 0, sat = '') => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })}${sat}`

async function logoPng() {
  try {
    const b = await (await fetch('/hermes-icon-256.png')).blob()
    return await new Promise<string>((ok, gagal) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.onerror = gagal
      r.readAsDataURL(b)
    })
  } catch {
    return undefined
  }
}

/**
 * Menu Executive Summary: ringkasan seluruh dashboard untuk periode terpilih — kualitas per produk & uji tera per
 * nozzle, status APAR/APAB, tren discharge loss, temuan per kategori — dan unduhan PDF.
 */
export function ExecutiveSummary() {
  const app = useApp()
  const toast = useToast()
  const [periode, setPeriode] = useState<PeriodeDashboard>(() => periodeDari('bulan'))
  const [kategori, setKategori] = useState<KategoriAnomali | 'semua'>('semua')
  const [busy, setBusy] = useState(false)
  const op = useKpiOperation(periode)
  const hsse = useKpiHsse(periode)
  const { recs: ops } = useOps(periode.dari, periode.sampai)
  const { recs: temuan } = useCatatan<TemuanData>('temuan', '2020-01-01', '2999-12-31')
  const terkirim = useMemo(() => (bolehKirimTemuan(app.role) && temuan ? new Map(temuan.filter((t) => t.data.sumber).map((t) => [t.data.sumber, t])) : null), [app.role, temuan])
  const hariIni = todayIso()

  const dasar = useMemo(
    () => ({ dari: periode.dari, sampai: periode.sampai, hariIni, daily: app.daily, reports: app.reports, rules: app.rules, settings: app.settings }),
    [periode.dari, periode.sampai, hariIni, app.daily, app.reports, app.rules, app.settings],
  )
  const anomali = useMemo<Anomali[]>(
    () => (app.loaded ? daftarAnomali({ ...dasar, ops, formRawat: formKategori(app.role, app.settings, 'rawat'), formHk: formKategori(app.role, app.settings, 'hk') }) : []),
    [app.loaded, dasar, ops, app.role, app.settings],
  )
  const produk = useMemo(() => (app.loaded ? kualitasPerProduk(dasar) : []), [app.loaded, dasar])
  const apar = useMemo(() => (app.loaded ? statusApar(dasar) : []), [app.loaded, dasar])
  const stop = useMemo(() => (app.loaded ? stopPerProduk(dasar) : []), [app.loaded, dasar])
  const tren = useMemo(() => trenDischarge(app.reports, titikPeriode(periode)), [app.reports, periode])
  const profil = useMemo(
    () => profilSpbu({ settings: app.settings, tanks: app.tanks, reports: app.reports, dari: periode.dari, sampai: periode.sampai, hariIni }),
    [app.settings, app.tanks, app.reports, periode.dari, periode.sampai, hariIni],
  )
  const volume = useMemo(() => {
    const xs = app.reports.filter((r) => r.status !== 'draft' && r.tanggal >= periode.dari && r.tanggal <= periode.sampai)
    const m = new Map<string, { volume: number; n: number }>()
    for (const r of xs) {
      const v = r.terimaAktual ?? r.volumeDO ?? 0
      const x = m.get(r.produk || '-') ?? { volume: 0, n: 0 }
      m.set(r.produk || '-', { volume: x.volume + v, n: x.n + 1 })
    }
    const produk = [...m.entries()].map(([produk, x]) => ({ produk, volume: Math.round(x.volume), n: x.n })).sort((a, b) => b.volume - a.volume)
    return { total: Math.round([...m.values()].reduce((n, x) => n + x.volume, 0)), produk }
  }, [app.reports, periode])

  if (!app.loaded) return <Loading />

  const semuaKpi = [op, hsse].flatMap((h) => h.kini ?? [])
  const hitung = (st: StatusKpi) => semuaKpi.filter((k) => k.status === st).length
  const dinilai = semuaKpi.filter((k) => k.status !== 'kosong').length
  const skor = dinilai ? Math.round((hitung('ok') / dinilai) * 100) : null
  const siap = !!op.kini && !!hsse.kini
  const tampil = (k: KategoriAnomali) => kategori === 'semua' || kategori === k

  const unduh = async () => {
    setBusy(true)
    try {
      await ekspor('Membuat Executive Summary', async (lapor) => {
        lapor(6, 'Mengumpulkan data')
        const dalam = (t: string) => t >= periode.dari && t <= periode.sampai
        const selesai = app.reports.filter((r) => r.status !== 'draft' && dalam(r.tanggal))
        const vol = (r: (typeof selesai)[number]) => r.terimaAktual ?? r.volumeDO ?? 0
        const losses = (['transport', 'discharge'] as const).map((jenis) => {
          const { trips } = tripLoss(app.reports, (r) => dalam(r.tanggal), jenis)
          const ring = ringkasLoss(trips)
          return { judul: jenis === 'transport' ? 'Transport loss' : 'Discharge loss', total: ring.total, pct: ring.pct, n: ring.n, nLoss: ring.nLoss, top: grupLoss(trips, 'supir').filter((g) => g.total < 0).slice(0, 10) }
        })
        const { buatRingkasanEksekutif } = await import('@/lib/report/ringkasan-eksekutif')
        const spbu = app.settings.namaSpbu || 'SPBU'
        await buatRingkasanEksekutif(
          {
            spbu,
            periode: `${labelPeriode(periode)} (${formatTanggalIso(periode.dari)} – ${formatTanggalIso(periode.sampai)})`,
            dibuat: new Date(),
            logo: await logoPng(),
            bongkar: {
              jumlah: selesai.length,
              volume: selesai.reduce((a, r) => a + vol(r), 0),
              anomali: selesai.filter((r) => r.status === 'anomali').length,
              produk: volume.produk,
            },
            modul: kelompokKpi(op, hsse),
            losses,
            anomali,
            produk,
            apar,
            tren,
            stop,
            profil,
          },
          `Executive_Summary_${spbu.replace(/[^a-zA-Z0-9]+/g, '_')}_${periode.dari}_${periode.sampai}.pdf`,
          lapor,
        )
      })
    } catch (e) {
      toast(`Gagal membuat Executive Summary: ${e instanceof Error ? e.message : String(e)}`, TriangleAlert)
    } finally {
      setBusy(false)
    }
  }

  const daftar = (k: KategoriAnomali, sub?: string[]) => <DaftarAnomali isi={anomali.filter((a) => a.kategori === k && (!sub || sub.includes(a.sub)))} terkirim={terkirim} />

  return (
    <div className="flex flex-col gap-space-md">
      {/* Header glassmorph */}
      <section className="relative -mx-margin -mt-space-md overflow-hidden rounded-b-[32px] bg-gradient-to-br from-[#07215c] via-[#0b3c99] to-[#1f6ad8] px-margin pb-space-lg pt-space-md text-white lg:mx-0 lg:mt-0 lg:rounded-3xl">
        <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-[#1e88ff] opacity-60 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-10 size-56 rounded-full bg-[#7ed321] opacity-30 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 size-56 rounded-full bg-[#ff3b3b] opacity-25 blur-3xl" />
        <div className="relative flex flex-col gap-space-md rounded-[24px] bg-white/10 p-space-md shadow-[0_20px_40px_-20px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/25 backdrop-blur-xl">
          <div className="flex items-center gap-space-sm">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-md">
              <img src="/hermes-mark.svg" alt="" className="size-9" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-xs font-semibold tracking-wide text-[#b8f07a]">Executive Summary</span>
              <span className="truncate text-headline-md font-bold leading-tight">{app.settings.namaSpbu || 'SPBU'}</span>
            </span>
          </div>
          <div className="grid grid-cols-3 gap-space-xs">
            <KacaAngka label="Skor KPI" nilai={skor === null ? '-' : `${skor}%`} sub={`${hitung('ok')} dari ${dinilai} capai target`} />
            <KacaAngka label="Temuan" nilai={String(anomali.length)} sub={`${anomali.filter((a) => a.tingkat === 'tinggi').length} tingkat tinggi`} />
            <KacaAngka label="APAR/APAB" nilai={`${apar.filter((u) => u.status === 'sesuai').length}/${apar.length}`} sub="unit sesuai" />
          </div>
          <PilihPeriode value={periode} onChange={setPeriode} className="w-full" />
          <Button size="lg" className="w-full bg-white text-[#0b2a6b] hover:bg-white/90" disabled={!siap || busy} onClick={() => void unduh()}>
            {busy || !siap ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileDown aria-hidden="true" />}
            Unduh Executive Summary (PDF)
          </Button>
        </div>
      </section>

      <div role="radiogroup" aria-label="Kategori" className="-mx-margin flex gap-space-xs overflow-x-auto px-margin pb-1 [scrollbar-width:none]">
        {(['semua', ...KATEGORI_ANOMALI.map((k) => k.key)] as const).map((k) => {
          const n = k === 'semua' ? anomali.length : anomali.filter((a) => a.kategori === k).length
          const aktif = kategori === k
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={aktif}
              onClick={() => setKategori(k)}
              className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-body-sm font-semibold ring-1 transition-colors', aktif ? 'bg-primary text-on-primary ring-primary' : 'bg-surface-container-lowest text-on-surface ring-outline-variant')}
            >
              {k === 'semua' ? 'Semua' : labelKat(k)}
              <span className={cn('tabular rounded-full px-1.5 text-xs', aktif ? 'bg-white/25' : n ? 'bg-error-container text-on-error-container' : 'bg-emerald-50 text-emerald-700')}>{n}</span>
            </button>
          )
        })}
      </div>

      {kategori === 'semua' && <KartuProfil p={profil} />}
      {kategori === 'semua' && <KartuManPower p={profil} />}

      {kategori === 'semua' && (
        <section className="flex flex-col gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md shadow-sm ring-1 ring-outline-variant/40">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-body-lg font-bold text-on-surface">Volume BBM diterima</h2>
            <span className="tabular text-body-sm font-bold text-on-surface">{volume.total.toLocaleString('id-ID')} L</span>
          </div>
          {volume.produk.length ? (
            <div className="grid grid-cols-2 gap-space-xs sm:grid-cols-3 lg:grid-cols-5">
              {volume.produk.map((x, i) => (
                <div key={x.produk} className="flex flex-col gap-0.5 rounded-xl bg-surface-container-low px-space-sm py-space-xs">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
                    <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: warnaProduk(x.produk, i) }} />
                    {x.produk}
                  </span>
                  <span className="tabular text-body-lg font-bold text-on-surface">
                    {x.volume.toLocaleString('id-ID')} <span className="text-xs font-semibold text-on-surface-variant">L</span>
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {x.n} bongkaran · {porsi(x.volume, volume.total)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Kosong teks="Belum ada bongkaran selesai pada periode ini." />
          )}
        </section>
      )}

      {tampil('Kualitas') && (
        <Bagian kat="Kualitas" n={anomali.filter((a) => a.kategori === 'Kualitas').length}>
          <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            {produk.map((p, i) => (
              <KartuProduk key={p.produk} p={p} warna={warnaProduk(p.produk, i)} />
            ))}
          </div>
          {daftar('Kualitas')}
        </Bagian>
      )}

      {tampil('Kuantitas') && (
        <Bagian kat="Kuantitas" n={anomali.filter((a) => a.kategori === 'Kuantitas').length}>
          <div className="flex flex-col gap-space-sm">
            {produk.filter((p) => p.nozzle.length).map((p, i) => (
              <div key={p.produk} className="flex flex-col gap-space-xs">
                <span className="flex items-center gap-2 text-body-sm font-bold text-on-surface">
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: warnaProduk(p.produk, i) }} />
                  {p.produk}
                </span>
                <div className="grid grid-cols-2 gap-space-xs sm:grid-cols-3">
                  {p.nozzle.map((n) => (
                    <UbinNozzle key={n.id} n={n} />
                  ))}
                </div>
              </div>
            ))}
            {!produk.some((p) => p.nozzle.length) && <Kosong teks="Belum ada data nozzle di Pengaturan." />}
          </div>
          {daftar('Kuantitas')}
        </Bagian>
      )}

      {tampil('HSSE') && (
        <Bagian kat="HSSE" n={anomali.filter((a) => a.kategori === 'HSSE').length}>
          <span className="text-body-sm font-bold text-on-surface">APAR & APAB</span>
          {apar.length ? (
            <>
              <div className="flex flex-wrap gap-space-xs text-xs font-semibold">
                <Pil warna="bg-red-50 text-red-700">{apar.filter((u) => u.status === 'bermasalah').length} bermasalah</Pil>
                <Pil warna="bg-amber-50 text-amber-800">{apar.filter((u) => u.status === 'belum').length} belum diperiksa</Pil>
                <Pil warna="bg-emerald-50 text-emerald-700">{apar.filter((u) => u.status === 'sesuai').length} sesuai</Pil>
              </div>
              <div className="grid grid-cols-2 gap-space-xs sm:grid-cols-3 lg:grid-cols-4">
                {[...apar].sort((a, b) => ['bermasalah', 'belum', 'sesuai'].indexOf(a.status) - ['bermasalah', 'belum', 'sesuai'].indexOf(b.status)).map((u) => (
                  <UbinApar key={u.id} u={u} />
                ))}
              </div>
            </>
          ) : (
            <Kosong teks="Belum ada unit APAR/APAB di data utama." />
          )}
          <span className="pt-space-xs text-body-sm font-bold text-on-surface">Stop penyaluran per produk</span>
          {stop.length ? (
            <div className="grid grid-cols-1 gap-space-xs sm:grid-cols-2">
              {stop.map((x, i) => (
                <div key={x.produk} className={cn('flex flex-col gap-1 rounded-xl p-space-sm ring-1 ring-inset', x.berhenti ? 'bg-red-50 ring-red-200' : 'bg-surface-container-low ring-outline-variant/40')}>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: warnaProduk(x.produk, i) }} />
                    <span className="flex-1 text-body-sm font-bold text-on-surface">{x.produk}</span>
                    {x.berhenti && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">Masih berhenti</span>}
                  </span>
                  <span className="tabular text-body-sm text-on-surface">
                    {x.kejadian} kejadian · {labelMenit(x.menit)}
                  </span>
                  <ul className="flex flex-col divide-y divide-outline-variant/40 border-t border-outline-variant/40">
                    {x.detail.map((e, k) => (
                      <li key={k} className="flex flex-col py-1.5">
                        <span className="tabular text-body-sm font-semibold text-on-surface">
                          {waktuStop(e.mulai, e.selesai)}
                        </span>
                        <span className="text-xs text-on-surface-variant">
                          {e.selesai ? labelMenit(e.menit) : 'masih berhenti'}
                          {e.nozzle.length ? ` · Nozzle ${e.nozzle.join(', ')}` : ''}
                          {e.alasan ? ` · ${e.alasan}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <Kosong teks="Tidak ada stop penyaluran pada periode ini." />
          )}
          {daftar('HSSE', ['Stop penyaluran'])}
          <span className="pt-space-xs text-body-sm font-bold text-on-surface">Laporan kejadian & kerusakan</span>
          {daftar('HSSE', ['Laporan kejadian & kerusakan'])}
        </Bagian>
      )}

      {tampil('Losses') && (
        <Bagian kat="Losses" n={anomali.filter((a) => a.kategori === 'Losses').length}>
          <div className="flex flex-col">
            <span className="text-body-sm font-bold text-on-surface">Tren discharge loss (% volume DO)</span>
            <span className="text-xs text-on-surface-variant">Rata-rata tertimbang per {titikPeriode(periode)[0] && titikPeriode(periode)[0].dari !== titikPeriode(periode)[0].sampai ? 'pekan' : 'hari'}; garis merah = batas {String(BATAS_DISCHARGE_PCT).replace('.', ',')}%</span>
          </div>
          <TrendChart data={tren} label="Tren discharge loss" format={(v) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`} warna="#2a78d6" warnaNegatif="#d03b3b" rujukan={{ value: BATAS_DISCHARGE_PCT, label: 'Batas' }} />
          {daftar('Losses')}
        </Bagian>
      )}

      {tampil('Operation') && (
        <Bagian kat="Operation" n={anomali.filter((a) => a.kategori === 'Operation').length}>
          {daftar('Operation')}
        </Bagian>
      )}
    </div>
  )
}

function Bagian({ kat, n, children }: { kat: KategoriAnomali; n: number; children: ReactNode }) {
  const Ic = IKON[kat]
  const k = KATEGORI_ANOMALI.find((x) => x.key === kat)!
  return (
    <section className="flex flex-col gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md shadow-sm ring-1 ring-outline-variant/40">
      <div className="flex items-center gap-space-sm">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', n ? 'bg-error-container text-error' : 'bg-emerald-50 text-emerald-700')}>
          <Ic aria-hidden="true" className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-body-lg font-bold text-on-surface">{k.label}</h2>
          <span className="truncate text-xs text-on-surface-variant">{k.desc}</span>
        </span>
        <span className={cn('tabular shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', n ? 'bg-error-container text-on-error-container' : 'bg-emerald-50 text-emerald-700')}>{n ? `${n} temuan` : 'Nihil'}</span>
      </div>
      {children}
    </section>
  )
}

function Status({ ok }: { ok: boolean | null }) {
  return ok === null ? <span className="text-xs text-on-surface-variant">-</span> : <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>{ok ? 'Sesuai' : 'Tidak sesuai'}</span>
}

function KartuProduk({ p, warna }: { p: KualitasProduk; warna: string }) {
  const baris: [string, ReactNode, string, boolean | null][] = [
    ['Density harian', p.harian ? `D15 ${fmtD(p.harian.d15)}${p.harian.selisih !== null ? ` · ${bertanda(p.harian.selisih, 4)}` : ''}` : 'Belum ada uji', p.harian ? formatTanggalIso(p.harian.tanggal) : '', p.harian?.ok ?? null],
    ['Pasca penerimaan', p.pasca ? `D15 ${fmtD(p.pasca.d15)}${p.pasca.selisih !== null ? ` · ${bertanda(p.pasca.selisih, 4)}` : ''}` : 'Belum ada uji', p.pasca ? `${formatTanggalIso(p.pasca.tanggal)} · ${p.pasca.nopol}` : '', p.pasca?.ok ?? null],
    ['Kaleng sample', p.kaleng ? `D15 ${fmtD(p.kaleng.d15)} vs depot ${fmtD(p.kaleng.depot)}` : 'Belum ada data', p.kaleng ? `${formatTanggalIso(p.kaleng.tanggal)} · ${p.kaleng.nopol}` : '', p.kaleng?.ok ?? null],
  ]
  return (
    <div className="flex flex-col gap-space-xs overflow-hidden rounded-xl bg-surface-container-low">
      <div className="flex items-center gap-2 px-space-sm pt-space-sm">
        <span aria-hidden="true" className="size-3 rounded-full" style={{ background: warna }} />
        <span className="text-body-md font-bold text-on-surface">{p.produk}</span>
      </div>
      <div className="flex flex-col gap-1 px-space-sm">
        {baris.map(([l, v, t, ok]) => (
          <div key={l} className="flex items-start justify-between gap-2 rounded-lg bg-surface-container-lowest px-space-sm py-2">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-on-surface-variant">{l}</span>
              <span className="tabular text-body-sm font-semibold text-on-surface">{v}</span>
              {t && <span className="text-[11px] text-on-surface-variant">{t}</span>}
            </span>
            <Status ok={ok} />
          </div>
        ))}
      </div>
      {p.nozzle.length > 0 && (
        <div className="flex flex-col gap-1 px-space-sm pb-space-sm">
          <span className="text-xs font-semibold text-on-surface-variant">Uji tera terbaru per nozzle</span>
          <div className="flex flex-wrap gap-1.5">
            {p.nozzle.map((n) => (
              <span key={n.id} className={cn('tabular rounded-full px-2.5 py-1 text-xs font-semibold', n.status === 'lewat' ? 'bg-red-50 text-red-700' : n.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-container-high text-on-surface-variant')}>
                Nozzle {n.nama} · {n.ml ? `${n.ml} ml` : 'belum diuji'}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function UbinNozzle({ n }: { n: KualitasProduk['nozzle'][number] }) {
  return (
    <div className={cn('flex flex-col gap-0.5 rounded-xl p-space-sm ring-1 ring-inset', n.status === 'lewat' ? 'bg-red-50 ring-red-200' : n.status === 'ok' ? 'bg-emerald-50/60 ring-emerald-200' : 'bg-surface-container-low ring-outline-variant/40')}>
      <span className="text-xs font-semibold text-on-surface-variant">Nozzle {n.nama}</span>
      <span className={cn('tabular text-body-lg font-bold', n.status === 'lewat' ? 'text-red-700' : 'text-on-surface')}>{n.ml ? `${n.ml} ml` : '-'}</span>
      <span className="text-[11px] text-on-surface-variant">{n.tanggal ? `Uji ${formatTanggalIso(n.tanggal)}` : 'Belum diuji'}</span>
      <span className={cn('text-[11px] font-semibold', n.sertifikat === 'lewat' ? 'text-red-700' : n.sertifikat === 'segera' ? 'text-amber-700' : 'text-on-surface-variant')}>
        {n.sertifikatSampai ? `Tera metrologi s/d ${formatTanggalIso(n.sertifikatSampai)}` : 'Sertifikat tera belum diisi'}
      </span>
    </div>
  )
}

function UbinApar({ u }: { u: StatusAparUnit }) {
  const gaya = u.status === 'bermasalah' ? 'bg-red-50 ring-red-200 text-red-700' : u.status === 'belum' ? 'bg-amber-50 ring-amber-200 text-amber-800' : 'bg-emerald-50/60 ring-emerald-200 text-emerald-700'
  return (
    <Link to={`/apar/unit/${encodeURIComponent(u.id)}`} className={cn('flex flex-col gap-0.5 rounded-xl p-space-sm ring-1 ring-inset active:scale-[0.98]', gaya)}>
      <span className="flex items-center justify-between gap-1">
        <span className="text-body-sm font-bold">{u.kode}</span>
        <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset', u.cadangan ? 'bg-white/70 text-slate-600 ring-slate-300' : 'bg-white/70 text-sky-700 ring-sky-300')}>
          {u.tipe === 'APAB' ? <IkonApab aria-label="APAB" className="size-3.5" /> : <FireExtinguisher aria-label="APAR" className="size-3.5" />}
          {u.cadangan ? 'Cadangan' : 'Digunakan'}
        </span>
      </span>
      <span className="truncate text-xs text-on-surface">{u.lokasi || '-'}</span>
      <span className="text-[11px] font-semibold">{u.alasan}</span>
      <span className={cn('flex items-center gap-1 text-[11px] font-semibold', u.sertifikat.status === 'lewat' || u.sertifikat.status === 'belum' ? 'text-red-700' : u.sertifikat.status === 'segera' ? 'text-amber-700' : 'text-emerald-700')}>
        <BadgeCheck aria-hidden="true" className="size-3.5 shrink-0" />
        {u.sertifikat.status === 'belum' ? 'Sertifikat belum ada' : `Sertifikat s/d ${formatTanggalIso(u.sertifikat.sampai!)}${u.sertifikat.status === 'lewat' ? ' (lewat)' : ''}`}
      </span>
    </Link>
  )
}

function DaftarAnomali({ isi, terkirim }: { isi: Anomali[]; terkirim: Map<string, TemuanRecord> | null }) {
  const [semua, setSemua] = useState(false)
  if (!isi.length)
    return (
      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-space-sm py-2.5 text-body-sm font-semibold text-emerald-800">
        <CircleCheck aria-hidden="true" className="size-4" />
        Tidak ada temuan pada periode ini.
      </div>
    )
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col divide-y divide-outline-variant/40">
        {isi.slice(0, semua ? isi.length : 6).map((a, i) => (
          <li key={i}>
            <Link to={a.ke} className="flex min-h-12 items-start gap-space-sm py-2 active:bg-surface-container-low">
              <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', a.tingkat === 'tinggi' ? 'bg-error' : 'bg-amber-400')} />
              {a.produk && <span className="mt-0.5 w-24 shrink-0 truncate rounded-md bg-surface-container-high px-2 py-0.5 text-center text-xs font-bold text-on-surface">{a.produk}</span>}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-sm font-semibold text-on-surface">{a.judul}</span>
                <span className="text-xs text-on-surface-variant">
                  {a.sub} · {a.detail}
                </span>
                {a.pic?.nama && <span className="text-xs font-semibold text-on-surface">PIC input: {a.pic.nama}</span>}
              </span>
              <span className="tabular shrink-0 text-xs text-on-surface-variant">{formatTanggalIso(a.tanggal)}</span>
              <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-on-surface-variant" />
            </Link>
            {terkirim && <KirimPic a={a} sudah={terkirim.get(kunciAnomali(a))} />}
          </li>
        ))}
      </ul>
      {isi.length > 6 && (
        <button type="button" onClick={() => setSemua(!semua)} className="min-h-11 self-start text-body-sm font-semibold text-primary">
          {semua ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${isi.length})`}
        </button>
      )}
    </div>
  )
}

/** Kirim temuan otomatis ke PIC, atau status tindak lanjutnya bila sudah dikirim. */
function KirimPic({ a, sudah }: { a: Anomali; sudah?: TemuanRecord }) {
  if (sudah)
    return (
      <Link to={`/temuan/${encodeURIComponent(sudah.id)}`} className="mb-2 ml-5 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-primary">
        Sudah dikirim ke PIC · {STATUS_TEMUAN[sudah.data.status].label}
      </Link>
    )
  const q = new URLSearchParams({ judul: a.judul, detail: `${formatTanggalIso(a.tanggal)} · ${a.sub} · ${a.detail}${a.pic?.nama ? ` · diinput ${a.pic.nama}` : ''}`, kategori: a.kategori, tingkat: a.tingkat, sumber: kunciAnomali(a), ke: a.ke, ...(a.pic?.id ? { pic: a.pic.id } : {}) })
  return (
    <Link to={`/temuan/baru?${q}`} className="mb-2 ml-5 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary px-3 text-xs font-semibold text-primary">
      <UserRound aria-hidden="true" className="size-3.5" />
      Kirim ke PIC
    </Link>
  )
}

const Pil = ({ warna, children }: { warna: string; children: ReactNode }) => <span className={cn('rounded-full px-2.5 py-1', warna)}>{children}</span>
const Kosong = ({ teks }: { teks: string }) => <p className="rounded-xl bg-surface-container-low px-space-sm py-2.5 text-body-sm text-on-surface-variant">{teks}</p>

function KacaAngka({ label, nilai, sub }: { label: string; nilai: string; sub: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-inset ring-white/20">
      <span className="truncate text-xs text-white/75">{label}</span>
      <span className="tabular text-headline-md font-bold leading-tight">{nilai}</span>
      <span className="truncate text-[11px] text-white/70">{sub}</span>
    </div>
  )
}

/** Porsi volume: di bawah 1% ditulis "<1%" agar tidak terbaca nol. */
const porsi = (v: number, total: number) => {
  const p = total ? (v / total) * 100 : 0
  return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`
}

const jamDari = (t: string) => t.slice(11, 16).replace(':', '.')
/** "Sel, 18 Nov 2026 · 10.00–13.30"; selesai beda hari ditulis lengkap. */
function waktuStop(mulai: string, selesai?: string) {
  const awal = `${formatTanggalIso(mulai.slice(0, 10))} · ${jamDari(mulai)}`
  if (!selesai) return `${awal} – sekarang`
  return selesai.slice(0, 10) === mulai.slice(0, 10) ? `${awal}–${jamDari(selesai)}` : `${awal} – ${formatTanggalIso(selesai.slice(0, 10))} ${jamDari(selesai)}`
}

/** APAB: tabung pemadam beroda. */
function IkonApab(props: { className?: string; 'aria-label'?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" role="img" {...props}>
      <rect x="7" y="6" width="8" height="12" rx="2" />
      <path d="M9 6V4h4v2M15 9h3l2 3M4 18h16" />
      <circle cx="8" cy="20" r="1.5" />
      <circle cx="16" cy="20" r="1.5" />
    </svg>
  )
}


function KartuProfil({ p }: { p: ProfilSpbu }) {
  const tot = p.komposisi ? p.komposisi.bbk + p.komposisi.bbm : 0
  const pct = (v: number) => (tot ? Math.round((v / tot) * 100) : 0)
  const ubin: { ic: LucideIcon; label: string; nilai: string; sub?: string; warn?: boolean }[] = [
    { ic: Columns3, label: 'Pulau pompa', nilai: String(p.pulau || '-') },
    { ic: Fuel, label: 'Dispenser', nilai: String(p.dispenser || '-') },
    { ic: Droplet, label: 'Nozzle', nilai: String(p.nozzle || '-') },
    {
      ic: BadgeCheck,
      label: 'Tera metrologi berlaku s/d',
      nilai: p.metrologi.sampai ? formatTanggalIso(p.metrologi.sampai) : 'Belum diisi',
      sub: p.metrologi.lewat ? `${p.metrologi.lewat} nozzle lewat masa berlaku` : p.metrologi.belum ? `${p.metrologi.belum} nozzle belum diisi` : `${p.metrologi.total} nozzle (paling awal habis)`,
      warn: !!p.metrologi.lewat || !p.metrologi.sampai,
    },
  ]
  return (
    <section className="flex flex-col gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md shadow-sm ring-1 ring-outline-variant/40">
      <h2 className="text-body-lg font-bold text-on-surface">Profil SPBU</h2>
      <div className="grid grid-cols-2 gap-space-xs sm:grid-cols-4">
        {ubin.map((u) => (
          <div key={u.label} className="flex items-start gap-2 rounded-xl bg-surface-container-low px-space-sm py-space-xs">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-xs font-semibold text-on-surface-variant">{u.label}</span>
              <span className={cn('tabular text-body-lg font-bold', u.warn ? 'text-error' : 'text-on-surface')}>{u.nilai}</span>
              {u.sub && <span className="text-[11px] text-on-surface-variant">{u.sub}</span>}
            </span>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <u.ic aria-hidden="true" className="size-6" />
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-space-xs rounded-xl bg-surface-container-low px-space-sm py-space-xs">
        <span className="flex items-center justify-between gap-2">
          <span className="flex flex-col">
            <span className="text-xs font-semibold text-on-surface-variant">Man power aktif</span>
            <span className="tabular text-body-lg font-bold text-on-surface">{p.manPower.length} orang</span>
          </span>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users aria-hidden="true" className="size-6" />
          </span>
        </span>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {rincianManPower(p.manPower).map((j) => (
            <span key={j.jabatan} className="flex items-center gap-2 rounded-lg bg-surface-container-lowest px-2 py-1.5">
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', WARNA_JABATAN[j.jabatan] ?? 'bg-surface-container-high text-on-surface-variant')}>
                <UserRound aria-hidden="true" className="size-4.5" />
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="tabular text-body-md font-bold text-on-surface">{j.n}</span>
                <span className="truncate text-[11px] text-on-surface-variant">{j.label}</span>
              </span>
            </span>
          ))}
          {!p.manPower.length && <span className="text-body-sm text-on-surface-variant">Belum ada personil aktif.</span>}
        </div>
      </div>
      <div className="flex flex-col gap-space-xs">
        <span className="flex items-center gap-1.5 text-body-sm font-bold text-on-surface">
          <Columns3 aria-hidden="true" className="size-4 text-primary" />
          Pulau pompa, dispenser & nozzle
        </span>
        {p.pulauPompa.length ? (
          <div className="grid grid-cols-1 gap-space-xs sm:grid-cols-2">
            {p.pulauPompa.map((pl) => (
              <KartuPulau key={pl.nama} pl={pl} />
            ))}
          </div>
        ) : (
          <Kosong teks="Belum ada data dispenser. Isi di Pengaturan > Data SPBU." />
        )}
      </div>
      <div className="flex flex-col gap-space-xs">
        <span className="flex items-center gap-1.5 text-body-sm font-bold text-on-surface">
          <Gauge aria-hidden="true" className="size-4 text-primary" />
          Tangki pendam: kalibrasi & tank cleaning
        </span>
        {p.tangki.length ? (
          <div className="grid grid-cols-2 gap-space-xs lg:grid-cols-3">
            {p.tangki.map((t, i) => (
              <KartuTangki key={t.id} t={t} warna={warnaProduk(t.produk, i)} />
            ))}
          </div>
        ) : (
          <Kosong teks="Belum ada data tangki. Isi di Database Tangki." />
        )}
      </div>
      <div className="flex flex-col gap-1 rounded-xl bg-surface-container-low px-space-sm py-space-xs">
        <span className="flex items-center justify-between text-xs font-semibold text-on-surface-variant">
          Produk dijual ({p.produk.length})
          <Droplet aria-hidden="true" className="size-4 text-primary" />
        </span>
        <div className="flex flex-wrap gap-1.5">
          {p.produk.map((x, i) => (
            <span key={x} className="flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-on-surface">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: warnaProduk(x, i) }} />
              {x}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-surface-container-low px-space-sm py-space-xs">
        <span className="flex items-center justify-between text-xs font-semibold text-on-surface-variant">
          Komposisi BBK vs BBM (volume diterima)
          <ChartPie aria-hidden="true" className="size-4 text-primary" />
        </span>
        {p.komposisi ? (
          <>
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
              <span className="h-full bg-[#2a78d6]" style={{ flexGrow: p.komposisi.bbk, flexBasis: 0 }} />
              <span className="h-full bg-[#eda100]" style={{ flexGrow: p.komposisi.bbm, flexBasis: 0 }} />
            </div>
            <div className="flex justify-between gap-2 text-xs">
              <span className="tabular font-semibold text-on-surface">
                <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-[#2a78d6]" />
                BBK {pct(p.komposisi.bbk)}% · {p.komposisi.bbk.toLocaleString('id-ID')} L
              </span>
              <span className="tabular font-semibold text-on-surface">
                <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-[#eda100]" />
                BBM {pct(p.komposisi.bbm)}% · {p.komposisi.bbm.toLocaleString('id-ID')} L
              </span>
            </div>
            <span className="text-[11px] text-on-surface-variant">BBM = Pertalite & Biosolar; BBK = produk lainnya.</span>
          </>
        ) : (
          <span className="text-body-sm text-on-surface-variant">Belum ada bongkaran selesai pada periode ini.</span>
        )}
      </div>
    </section>
  )
}

const WARNA_JABATAN: Record<string, string> = {
  Pengawas: 'bg-indigo-100 text-indigo-700',
  'Kepala Shift': 'bg-sky-100 text-sky-700',
  Operator: 'bg-emerald-100 text-emerald-700',
  Kasir: 'bg-amber-100 text-amber-700',
  'Admin / Cashier': 'bg-amber-100 text-amber-700',
  Security: 'bg-slate-200 text-slate-700',
  'Cleaning Service': 'bg-teal-100 text-teal-700',
}

function KartuManPower({ p }: { p: ProfilSpbu }) {
  const grup = [...new Set(p.manPower.map((o) => o.jabatan))]
  return (
    <section className="flex flex-col gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md shadow-sm ring-1 ring-outline-variant/40">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-body-lg font-bold text-on-surface">Man power</h2>
        <span className="text-body-sm font-bold text-on-surface">{p.manPower.length} orang</span>
      </div>
      {p.manPower.length ? (
        <>
          <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {grup.map((g) => (
              <span key={g} className={cn('rounded-full px-2.5 py-1', WARNA_JABATAN[g] ?? 'bg-surface-container-high text-on-surface-variant')}>
                {g} {p.manPower.filter((o) => o.jabatan === g).length}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-space-xs sm:grid-cols-3 lg:grid-cols-4">
            {p.manPower.map((o) => (
              <div key={o.id} className="flex items-center gap-2 rounded-xl bg-surface-container-low px-space-sm py-space-xs">
                <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full ring-2 ring-white', WARNA_JABATAN[o.jabatan] ?? 'bg-surface-container-high text-on-surface-variant')}>
                  <UserRound aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-body-sm font-semibold text-on-surface">{o.nama}</span>
                  <span className="truncate text-[11px] text-on-surface-variant">{o.jabatan}</span>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <Kosong teks="Belum ada personil aktif. Isi di menu Personil." />
      )}
    </section>
  )
}

/** Lencana produk modern: kotak membulat bergradasi warna produk, ikon tetes, dan kode singkat. */
function LogoProduk({ produk, warna, besar }: { produk: string; warna: string; besar?: boolean }) {
  const id = `lg-${produk.replace(/\W/g, '')}`
  return (
    <svg viewBox="0 0 48 48" className={besar ? 'size-12' : 'size-7'} role="img" aria-label={`Logo ${produk}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={warna} stopOpacity="0.75" />
          <stop offset="1" stopColor={warna} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${id})`} />
      <rect x="2" y="2" width="44" height="22" rx="13" fill="#fff" opacity="0.14" />
      <path d="M24 8c5 6.5 8 10.6 8 14.2A8 8 0 0 1 16 22.2C16 18.6 19 14.5 24 8Z" fill="#fff" />
      <text x="24" y="41" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#fff" fontFamily="inherit" letterSpacing="0.5">
        {kodeProduk(produk)}
      </text>
    </svg>
  )
}

/** Gambar tangki pendam (silinder horizontal) berwarna produk. */
function GambarTangki({ warna }: { warna: string }) {
  return (
    <svg viewBox="0 0 220 110" className="h-auto w-full" aria-hidden="true">
      <ellipse cx="110" cy="100" rx="92" ry="6" fill="#0b2a6b" opacity="0.08" />
      <rect x="44" y="82" width="16" height="16" rx="3" fill="#9aa4b6" />
      <rect x="160" y="82" width="16" height="16" rx="3" fill="#9aa4b6" />
      <rect x="96" y="6" width="28" height="12" rx="3" fill="#7d889c" />
      <rect x="104" y="2" width="12" height="6" rx="2" fill="#5f6b80" />
      <rect x="18" y="16" width="184" height="72" rx="36" fill={warna} />
      <rect x="18" y="16" width="184" height="72" rx="36" fill="url(#kilap)" />
      <defs>
        <linearGradient id="kilap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <path d="M60 16v72M160 16v72" stroke="#000" strokeOpacity="0.12" strokeWidth="3" />
      <rect x="30" y="24" width="160" height="6" rx="3" fill="#fff" opacity="0.35" />
    </svg>
  )
}

function KartuTangki({ t, warna }: { t: ProfilSpbu['tangki'][number]; warna: string }) {
  const tgl = (v: string | null) => (v ? formatTanggalIso(v) : 'Belum diisi')
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-surface-container-low ring-1 ring-inset ring-outline-variant/40">
      <div className="relative px-space-md pt-space-sm" style={{ background: `linear-gradient(180deg, ${warna}22, transparent)` }}>
        <GambarTangki warna={warna} />
        <span className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 drop-shadow-md">
          <LogoProduk produk={t.produk} warna={warna} besar />
        </span>
      </div>
      <div className="flex flex-col gap-1.5 px-space-sm pb-space-sm">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-body-md font-bold text-on-surface">
            {t.nama} <span style={{ color: warna }}>{t.produk}</span>
          </span>
          {t.kapasitas > 0 && <span className="tabular shrink-0 text-xs text-on-surface-variant">{t.kapasitas.toLocaleString('id-ID')} L</span>}
        </span>
        <span className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <span className="flex flex-col rounded-lg bg-surface-container-lowest px-2 py-1.5">
            <span className="flex items-center gap-1 text-[11px] text-on-surface-variant">
              <Gauge aria-hidden="true" className="size-3.5" />
              Kalibrasi
            </span>
            <span className={cn('tabular text-body-sm font-bold', t.kalibrasi ? 'text-on-surface' : 'text-error')}>{tgl(t.kalibrasi)}</span>
          </span>
          <span className="flex flex-col rounded-lg bg-surface-container-lowest px-2 py-1.5">
            <span className="flex items-center gap-1 text-[11px] text-on-surface-variant">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Tank cleaning
            </span>
            <span className={cn('tabular text-body-sm font-bold', t.cleaning ? 'text-on-surface' : 'text-error')}>{tgl(t.cleaning)}</span>
          </span>
        </span>
      </div>
    </div>
  )
}

function KartuPulau({ pl }: { pl: ProfilSpbu['pulauPompa'][number] }) {
  const n = pl.dispenser.reduce((a, d) => a + d.nozzle.length, 0)
  return (
    <div className="flex flex-col gap-space-xs rounded-2xl bg-surface-container-low p-space-sm ring-1 ring-inset ring-outline-variant/40">
      <span className="flex items-center gap-2">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-on-primary">
          <Columns3 aria-hidden="true" className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-md font-bold text-on-surface">{pl.nama}</span>
          <span className="text-xs text-on-surface-variant">
            {pl.dispenser.filter((d) => d.id !== '-').length} dispenser · {n} nozzle
          </span>
        </span>
      </span>
      {pl.dispenser.map((d) => (
        <div key={d.id} className="flex flex-col gap-1.5 rounded-xl bg-surface-container-lowest p-space-xs">
          {d.id !== '-' && (
            <span className="flex items-center gap-1.5 text-body-sm font-semibold text-on-surface">
              <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Fuel aria-hidden="true" className="size-5" />
              </span>
              {d.nama}
              {d.merk && <span className="font-normal text-on-surface-variant">· {d.merk}</span>}
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {d.nozzle.map((z, i) => {
              const w = warnaProduk(z.produk, i)
              return (
                <span key={z.nama} className="flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-xs font-semibold text-on-surface ring-1 ring-inset" style={{ background: `${w}14`, ['--tw-ring-color' as string]: `${w}55` }}>
                  <span className="tabular flex size-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: w }}>
                    {z.nama}
                  </span>
                  {z.produk}
                </span>
              )
            })}
            {!d.nozzle.length && <span className="text-xs text-on-surface-variant">Belum ada nozzle</span>}
          </div>
        </div>
      ))}
    </div>
  )
}

/** KPI kepatuhan (pengisian form, inspeksi, sampling, penutupan insiden); sisanya Q&Q (kualitas & kuantitas). */
const KPI_KEPATUHAN = ['stok', 'rawat', 'hk', 'apar', 'apar-siap', 'guard', 'insiden']
function kelompokKpi(...hasil: HasilKpi[]) {
  const gabung = (pilih: (id: string) => boolean) => {
    const f = (xs: { id: string }[] | null | undefined) => (xs ?? []).filter((k) => pilih(k.id))
    const kini = hasil.flatMap((h) => f(h.kini)) as NonNullable<HasilKpi['kini']>
    const adaLalu = hasil.some((h) => h.lalu)
    const lalu = adaLalu ? (hasil.flatMap((h) => f(h.lalu)) as NonNullable<HasilKpi['lalu']>) : null
    const n = Math.max(0, ...hasil.map((h) => h.tren?.length ?? 0))
    const tren = n ? Array.from({ length: n }, (_, i) => hasil.flatMap((h) => f(h.tren?.[i]))) as NonNullable<HasilKpi['tren']> : null
    return { kini, lalu, tren }
  }
  return [
    { judul: 'Q&Q (kualitas & kuantitas)', ...gabung((id) => !KPI_KEPATUHAN.includes(id)) },
    { judul: 'Kepatuhan', ...gabung((id) => KPI_KEPATUHAN.includes(id)) },
  ].filter((m) => m.kini.length)
}
