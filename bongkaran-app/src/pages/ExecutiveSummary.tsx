import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Beaker, CircleCheck, FileDown, LoaderCircle, Ruler, ShieldAlert, Truck, TriangleAlert, Wallet, type LucideIcon } from 'lucide-react'
import { Loading } from '@/components/bongkaran/load-state'
import { useKpiFinance, useKpiHsse, useKpiOperation, type HasilKpi } from '@/components/dashboard/kpi-highlight'
import { labelPeriode, periodeDari, PilihPeriode, type PeriodeDashboard } from '@/components/dashboard/periode'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { daftarAnomali, KATEGORI_ANOMALI, type Anomali, type KategoriAnomali } from '@/lib/anomali'
import { useApp } from '@/lib/app-state'
import type { ClosingData } from '@/lib/closing'
import { addDays, formatTanggalIso, todayIso } from '@/lib/date'
import { ekspor } from '@/lib/ekspor'
import type { StatusKpi } from '@/lib/kpi'
import { grupLoss, ringkasLoss, tripLoss } from '@/lib/losses'
import { formKategori } from '@/lib/ops'
import type { PettyRecord } from '@/lib/petty'
import { useCatatan } from '@/lib/use-catatan'
import { useOps } from '@/lib/use-ops'
import { cn } from '@/lib/utils'

const IKON: Record<KategoriAnomali, LucideIcon> = { Kualitas: Beaker, Kuantitas: Ruler, HSSE: ShieldAlert, Finance: Wallet, Operation: Truck }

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
 * Menu Executive Summary: satu ringkasan seluruh dashboard untuk periode terpilih (status KPI per modul,
 * anomali per kategori utama) dan unduhan PDF Executive Summary.
 */
