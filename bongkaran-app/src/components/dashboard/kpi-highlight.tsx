import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleDashed, Minus, Target, TriangleAlert, type LucideIcon } from 'lucide-react'
import { KATEGORI } from '@/lib/warna-produk'
import { buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { InfoPop } from '@/components/ui/info-pop'
import { Sheet } from '@/components/ui/sheet'
import { kondisiSemua } from '@/lib/apar'
import { jendelaBongkar, semuaHenti } from '@/lib/bongkar-jendela'
import { useApp } from '@/lib/app-state'
import type { ClosingData } from '@/lib/closing'
import type { AparRecord, InsidenRecord } from '@/lib/daily'
import { addDays, todayIso } from '@/lib/date'
import { JUMLAH_SLOT, slotKini, statusSlot, type GtsRecord } from '@/lib/gts'
import { kpiFinance, kpiHsse, kpiOperation, periodeSebelum, type Kpi, type ModulKpi, type Periode, type StatusKpi } from '@/lib/kpi'
import { formKategori } from '@/lib/ops'
import type { PettyRecord } from '@/lib/petty'
import { TANKS } from '@/lib/tank'
import type { TotalizerData } from '@/lib/totalizer'
import { useAir } from '@/lib/use-air'
import { useCatatan } from '@/lib/use-catatan'
import { useOps } from '@/lib/use-ops'
import { cn } from '@/lib/utils'

/** Status KPI: selalu ikon + label (warna bukan satu-satunya penanda). Angka KPI tetap warna teks biasa. */
const NADA: Record<StatusKpi, { warna: string; chip: string; label: string; ikon: LucideIcon }> = {
  ok: { warna: '#3fae5f', chip: 'bg-emerald-50 text-emerald-800', label: 'Capai target', ikon: CircleCheck },
  pengingat: { warna: '#e9a31b', chip: 'bg-amber-50 text-amber-800', label: 'Mendekati target', ikon: TriangleAlert },
  anomali: { warna: '#b8312f', chip: 'bg-red-50 text-red-700', label: 'Di bawah target', ikon: CircleAlert },
  kosong: { warna: '#c9d0dc', chip: 'bg-surface-container-high text-on-surface-variant', label: 'Belum ada data', ikon: CircleDashed },
}
const URUT_STATUS: StatusKpi[] = ['ok', 'pengingat', 'anomali', 'kosong']

function ChipStatus({ s, ringkas }: { s: StatusKpi; ringkas?: boolean }) {
  const n = NADA[s]
  const Ikon = n.ikon
  return (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', n.chip)}>
      <Ikon aria-hidden="true" className="size-3" />
      {ringkas ? n.label.replace(' target', '') : n.label}
    </span>
  )
}

/** Target ringkas untuk kartu, mis. "100% (maks. 10:00)" → "100%". */
const targetSingkat = (t: string) => t.replace(/\s*\(.*\)\s*$/, '')

/** Bagi periode (sampai hari ini) menjadi ≤ 6 segmen berurutan untuk garis tren di kartu KPI. */
function segmenPeriode(p: Periode, n = 6): Periode[] {
  const akhir = p.sampai < todayIso() ? p.sampai : todayIso()
  const hari: string[] = []
  for (let t = p.dari; t <= akhir; t = todayIso(addDays(new Date(`${t}T00:00:00`), 1))) hari.push(t)
  const k = Math.min(n, hari.length)
  if (k < 2) return []
  const ukuran = Math.ceil(hari.length / k)
  const out: Periode[] = []
  for (let i = 0; i < hari.length; i += ukuran) out.push({ dari: hari[i], sampai: hari[Math.min(hari.length, i + ukuran) - 1] })
  return out
}

/** Garis tren mini (garis 2 px + titik akhir) selebar kartu KPI; dekoratif, nilai ada di teks. */
function Sparkline({ seri, warna = KATEGORI[0] }: { seri: (number | null)[]; warna?: string }) {
  const titik = seri.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null && Number.isFinite(x.v))
  if (!titik.length) return null
  // Satu titik data: garis datar (belum ada perubahan di dalam periode).
  if (titik.length === 1) {
    titik.unshift({ v: titik[0].v, i: 0 })
    titik[1].i = Math.max(1, seri.length - 1)
  }
  const W = 96
  const H = 28
  const min = Math.min(...titik.map((t) => t.v))
  const max = Math.max(...titik.map((t) => t.v))
  const x = (i: number) => 2 + (i / Math.max(1, seri.length - 1)) * (W - 6)
  const y = (v: number) => (max === min ? H / 2 : 3 + (1 - (v - min) / (max - min)) * (H - 8))
  const garis = titik.map((t, j) => `${j ? 'L' : 'M'}${x(t.i).toFixed(1)},${y(t.v).toFixed(1)}`).join(' ')
  const akhir = titik[titik.length - 1]
  return (
    <span className="relative block h-7 w-full">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path d={garis} fill="none" stroke={warna} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Titik akhir di luar SVG agar tetap bulat (SVG direntang tanpa menjaga rasio). */}
      <span aria-hidden="true" className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${(x(akhir.i) / W) * 100}%`, top: `${(y(akhir.v) / H) * 100}%`, background: warna }} />
    </span>
  )
}

/** Perubahan terhadap periode sebelumnya (poin persen / menit); baik bila searah `arah`. */
function delta(k: Kpi, lalu: Kpi | undefined) {
  if (k.angka === null || !lalu || lalu.angka === null) return null
  const d = Math.round((k.angka - lalu.angka) * 10) / 10
  if (!d) return { d, baik: true }
  return { d, baik: k.arah === 'naik' ? d > 0 : d < 0 }
}

/** Pil perubahan ↗ 0,5 (hijau bila membaik, merah bila memburuk). */
function PilDelta({ k, lalu }: { k: Kpi; lalu?: Kpi }) {
  const x = delta(k, lalu)
  if (!x) return null
  const Ikon = x.d === 0 ? Minus : x.d > 0 ? ArrowUpRight : ArrowDownRight
  const teks = x.d === 0 ? 'Tetap' : `${x.d > 0 ? '+' : '−'}${Math.abs(x.d).toLocaleString('id-ID')}${k.satuanDelta}`
  return (
    <span
      title="Dibanding periode sebelumnya"
      aria-label={`${x.d === 0 ? 'Tetap' : x.baik ? 'Membaik' : 'Memburuk'} ${teks} dibanding periode sebelumnya`}
      className={cn('tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold', x.d === 0 ? 'bg-surface-container-high text-on-surface-variant' : x.baik ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700')}
    >
      <Ikon aria-hidden="true" className="size-3" />
      {teks}
    </span>
  )
}

/** Kartu KPI gaya referensi: judul + chevron, angka, pil perubahan, rincian, dan garis tren di kanan bawah. */
function KartuKpi({ k, lalu, seri, onBuka }: { k: Kpi; lalu?: Kpi; seri: (number | null)[]; onBuka: () => void }) {
  const n = NADA[k.status]
  return (
    <button type="button" onClick={onBuka} aria-label={`${k.label}: ${k.nilai}, target ${k.target}, ${n.label}`} className="flex min-h-36 flex-col gap-1.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-space-sm text-left active:scale-[0.98]">
      <span className="flex items-start gap-1">
        <span className="min-w-0 flex-1 text-body-sm font-semibold leading-snug text-on-surface">{k.label}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant/70" />
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className="tabular text-[22px] font-bold leading-tight tracking-tight text-on-surface">{k.nilai}</span>
        <PilDelta k={k} lalu={lalu} />
      </span>
      <ChipStatus s={k.status} ringkas />
      <span className="text-xs leading-snug text-on-surface-variant">
        {k.rincian}
        <span className="block">Target {targetSingkat(k.target)}</span>
      </span>
      <span className="mt-auto block pt-1">
        <Sparkline seri={seri} />
      </span>
    </button>
  )
}

/** Ringkasan status semua KPI: satu bar bersegmen (celah 2 px) + legenda ikon & jumlah. */
function RingkasStatus({ kpi }: { kpi: Kpi[] }) {
  const n = URUT_STATUS.map((s) => ({ s, n: kpi.filter((k) => k.status === s).length })).filter((x) => x.n)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={n.map((x) => `${x.n} ${NADA[x.s].label}`).join(', ')}>
        {n.map((x) => (
          <span key={x.s} className="h-full" style={{ flexGrow: x.n, flexBasis: 0, background: NADA[x.s].warna }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-space-sm gap-y-1 text-xs text-on-surface-variant">
        {n.map((x) => {
          const Ikon = NADA[x.s].ikon
          return (
            <span key={x.s} className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: NADA[x.s].warna }} />
              <Ikon aria-hidden="true" className="size-3" />
              <b className="tabular text-on-surface">{x.n}</b> {NADA[x.s].label.toLowerCase()}
            </span>
          )
        })}
      </div>
    </div>
  )
}

const URUT_MODUL: ModulKpi[] = ['Operation', 'Kualitas', 'Delivery', 'Finance', 'HSSE']

/**
 * Panel KPI: ringkasan capaian, lalu satu dropdown per modul (yang perlu perhatian terbuka lebih dulu) berisi
 * kartu KPI 2 kolom. Ketuk kartu untuk definisi, rumus, target, dan tindak lanjut.
 */
export function KpiPanel({ judul, kpi, lalu, tren, className }: { judul: string; kpi: Kpi[] | null; lalu?: Kpi[] | null; tren?: Kpi[][] | null; className?: string }) {
  const [detail, setDetail] = useState<Kpi | null>(null)
  const grup = URUT_MODUL.map((m) => ({ m, isi: (kpi ?? []).filter((k) => k.modul === m) })).filter((g) => g.isi.length)
  // Bawaan: modul pertama yang punya KPI merah terbuka; sisanya ringkas (tidak menumpuk).
  const awal = grup.find((g) => g.isi.some((k) => k.status === 'anomali'))?.m ?? grup[0]?.m
  const [buka, setBuka] = useState<Set<ModulKpi> | null>(null)
  const terbuka = buka ?? new Set(awal ? [awal] : [])
  const capai = kpi?.filter((k) => k.status === 'ok').length ?? 0
  const dinilai = kpi?.filter((k) => k.status !== 'kosong').length ?? 0
  const lalu1 = (id: string) => lalu?.find((x) => x.id === id)
  const seri = (id: string) => (tren ?? []).map((t) => t.find((x) => x.id === id)?.angka ?? null)
  return (
    <GlassCard level={2} className={cn('flex flex-col gap-space-sm p-space-md', className)}>
      <div className="flex items-center gap-space-sm">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
          <Target className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-md font-bold text-on-surface">{judul}</span>
          <span className="text-body-sm text-on-surface-variant">{kpi === null ? 'Menghitung…' : `${capai} dari ${dinilai} KPI capai target`}</span>
        </div>
        {kpi !== null && dinilai > 0 && <span className="tabular shrink-0 text-headline-md font-bold text-on-surface">{Math.round((capai / dinilai) * 100)}%</span>}
        <InfoPop judul="Model KPI">
          <p>KPI dihitung otomatis dari data aplikasi untuk periode yang dipilih, dibanding target dan periode sebelumnya (pil +/−: hijau membaik, merah memburuk, abu-abu tetap). Garis kecil di bawah kartu = tren nilai KPI di dalam periode (dibagi ≤ 6 bagian).</p>
          <p>Label status di setiap kartu: Capai target, Mendekati target, Di bawah target, atau Belum ada data. Ketuk kartu untuk definisi, rumus, target, dan tindak lanjut.</p>
        </InfoPop>
      </div>
      {kpi !== null && kpi.length > 0 && <RingkasStatus kpi={kpi} />}
      {grup.map(({ m, isi }) => {
        const on = terbuka.has(m)
        const merah = isi.filter((k) => k.status === 'anomali').length
        const ok = isi.filter((k) => k.status === 'ok').length
        return (
          <div key={m} className="flex flex-col overflow-hidden rounded-lg bg-surface-container-low">
            <button
              type="button"
              aria-expanded={on}
              onClick={() =>
                setBuka(() => {
                  const y = new Set(terbuka)
                  if (y.has(m)) y.delete(m)
                  else y.add(m)
                  return y
                })
              }
              className="flex min-h-12 items-center gap-space-sm px-space-sm text-left"
            >
              <span className="flex-1 text-body-md font-bold text-on-surface">{m}</span>
              {merah > 0 && (
                <span className="tabular inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                  <CircleAlert aria-hidden="true" className="size-3" />
                  {merah} di bawah
                </span>
              )}
              <span className="tabular text-body-sm font-semibold text-on-surface-variant">
                {ok}/{isi.length} capai
              </span>
              <ChevronDown aria-hidden="true" className={cn('size-5 text-on-surface-variant transition-transform', on && 'rotate-180')} />
            </button>
            {on && (
              <div className="grid grid-cols-2 gap-space-xs px-space-xs pb-space-xs sm:grid-cols-3 lg:grid-cols-4">
                {isi.map((k) => (
                  <KartuKpi key={k.id} k={k} lalu={lalu1(k.id)} seri={seri(k.id)} onBuka={() => setDetail(k)} />
                ))}
              </div>
            )}
          </div>
        )
      })}
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail?.label ?? ''} description={detail ? `${detail.modul} · ${NADA[detail.status].label}` : ''}>
        {detail && (
          <div className="flex flex-col gap-space-sm pb-space-md text-body-md text-on-surface">
            <div className="flex flex-wrap items-center justify-between gap-space-sm rounded-md bg-surface-container-low p-space-sm">
              <span className="flex flex-wrap items-center gap-2">
                <span className="tabular text-headline-md font-bold text-on-surface">{detail.nilai}</span>
                <PilDelta k={detail} lalu={lalu1(detail.id)} />
                <ChipStatus s={detail.status} />
              </span>
              <span className="text-body-sm text-on-surface-variant">{detail.rincian}</span>
            </div>
            {lalu1(detail.id) && lalu1(detail.id)!.angka !== null && <span className="text-body-sm text-on-surface-variant">Periode sebelumnya: {lalu1(detail.id)!.nilai}</span>}
            <dl className="flex flex-col gap-space-xs text-body-sm">
              {[
                ['Definisi', detail.definisi],
                ['Rumus', detail.rumus],
                ['Target', detail.target],
                ['Sumber data', detail.sumber],
              ].map(([a, b]) => (
                <div key={a}>
                  <dt className="font-bold text-on-surface">{a}</dt>
                  <dd className="text-on-surface-variant">{b}</dd>
                </div>
              ))}
            </dl>
            <Link to={detail.ke} className={buttonVariants({ variant: 'glass' })}>
              Tindak lanjuti
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        )}
      </Sheet>
    </GlassCard>
  )
}

/** KPI satu modul: periode terpilih, periode sebelumnya (sama panjang), dan ≤ 6 segmen untuk tren. */
export interface HasilKpi {
  kini: Kpi[] | null
  lalu: Kpi[] | null
  tren: Kpi[][] | null
}

/** KPI Operation, Delivery & Kualitas, periode terpilih vs sebelumnya. */
export function useKpiOperation(periode: Periode): HasilKpi {
  const app = useApp()
  const now = useMemo(() => new Date(), [])
  const lalu = periodeSebelum(periode)
  const { recs: air } = useAir(lalu.dari, periode.sampai)
  const { recs: ops } = useOps(lalu.dari, periode.sampai)
  const hitung = (p: Periode) =>
    kpiOperation({
      periode: p,
      now,
      daily: app.daily,
      reports: app.reports,
      plans: app.plans,
      rules: app.rules,
      tanks: TANKS,
      air,
      ops,
      formRawat: formKategori(app.role, app.settings, 'rawat'),
      formHk: formKategori(app.role, app.settings, 'hk'),
    })
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(lalu) : null, tren: app.loaded ? segmenPeriode(periode).map(hitung) : null }
}

/** KPI Operation, Delivery & Kualitas (Dashboard Operation). */
export function KpiOperation({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiOperation(periode)
  return <KpiPanel judul="KPI Operation, Delivery & Kualitas" kpi={h.kini} lalu={h.lalu} tren={h.tren} className={className} />
}

/** KPI Sales / Finance, periode terpilih vs sebelumnya. */
export function useKpiFinance(periode: Periode): HasilKpi {
  const app = useApp()
  const now = useMemo(() => new Date(), [])
  const lalu = periodeSebelum(periode)
  const { recs: closing } = useCatatan<ClosingData>('closing', lalu.dari, periode.sampai)
  const { recs: totalizer } = useCatatan<TotalizerData>('totalizer', lalu.dari, periode.sampai)
  const [petty, setPetty] = useState<{ kunci: string; recs: PettyRecord[] } | null>(null)
  const kunci = `${app.spbuId}|${lalu.dari}|${periode.sampai}`
  useEffect(() => {
    // Pengajuan 2 bulan sebelum periode: settlement & realisasi bisa jatuh setelahnya.
    app.backend.listPetty(todayIso(addDays(new Date(`${lalu.dari}T00:00:00`), -62)), periode.sampai).then(
      (recs) => setPetty({ kunci, recs }),
      () => setPetty({ kunci, recs: [] }),
    )
  }, [app.backend, kunci, lalu.dari, periode.sampai])
  const pr = petty?.kunci === kunci ? petty.recs : null
  const hitung = (p: Periode) => kpiFinance({ periode: p, now, closing, totalizer, nozzles: app.settings.nozzles ?? [], petty: pr, plafon: app.settings.pettyPlafon ?? 0 })
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(lalu) : null, tren: app.loaded ? segmenPeriode(periode).map(hitung) : null }
}

/** KPI Sales / Finance (Dashboard Sales). */
export function KpiFinance({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiFinance(periode)
  return <KpiPanel judul="KPI Sales / Finance" kpi={h.kini} lalu={h.lalu} tren={h.tren} className={className} />
}

/** KPI HSSE & Guard Patrol, periode terpilih vs sebelumnya. */
export function useKpiHsse(periode: Periode): HasilKpi {
  const app = useApp()
  const now = useMemo(() => new Date(), [])
  // Sampling guard tour hanya terbaca ABH, pengawas, dan security (RLS bbm_gts).
  const bacaGts = ['abh', 'pengawas', 'security'].includes(app.role ?? '')
  // Guard tour mengikuti periode filter (dan periode sebelumnya untuk perubahan).
  const laluP = periodeSebelum(periode)
  const kunciGts = `${app.spbuId}|${laluP.dari}|${periode.sampai}`
  const [gtsHasil, setGtsHasil] = useState<{ kunci: string; recs: GtsRecord[] } | null>(null)
  useEffect(() => {
    if (!bacaGts) return
    app.backend.listGts(laluP.dari, periode.sampai).then(
      (recs) => setGtsHasil({ kunci: kunciGts, recs }),
      () => setGtsHasil({ kunci: kunciGts, recs: [] }),
    )
  }, [app.backend, bacaGts, kunciGts, laluP.dari, periode.sampai])
  const gts = gtsHasil?.kunci === kunciGts ? gtsHasil.recs : null
  const hitung = (p: Periode) => {
    const kini = slotKini()
    const jeda = jendelaBongkar(app.reports)
    let guardTour: { ok: number; total: number } | null = null
    if (bacaGts && gts) {
      guardTour = { ok: 0, total: 0 }
      for (let t = p.dari; t <= p.sampai && t <= kini.tanggal; t = todayIso(addDays(new Date(`${t}T00:00:00`), 1))) {
        for (let s = 0; s < JUMLAH_SLOT; s++) {
          const st = statusSlot(t, s, gts, kini, jeda)
          if (st === 'nanti' || st === 'dijeda') continue
          guardTour.total++
          if (st === 'sudah') guardTour.ok++
        }
      }
    }
    return kpiHsse({
      periode: p,
      now,
      apar: kondisiSemua(app.settings, app.daily.filter((d): d is AparRecord => d.kind === 'apar'), todayIso(now)),
      insiden: app.daily.filter((d): d is InsidenRecord => d.kind === 'insiden'),
      henti: semuaHenti(app.daily, app.reports, app.settings),
      guardTour,
    })
  }
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(periodeSebelum(periode)) : null, tren: app.loaded ? segmenPeriode(periode).map(hitung) : null }
}

/** KPI HSSE (Dashboard HSSE). */
export function KpiHsse({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiHsse(periode)
  return <KpiPanel judul="KPI HSSE" kpi={h.kini} lalu={h.lalu} tren={h.tren} className={className} />
}
