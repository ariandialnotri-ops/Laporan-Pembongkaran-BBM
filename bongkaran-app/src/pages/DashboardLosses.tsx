import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChipFilter } from '@/components/bongkaran/chip-filter'
import { DateFilter, inRange, useDateRange } from '@/components/bongkaran/date-filter'
import { Loading } from '@/components/bongkaran/load-state'
import { RecordTable, type Col } from '@/components/bongkaran/record-table'
import { GlassCard } from '@/components/ui/glass-card'
import { InfoHalaman, InfoPop } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso } from '@/lib/date'
import { DivergingBars, TrendChart } from '@/components/dashboard/charts'
import { HARIAN_MAKS, jumlahHari, kelompokPeriode } from '@/components/dashboard/periode'
import { todayIso } from '@/lib/date'
import { grupLoss, kunciNopol, literBertanda, persenBertanda, ringkasLoss, tampilNopol, tripLoss, type DasarLoss, type GrupLoss, type JenisLoss, type UrutLoss } from '@/lib/losses'
import { cn } from '@/lib/utils'

type Jenis = JenisLoss
type Dasar = DasarLoss
type Urut = UrutLoss
type Grup = GrupLoss

const liter = literBertanda
const persen = persenBertanda
const nada = (n: number) => (n < 0 ? 'text-error' : n > 0 ? 'text-on-tertiary-fixed-variant' : 'text-on-surface-variant')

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
  const { trips, tidakWajar } = useMemo(() => tripLoss(selesai, (r) => inRange(r.tanggal, range) && (produk === 'semua' || r.produk === produk), jenis), [selesai, range, produk, jenis])
  const grup = useMemo<Grup[]>(() => grupLoss(trips, dasar, urut), [trips, dasar, urut])

  if (!app.loaded) return <Loading />

  const { total, volume, nLoss, terburuk } = ringkasLoss(trips)
  // Tren loss per hari (≤ 14 hari) atau per pekan; titik tanpa bongkaran dibiarkan kosong (bukan nol).
  const tglTrip = trips.map((t) => t.r.tanggal).sort()
  const periodeTren = { dari: range.from || tglTrip[0] || todayIso(), sampai: range.to && range.to < todayIso() ? range.to : todayIso() }
  const jumlahTren = kelompokPeriode(periodeTren, trips.map((t) => ({ tanggal: t.r.tanggal, value: 1 })))
  const tren = kelompokPeriode(periodeTren, trips.map((t) => ({ tanggal: t.r.tanggal, value: t.nilai }))).map((x, i) => ({ ...x, value: jumlahTren[i]?.value ? Math.round(x.value * 10) / 10 : null }))
  const tanpaData = selesai.filter((r) => inRange(r.tanggal, range) && (produk === 'semua' || r.produk === produk)).length - trips.length - tidakWajar.length
  const namaJenis = jenis === 'transport' ? 'Transport loss' : 'Discharge loss'
  const namaDasar = dasar === 'supir' ? 'Supir MT' : 'Nopol MT'
  const top = grup.filter((g) => (urut === 'persen' ? (g.pct ?? 0) : g.total) < 0).slice(0, 10)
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

      {trips.length > 0 && (
        <GlassCard level={2} className="animate-entrance-3 flex flex-col gap-space-sm p-space-md">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-body-lg font-bold text-on-surface">
              Tren {namaJenis.toLowerCase()} per {jumlahHari(periodeTren) > HARIAN_MAKS ? 'pekan' : 'hari'}
            </h2>
            <InfoPop judul="Membaca grafik tren">
              <p>Di bawah garis nol = loss, di atas = gain.</p>
              <p>Titik kosong: tidak ada bongkaran pada hari/pekan itu.</p>
            </InfoPop>
          </div>
          <TrendChart data={tren} label={`Tren ${namaJenis.toLowerCase()}`} format={liter} warna="#2a78d6" warnaNegatif="#d03b3b" />
        </GlassCard>
      )}

      {top.length > 0 && (
        <GlassCard level={2} className="animate-entrance-3 flex flex-col gap-space-sm p-space-md">
          <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
            <h2 className="text-body-lg font-bold text-on-surface">
              Grafik {namaJenis.toLowerCase()} per {dasar === 'supir' ? 'supir' : 'nopol'}
            </h2>
            <ChipFilter label="Urutkan" value={urut} onChange={setUrut} options={[{ value: 'liter' as const, label: 'Liter' }, { value: 'persen' as const, label: '% dari DO' }]} />
          </div>
          <DivergingBars
            label={`Grafik ${namaJenis.toLowerCase()} per ${dasar === 'supir' ? 'supir' : 'nopol'}`}
            data={top.map((g) => ({ kunci: g.kunci, label: g.label, value: urut === 'persen' ? (g.pct ?? 0) : g.total, sub: g.perProduk.map((x) => `${x.produk} ${liter(x.total)}`).join(' · ') }))}
            format={urut === 'persen' ? persen : liter}
            aktif={pilih}
            onPilih={(k) => setPilih(pilih === k ? null : k)}
          />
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
