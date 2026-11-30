import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChipFilter } from '@/components/bongkaran/chip-filter'
import { DateFilter, inRange, useDateRange } from '@/components/bongkaran/date-filter'
import { Loading } from '@/components/bongkaran/load-state'
import { RecordTable, type Col } from '@/components/bongkaran/record-table'
import { GlassCard } from '@/components/ui/glass-card'
import { InfoHalaman } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso } from '@/lib/date'
import type { ReportSummary } from '@/lib/sop'
import { cn } from '@/lib/utils'

type Jenis = 'transport' | 'discharge'
type Dasar = 'supir' | 'nopol'
type Urut = 'liter' | 'persen'

/** Batas nilai wajar: 5% dari volume DO. */
const BATAS_WAJAR = 0.05

/** Nama supir & nopol ditulis bebas: disamakan (huruf besar, spasi dirapikan) agar satu orang/MT tidak terpecah. */
const kunciSupir = (s?: string) => (s ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
const kunciNopol = (s?: string) => (s ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
/** Nopol dibaca dengan spasi baku: AG1234XY → AG 1234 XY. */
const tampilNopol = (k: string) => k.replace(/^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(' '))

const liter = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { maximumFractionDigits: 0 })} L`
const persen = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const nada = (n: number) => (n < 0 ? 'text-error' : n > 0 ? 'text-on-tertiary-fixed-variant' : 'text-on-surface-variant')

interface Trip {
  r: ReportSummary
  nilai: number
}

interface Grup {
  kunci: string
  label: string
  trips: Trip[]
  total: number
  rata: number
  terbesar: number
  volume: number
  pct: number | null
  nLoss: number
  terkait: string[]
  /** Loss per produk, loss terbesar dulu. */
  perProduk: { produk: string; total: number; n: number }[]
}

/** Nilai loss satu bongkaran: transport = selisih liter kompartemen MT vs buku tera; discharge = selisih ATG vs stok teoritis. */
const nilaiDari = (r: ReportSummary, jenis: Jenis) => (jenis === 'transport' ? r.transportLoss : r.gainLoss)

/**
 * Delivery > Dashboard Losses: transport loss (di MT) dan discharge loss (saat bongkar ke tangki) per supir
 * atau per nopol MT, diurutkan dari loss terbesar. Hanya bongkaran yang sudah selesai (bukan draft).
 */
export function DashboardLosses() {
  const app = useApp()
  const [range, setRange] = useDateRange('month')
  const [jenis, setJenis] = useState<Jenis>('transport')
  const [dasar, setDasar] = useState<Dasar>('supir')
  const [urut, setUrut] = useState<Urut>('liter')
  const [produk, setProduk] = useState('semua')
  const [pilih, setPilih] = useState<string | null>(null)

  const selesai = useMemo(() => app.reports.filter((r) => r.status !== 'draft'), [app.reports])
  const daftarProduk = useMemo(() => [...new Set(selesai.map((r) => r.produk).filter(Boolean))].sort(), [selesai])

  // Nilai > 5% volume DO hampir pasti salah input (mis. liter diisi di kolom mm): tidak ikut dihitung, ditampilkan terpisah.
  const { trips, tidakWajar } = useMemo(() => {
    const semua = selesai
      .filter((r) => inRange(r.tanggal, range) && (produk === 'semua' || r.produk === produk))
      .flatMap((r): Trip[] => {
        const v = nilaiDari(r, jenis)
        return typeof v === 'number' && Number.isFinite(v) ? [{ r, nilai: v }] : []
      })
    const wajar = (t: Trip) => !t.r.volumeDO || Math.abs(t.nilai) <= t.r.volumeDO * BATAS_WAJAR
    return { trips: semua.filter(wajar), tidakWajar: semua.filter((t) => !wajar(t)) }
  }, [selesai, range, produk, jenis])

  const grup = useMemo<Grup[]>(() => {
    const peta = new Map<string, { trips: Trip[]; ejaan: Map<string, number> }>()
    for (const t of trips) {
      const kunci = dasar === 'supir' ? kunciSupir(t.r.namaDriver) : kunciNopol(t.r.nopol)
      const k = kunci || '(tanpa data)'
      const g = peta.get(k) ?? { trips: [] as Trip[], ejaan: new Map<string, number>() }
      g.trips.push(t)
      const asli = (dasar === 'supir' ? t.r.namaDriver : t.r.nopol)?.trim().replace(/\s+/g, ' ')
      if (asli) g.ejaan.set(asli, (g.ejaan.get(asli) ?? 0) + 1)
      peta.set(k, g)
    }
    const out = [...peta.entries()].map(([kunci, g]): Grup => {
      const total = g.trips.reduce((n, t) => n + t.nilai, 0)
      const volume = g.trips.reduce((n, t) => n + (t.r.volumeDO ?? 0), 0)
      const terkait = [...new Set(g.trips.map((t) => (dasar === 'supir' ? tampilNopol(kunciNopol(t.r.nopol)) : kunciSupir(t.r.namaDriver))).filter(Boolean))]
      const pp = new Map<string, { total: number; n: number }>()
      for (const t of g.trips) {
        const x = pp.get(t.r.produk || '-') ?? { total: 0, n: 0 }
        x.total += t.nilai
        x.n++
        pp.set(t.r.produk || '-', x)
      }
      const perProduk = [...pp.entries()].map(([produk, x]) => ({ produk, ...x })).sort((a, b) => a.total - b.total)
      // Label: ejaan yang paling sering dipakai.
      const ejaan = [...g.ejaan.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      return {
        kunci,
        label: dasar === 'nopol' && kunci !== '(tanpa data)' ? tampilNopol(kunci) : (ejaan ?? kunci),
        trips: [...g.trips].sort((a, b) => a.nilai - b.nilai),
        total,
        rata: total / g.trips.length,
        terbesar: Math.min(...g.trips.map((t) => t.nilai)),
        volume,
        pct: volume ? (total / volume) * 100 : null,
        nLoss: g.trips.filter((t) => t.nilai < 0).length,
        terkait,
        perProduk,
      }
    })
    const nilaiUrut = (g: Grup) => (urut === 'persen' ? (g.pct ?? 0) : g.total)
    return out.sort((a, b) => nilaiUrut(a) - nilaiUrut(b) || b.trips.length - a.trips.length)
  }, [trips, dasar, urut])

  if (!app.loaded) return <Loading />

  const total = trips.reduce((n, t) => n + t.nilai, 0)
  const volume = trips.reduce((n, t) => n + (t.r.volumeDO ?? 0), 0)
  const nLoss = trips.filter((t) => t.nilai < 0).length
  const terburuk = trips.length ? trips.reduce((a, b) => (b.nilai < a.nilai ? b : a)) : null
  const tanpaData = selesai.filter((r) => inRange(r.tanggal, range) && (produk === 'semua' || r.produk === produk)).length - trips.length - tidakWajar.length
  const namaJenis = jenis === 'transport' ? 'Transport loss' : 'Discharge loss'
  const namaDasar = dasar === 'supir' ? 'Supir MT' : 'Nopol MT'
  const top = grup.filter((g) => (urut === 'persen' ? (g.pct ?? 0) : g.total) < 0).slice(0, 10)
  const skala = Math.max(1, ...top.map((g) => Math.abs(urut === 'persen' ? (g.pct ?? 0) : g.total)))
  const dipilih = grup.find((g) => g.kunci === pilih) ?? null

  const cols: Col<Grup & { rank: number }>[] = [
    { header: 'Rank', cell: (g) => <span className="tabular font-bold">{g.rank}</span> },
    { header: namaDasar, cell: (g) => <span className="whitespace-nowrap font-semibold">{g.label}</span> },
    { header: 'Total', align: 'right', cell: (g) => <span className={cn('tabular whitespace-nowrap font-bold', nada(g.total))}>{liter(g.total)}</span> },
    {
      header: 'Produk',
      cell: (g) => (
        <span className="flex min-w-44 flex-col">
          {g.perProduk.map((x) => (
            <span key={x.produk} className="flex justify-between gap-space-sm whitespace-nowrap">
              <span>
                {x.produk} <span className="text-on-surface-variant">({x.n}×)</span>
              </span>
              <span className={cn('tabular font-semibold', nada(x.total))}>{liter(x.total)}</span>
            </span>
          ))}
        </span>
      ),
    },
    { header: '% dari DO', align: 'right', cell: (g) => <span className={cn('tabular whitespace-nowrap', g.pct !== null && nada(g.pct))}>{g.pct === null ? '-' : persen(g.pct)}</span> },
    { header: 'Bongkar', align: 'right', cell: (g) => <span className="tabular whitespace-nowrap">{g.trips.length}×{g.nLoss ? ` (${g.nLoss} loss)` : ''}</span> },
    { header: 'Rata-rata', align: 'right', cell: (g) => <span className={cn('tabular whitespace-nowrap', nada(g.rata))}>{liter(g.rata)}</span> },
    { header: 'Terbesar', align: 'right', cell: (g) => <span className={cn('tabular whitespace-nowrap', nada(g.terbesar))}>{liter(g.terbesar)}</span> },
    { header: dasar === 'supir' ? 'Nopol' : 'Supir', cell: (g) => <span className="line-clamp-2 min-w-40">{g.terkait.join(', ') || '-'}</span> },
  ]

  return (
    <div className="flex flex-col gap-space-md">
      <InfoHalaman judul="Dashboard Losses">
        <p>
          <b>Transport loss</b>: selisih liter isi kompartemen MT saat tiba dibanding buku tera (kepekaan × selisih mm), dijumlah semua kompartemen.
        </p>
        <p>
          <b>Discharge loss</b>: stok ATG setelah bongkar dikurangi stok teoritis (stok awal + volume DO − penjualan selama bongkar).
        </p>
        <p>Nilai negatif = loss, positif = gain. Hanya bongkaran yang sudah selesai. Nama supir dan nopol disamakan penulisannya (huruf besar, tanpa spasi berlebih) sebelum dijumlahkan.</p>
      </InfoHalaman>

      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div role="radiogroup" aria-label="Jenis loss" className="grid grid-cols-2 gap-1 rounded-md bg-surface-container-low p-1">
          {(['transport', 'discharge'] as const).map((j) => (
            <button
              key={j}
              type="button"
              role="radio"
              aria-checked={jenis === j}
              onClick={() => (setJenis(j), setPilih(null))}
              className={cn('min-h-11 rounded-[0.6rem] text-body-md font-semibold transition-colors', jenis === j ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant')}
            >
              {j === 'transport' ? 'Transport loss' : 'Discharge loss'}
            </button>
          ))}
        </div>
        <DateFilter id="loss-range" value={range} onChange={(r) => (setRange(r), setPilih(null))} />
        <ChipFilter label="Ranking berdasarkan" value={dasar} onChange={(v) => (setDasar(v), setPilih(null))} options={[{ value: 'supir' as const, label: 'Per supir' }, { value: 'nopol' as const, label: 'Per nopol MT' }]} />
        <ChipFilter label="Produk" value={produk} onChange={(v) => (setProduk(v), setPilih(null))} options={[{ value: 'semua', label: 'Semua produk' }, ...daftarProduk.map((p) => ({ value: p, label: p }))]} />
      </GlassCard>

      <div className="animate-entrance-2 grid grid-cols-2 gap-space-sm">
        <Angka judul={`Total ${namaJenis.toLowerCase()}`} nilai={trips.length ? liter(total) : '-'} sub={volume ? `${persen((total / volume) * 100)} dari volume DO` : undefined} tone={trips.length ? nada(total) : undefined} />
        <Angka judul="Bongkaran dengan loss" nilai={trips.length ? `${nLoss} dari ${trips.length}` : '-'} sub={trips.length ? `${Math.round((nLoss / trips.length) * 100)}% bongkaran` : undefined} />
        <Angka judul="Loss terbesar (1 bongkar)" nilai={terburuk ? liter(terburuk.nilai) : '-'} sub={terburuk ? `${terburuk.r.namaDriver || '-'} · ${tampilNopol(kunciNopol(terburuk.r.nopol))}` : undefined} tone={terburuk ? nada(terburuk.nilai) : undefined} />
        <Angka judul={dasar === 'supir' ? 'Supir tercatat' : 'MT tercatat'} nilai={String(grup.length)} sub={top.length ? `${grup.filter((g) => g.total < 0).length} dengan loss bersih` : undefined} />
      </div>

      {top.length > 0 && (
        <GlassCard level={2} className="animate-entrance-3 flex flex-col gap-space-sm p-space-md">
          <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
            <h2 className="text-body-lg font-bold text-on-surface">
              Grafik {namaJenis.toLowerCase()} per {dasar === 'supir' ? 'supir' : 'nopol'}
            </h2>
            <ChipFilter label="Urutkan" value={urut} onChange={setUrut} options={[{ value: 'liter' as const, label: 'Liter' }, { value: 'persen' as const, label: '% dari DO' }]} />
          </div>
          <ol className="flex flex-col gap-2">
            {top.map((g, i) => {
              const v = urut === 'persen' ? (g.pct ?? 0) : g.total
              return (
                <li key={g.kunci}>
                  <button type="button" onClick={() => setPilih(pilih === g.kunci ? null : g.kunci)} className="flex w-full flex-col gap-1 rounded-md px-1 py-1 text-left active:bg-surface-container-low" aria-expanded={pilih === g.kunci}>
                    <span className="flex items-baseline gap-2 text-body-sm">
                      <span className="tabular w-5 shrink-0 font-bold text-on-surface-variant">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold text-on-surface">{g.label}</span>
                      <span className="tabular shrink-0 font-bold text-on-surface">{urut === 'persen' ? persen(v) : liter(v)}</span>
                    </span>
                    <span className="ml-7 h-2.5 rounded-full bg-surface-container-high">
                      <span className="block h-full rounded-full bg-error" style={{ width: `${Math.max(2, (Math.abs(v) / skala) * 100)}%` }} />
                    </span>
                    <span className="ml-7 text-body-sm text-on-surface-variant">{g.perProduk.map((x) => `${x.produk} ${liter(x.total)}`).join(' · ')}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          <p className="text-body-sm text-on-surface-variant">Ketuk nama untuk melihat rincian bongkarannya.</p>
        </GlassCard>
      )}

      {dipilih && (
        <div className="animate-entrance-1">
          <RecordTable
            title={`Rincian ${dipilih.label}`}
            rows={dipilih.trips}
            total={dipilih.trips.length}
            rowKey={(t) => t.r.id}
            to={(t) => `/input/${encodeURIComponent(t.r.id)}`}
            empty="Tidak ada bongkaran."
            tabelDiHp
            cols={[
              { header: 'Tanggal', cell: (t) => <span className="tabular whitespace-nowrap">{`${formatTanggalIso(t.r.tanggal)} ${t.r.jam}`}</span> },
              { header: namaJenis, align: 'right', cell: (t) => <span className={cn('tabular whitespace-nowrap font-bold', nada(t.nilai))}>{liter(t.nilai)}</span> },
              { header: dasar === 'supir' ? 'Nopol' : 'Supir', cell: (t) => <span className="whitespace-nowrap">{dasar === 'supir' ? tampilNopol(kunciNopol(t.r.nopol)) : t.r.namaDriver || '-'}</span> },
              { header: 'Produk', cell: (t) => <span className="whitespace-nowrap">{t.r.produk}</span> },
              { header: 'Volume DO', align: 'right', cell: (t) => <span className="tabular whitespace-nowrap">{t.r.volumeDO ? `${t.r.volumeDO.toLocaleString('id-ID')} L` : '-'}</span> },
              { header: 'No. LO', cell: (t) => <span className="tabular whitespace-nowrap">{t.r.noLOs.join(', ') || '-'}</span> },
            ]}
          />
        </div>
      )}

      <div className="animate-entrance-4">
        <RecordTable
          title={`Top 10 ${namaJenis.toLowerCase()} per ${dasar === 'supir' ? 'supir' : 'nopol'}`}
          rows={grup.slice(0, 10).map((g, i) => ({ ...g, rank: i + 1 }))}
          total={grup.length}
          rowKey={(g) => g.kunci}
          onRow={(g) => setPilih(pilih === g.kunci ? null : g.kunci)}
          rowClass={(g) => (g.kunci === pilih ? 'bg-primary-fixed/50' : undefined)}
          empty="Belum ada bongkaran selesai pada filter ini."
          tabelDiHp
          cols={cols}
        />
      </div>

      {tidakWajar.length > 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-sm border border-amber-300 p-space-md">
          <span className="text-body-md font-bold text-amber-900">{tidakWajar.length} bongkaran perlu dicek, tidak ikut dihitung</span>
          <span className="text-body-sm text-on-surface-variant">Nilai {namaJenis.toLowerCase()} lebih dari 5% volume DO, kemungkinan salah input. Perbaiki di laporannya agar masuk ranking.</span>
          <ul className="flex flex-col divide-y divide-outline-variant/40">
            {tidakWajar.map((t) => (
              <li key={t.r.id}>
                <Link to={`/input/${encodeURIComponent(t.r.id)}`} className="flex min-h-11 items-center gap-space-sm py-1 text-body-sm active:bg-surface-container-low">
                  <span className="tabular whitespace-nowrap text-on-surface-variant">{formatTanggalIso(t.r.tanggal)}</span>
                  <span className="min-w-0 flex-1 truncate text-on-surface">
                    {t.r.namaDriver || '-'} · {tampilNopol(kunciNopol(t.r.nopol))}
                  </span>
                  <span className="tabular whitespace-nowrap font-bold text-amber-900">{liter(t.nilai)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {tanpaData > 0 && <p className="px-space-xs text-body-sm text-on-surface-variant">{tanpaData} bongkaran pada filter ini belum punya data {namaJenis.toLowerCase()} dan tidak dihitung.</p>}
      <Link to="/laporan/bongkaran" className="self-start px-space-xs text-body-sm font-semibold text-primary">
        Buka Arsip Pembongkaran MT
      </Link>
    </div>
  )
}

function Angka({ judul, nilai, sub, tone }: { judul: string; nilai: string; sub?: string; tone?: string }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-0.5 p-space-md">
      <span className="text-body-sm text-on-surface-variant">{judul}</span>
      <span className={cn('tabular text-headline-md font-bold', tone ?? 'text-on-surface')}>{nilai}</span>
      {sub && <span className="truncate text-body-sm text-on-surface-variant">{sub}</span>}
    </GlassCard>
  )
}