export function ExecutiveSummary() {
  const app = useApp()
  const toast = useToast()
  const [periode, setPeriode] = useState<PeriodeDashboard>(() => periodeDari('bulan'))
  const [kategori, setKategori] = useState<KategoriAnomali | 'semua'>('semua')
  const [busy, setBusy] = useState(false)
  const [buka, setBuka] = useState<Record<string, boolean>>({})
  const op = useKpiOperation(periode)
  const fin = useKpiFinance(periode)
  const hsse = useKpiHsse(periode)
  const { recs: ops } = useOps(periode.dari, periode.sampai)
  const { recs: closing } = useCatatan<ClosingData>('closing', periode.dari, periode.sampai)
  const [petty, setPetty] = useState<{ kunci: string; recs: PettyRecord[] } | null>(null)
  const kunci = `${app.spbuId}|${periode.dari}|${periode.sampai}`
  useEffect(() => {
    app.backend.listPetty(todayIso(addDays(new Date(`${periode.dari}T00:00:00`), -31)), periode.sampai).then(
      (recs) => setPetty({ kunci, recs }),
      () => setPetty({ kunci, recs: [] }),
    )
  }, [app.backend, kunci, periode.dari, periode.sampai])

  const anomali = useMemo<Anomali[]>(
    () =>
      app.loaded
        ? daftarAnomali({
            dari: periode.dari,
            sampai: periode.sampai,
            hariIni: todayIso(),
            daily: app.daily,
            reports: app.reports,
            rules: app.rules,
            settings: app.settings,
            ops,
            formRawat: formKategori(app.role, app.settings, 'rawat'),
            formHk: formKategori(app.role, app.settings, 'hk'),
            closing,
            petty: petty?.kunci === kunci ? petty.recs : null,
          })
        : [],
    [app.loaded, app.daily, app.reports, app.rules, app.settings, app.role, periode, ops, closing, petty, kunci],
  )

  if (!app.loaded) return <Loading />

  const semuaKpi = [op, fin, hsse].flatMap((h) => h.kini ?? [])
  const hitung = (st: StatusKpi) => semuaKpi.filter((k) => k.status === st).length
  const dinilai = semuaKpi.filter((k) => k.status !== 'kosong').length
  const skor = dinilai ? Math.round((hitung('ok') / dinilai) * 100) : null
  const tampil = kategori === 'semua' ? anomali : anomali.filter((a) => a.kategori === kategori)
  const perSub = new Map<string, Anomali[]>()
  for (const a of tampil) perSub.set(`${a.kategori}|${a.sub}`, [...(perSub.get(`${a.kategori}|${a.sub}`) ?? []), a])
  const siap = !!op.kini && !!fin.kini && !!hsse.kini

  const unduh = async () => {
    setBusy(true)
    try {
      await ekspor('Membuat Executive Summary', async (lapor) => {
        lapor(6, 'Mengumpulkan data')
        const pakai = (judul: string, h: HasilKpi) => (h.kini ? [{ judul, kini: h.kini, lalu: h.lalu, tren: h.tren }] : [])
        const dalam = (t: string) => t >= periode.dari && t <= periode.sampai
        const selesai = app.reports.filter((r) => r.status !== 'draft' && dalam(r.tanggal))
        const vol = (r: (typeof selesai)[number]) => r.terimaAktual ?? r.volumeDO ?? 0
        const perProduk = new Map<string, number>()
        for (const r of selesai) perProduk.set(r.produk || '-', (perProduk.get(r.produk || '-') ?? 0) + vol(r))
        const losses = (['transport', 'discharge'] as const).map((jenis) => {
          const { trips } = tripLoss(app.reports, (r) => dalam(r.tanggal), jenis)
          const ring = ringkasLoss(trips)
          return { judul: jenis === 'transport' ? 'Transport loss' : 'Discharge loss', total: ring.total, pct: ring.pct, n: ring.n, nLoss: ring.nLoss, top: grupLoss(trips, 'supir').filter((g) => g.total < 0).slice(0, 8) }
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
              produk: [...perProduk.entries()].map(([produk, volume]) => ({ produk, volume })).sort((a, b) => b.volume - a.volume),
            },
            modul: [...pakai('Operation, Delivery & Kualitas', op), ...pakai('Sales / Finance', fin), ...pakai('HSSE', hsse)],
            losses,
            anomali,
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

  return (
    <div className="flex flex-col gap-space-md">
      {/* Header glassmorph: latar gradasi brand dengan cahaya warna, panel kaca bening di atasnya. */}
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
            <KacaAngka label="Anomali" nilai={String(anomali.length)} sub={`${anomali.filter((a) => a.tingkat === 'tinggi').length} tingkat tinggi`} />
            <KacaAngka label="Di bawah target" nilai={String(hitung('anomali'))} sub="KPI" />
          </div>
          <PilihPeriode value={periode} onChange={setPeriode} className="w-full" />
          <Button size="lg" className="w-full bg-white text-[#0b2a6b] hover:bg-white/90" disabled={!siap || busy} onClick={() => void unduh()}>
            {busy || !siap ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileDown aria-hidden="true" />}
            Unduh Executive Summary (PDF)
          </Button>
        </div>
      </section>

      {/* Ringkasan per kategori */}
      <div role="radiogroup" aria-label="Kategori anomali" className="-mx-margin flex gap-space-xs overflow-x-auto px-margin pb-1 [scrollbar-width:none]">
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
              {k === 'semua' ? 'Semua' : k}
              <span className={cn('tabular rounded-full px-1.5 text-xs', aktif ? 'bg-white/25' : n ? 'bg-error-container text-on-error-container' : 'bg-emerald-50 text-emerald-700')}>{n}</span>
            </button>
          )
        })}
      </div>

      {kategori === 'semua' && (
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2 lg:grid-cols-3">
          {KATEGORI_ANOMALI.map((k) => {
            const isi = anomali.filter((a) => a.kategori === k.key)
            const tinggi = isi.filter((a) => a.tingkat === 'tinggi').length
            const Ic = IKON[k.key]
            return (
              <button key={k.key} type="button" onClick={() => setKategori(k.key)} className="flex items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm text-left shadow-sm ring-1 ring-outline-variant/40 active:scale-[0.99]">
                <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', isi.length ? (tinggi ? 'bg-error-container text-error' : 'bg-amber-50 text-amber-700') : 'bg-emerald-50 text-emerald-700')}>
                  <Ic aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-md font-bold text-on-surface">{k.key}</span>
                  <span className="truncate text-xs text-on-surface-variant">{k.desc}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className={cn('tabular text-headline-md font-bold leading-none', isi.length ? (tinggi ? 'text-error' : 'text-amber-700') : 'text-emerald-700')}>{isi.length}</span>
                  <span className="text-xs text-on-surface-variant">{tinggi ? `${tinggi} tinggi` : isi.length ? 'sedang' : 'nihil'}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Daftar anomali per sub kategori */}
      {tampil.length === 0 ? (
        <div className="flex items-center gap-space-sm rounded-2xl bg-emerald-50 p-space-md text-body-md font-semibold text-emerald-800">
          <CircleCheck aria-hidden="true" className="size-5" />
          Tidak ada anomali {kategori === 'semua' ? '' : `${kategori} `}pada periode ini.
        </div>
      ) : (
        [...perSub.entries()].sort((a, b) => KATEGORI_ANOMALI.findIndex((x) => x.key === a[0].split('|')[0]) - KATEGORI_ANOMALI.findIndex((x) => x.key === b[0].split('|')[0])).map(([k, isi]) => {
          const [kat, sub] = k.split('|')
          return (
            <section key={k} className="flex flex-col gap-space-xs rounded-2xl bg-surface-container-lowest p-space-md shadow-sm ring-1 ring-outline-variant/40">
              <h2 className="flex items-baseline justify-between gap-2">
                <span className="text-body-lg font-bold text-on-surface">{sub}</span>
                <span className="text-xs font-semibold text-on-surface-variant">
                  {kat} · {isi.length}
                </span>
              </h2>
              <ul className="flex flex-col divide-y divide-outline-variant/40">
                {isi.slice(0, buka[k] ? isi.length : 8).map((a, i) => (
                  <li key={i}>
                    <Link to={a.ke} className="flex min-h-12 items-start gap-space-sm py-2 active:bg-surface-container-low">
                      <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', a.tingkat === 'tinggi' ? 'bg-error' : 'bg-amber-400')} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-body-sm font-semibold text-on-surface">{a.judul}</span>
                        <span className="text-xs text-on-surface-variant">{a.detail}</span>
                      </span>
                      <span className="tabular shrink-0 text-xs text-on-surface-variant">{formatTanggalIso(a.tanggal)}</span>
                      <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-on-surface-variant" />
                    </Link>
                  </li>
                ))}
              </ul>
              {isi.length > 8 && (
                <button type="button" onClick={() => setBuka((b) => ({ ...b, [k]: !b[k] }))} className="min-h-11 self-start text-body-sm font-semibold text-primary">
                  {buka[k] ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${isi.length})`}
                </button>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}

function KacaAngka({ label, nilai, sub }: { label: string; nilai: string; sub: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-inset ring-white/20">
      <span className="truncate text-xs text-white/75">{label}</span>
      <span className="tabular text-headline-md font-bold leading-tight">{nilai}</span>
      <span className="truncate text-[11px] text-white/70">{sub}</span>
    </div>
  )
}
