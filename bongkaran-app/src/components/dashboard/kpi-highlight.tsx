import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, CircleAlert, CircleCheck, CircleDashed, Minus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { KOBALT } from '@/lib/warna-produk'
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
import { capaianKpi, kpiFinance, kpiHsse, kpiOperation, periodeSebelum, type Kpi, type ModulKpi, type Periode, type StatusKpi } from '@/lib/kpi'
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
  pengingat: { warna: '#e9a31b', chip: 'bg-amber-50 text-amber-900', label: 'Mendekati target', ikon: TriangleAlert },
  anomali: { warna: '#b8312f', chip: 'bg-error-container/50 text-error', label: 'Di bawah target', ikon: CircleAlert },
  kosong: { warna: '#c9d0dc', chip: 'bg-surface-container-high text-on-surface-variant', label: 'Belum ada data', ikon: CircleDashed },
}
const URUT_STATUS: StatusKpi[] = ['ok', 'pengingat', 'anomali', 'kosong']

function ChipStatus({ s, ringkas }: { s: StatusKpi; ringkas?: boolean }) {
  const n = NADA[s]
  const Ikon = n.ikon
  return (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', n.chip)}>
      <Ikon aria-hidden="true" className="size-3" />
      {ringkas ? n.label.replace(' target', '') : n.label}
    </span>
  )
}

/** Target ringkas untuk kartu, mis. "100% (maks. 10:00)" → "100%". */
const targetSingkat = (t: string) => t.replace(/\s*\(.*\)\s*$/, '')

/** Pie progres KPI: jalur cekung, isi berwarna status, nilai di tengah. */
function PieProgres({ persen, warna, children, ukuran = 88 }: { persen: number | null; warna: string; children: ReactNode; ukuran?: number }) {
  const id = useId()
  const r = 40
  const K = 2 * Math.PI * r
  return (
    <span className="relative flex shrink-0 items-center justify-center rounded-full" style={{ width: ukuran, height: ukuran }}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full -rotate-90 overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor={`color-mix(in srgb, ${warna} 62%, white)`} />
            <stop offset="1" stopColor={warna} />
          </linearGradient>
        </defs>
        <circle cx={50} cy={50} r={r} fill="none" stroke="var(--surface-container-high)" strokeWidth={14} />
        {!!persen && (
          <circle cx={50} cy={50} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={14} strokeLinecap={persen < 100 ? 'round' : 'butt'} strokeDasharray={`${(persen / 100) * K} ${K}`} className="pie-progres" style={{ filter: `drop-shadow(0 2px 4px color-mix(in srgb, ${warna} 45%, transparent))` }} />
        )}
      </svg>
      <span className="tabular relative px-3 text-center font-bold leading-tight text-on-surface">{children}</span>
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
      className={cn('tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold', x.d === 0 ? 'bg-surface-container-high text-on-surface-variant' : x.baik ? 'bg-emerald-50 text-emerald-800' : 'bg-error-container/50 text-error')}
    >
      <Ikon aria-hidden="true" className="size-3" />
      {teks}
    </span>
  )
}

/** Kartu KPI: judul, pie progres dengan nilai di tengah, status, lalu rincian & target. */
function KartuKpi({ k, lalu, onBuka }: { k: Kpi; lalu?: Kpi; onBuka: () => void }) {
  const n = NADA[k.status]
  return (
    <button type="button" onClick={onBuka} aria-label={`${k.label}: ${k.nilai}, target ${k.target}, ${n.label}`} className="glass-1 flex flex-col items-center gap-1.5 rounded-lg p-space-sm text-center active:scale-[0.98]">
      <span className="flex min-h-10 w-full items-center justify-center text-body-sm font-semibold leading-snug text-on-surface">{k.label}</span>
      <PieProgres persen={capaianKpi(k)} warna={n.warna}>
        <span className={k.nilai.length > 6 ? 'text-body-sm' : 'text-[17px]'}>{k.nilai}</span>
      </PieProgres>
      <span className="flex flex-wrap items-center justify-center gap-1">
        <ChipStatus s={k.status} ringkas />
        <PilDelta k={k} lalu={lalu} />
      </span>
      <span className="text-xs leading-snug text-on-surface-variant">
        {k.rincian}
        <span className="block">Target {targetSingkat(k.target)}</span>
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
export function KpiPanel({ judul, kpi, lalu, className }: { judul: string; kpi: Kpi[] | null; lalu?: Kpi[] | null; className?: string }) {
  const [detail, setDetail] = useState<Kpi | null>(null)
  const grup = URUT_MODUL.map((m) => ({ m, isi: (kpi ?? []).filter((k) => k.modul === m) })).filter((g) => g.isi.length)
  // Bawaan: modul pertama yang punya KPI merah terbuka; sisanya ringkas (tidak menumpuk).
  const awal = grup.find((g) => g.isi.some((k) => k.status === 'anomali'))?.m ?? grup[0]?.m
  const [buka, setBuka] = useState<Set<ModulKpi> | null>(null)
  const terbuka = buka ?? new Set(awal ? [awal] : [])
  const capai = kpi?.filter((k) => k.status === 'ok').length ?? 0
  const dinilai = kpi?.filter((k) => k.status !== 'kosong').length ?? 0
  const lalu1 = (id: string) => lalu?.find((x) => x.id === id)
  return (
    <GlassCard level={2} className={cn('flex flex-col gap-space-sm p-space-md', className)}>
      <div className="flex items-center gap-space-sm">
        <PieProgres ukuran={60} persen={kpi !== null && dinilai > 0 ? (capai / dinilai) * 100 : null} warna={KOBALT}>
          <span className="text-body-sm">{kpi !== null && dinilai > 0 ? `${Math.round((capai / dinilai) * 100)}%` : '-'}</span>
        </PieProgres>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-md font-bold text-on-surface">{judul}</span>
          <span className="text-body-sm text-on-surface-variant">{kpi === null ? 'Menghitung…' : `${capai} dari ${dinilai} KPI capai target`}</span>
        </div>
        <InfoPop judul="Model KPI">
          <p>KPI dihitung otomatis dari data aplikasi untuk periode yang dipilih, dibanding target dan periode sebelumnya (pil +/−: hijau membaik, merah memburuk, abu-abu tetap). Lingkaran terisi sesuai persen capaian; untuk losses dan waktu, penuh berarti target tercapai.</p>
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
                <span className="tabular inline-flex items-center gap-1 rounded-full bg-error-container/50 px-2 py-0.5 text-xs font-semibold text-error">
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
                  <KartuKpi key={k.id} k={k} lalu={lalu1(k.id)} onBuka={() => setDetail(k)} />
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

/** KPI satu modul: periode terpilih dan periode sebelumnya (sama panjang). */
export interface HasilKpi {
  kini: Kpi[] | null
  lalu: Kpi[] | null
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
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(lalu) : null }
}

/** KPI Operation, Delivery & Kualitas (Dashboard Operation). */
export function KpiOperation({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiOperation(periode)
  return <KpiPanel judul="KPI Operation, Delivery & Kualitas" kpi={h.kini} lalu={h.lalu} className={className} />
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
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(lalu) : null }
}

/** KPI Sales / Finance (Dashboard Sales). */
export function KpiFinance({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiFinance(periode)
  return <KpiPanel judul="KPI Sales / Finance" kpi={h.kini} lalu={h.lalu} className={className} />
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
  return { kini: app.loaded ? hitung(periode) : null, lalu: app.loaded ? hitung(periodeSebelum(periode)) : null }
}

/** KPI HSSE (Dashboard HSSE). */
export function KpiHsse({ periode, className }: { periode: Periode; className?: string }) {
  const h = useKpiHsse(periode)
  return <KpiPanel judul="KPI HSSE" kpi={h.kini} lalu={h.lalu} className={className} />
}
