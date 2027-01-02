import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChipFilter } from '@/components/bongkaran/chip-filter'
import { DateFilter, inRange, useDateRange } from '@/components/bongkaran/date-filter'
import { Loading } from '@/components/bongkaran/load-state'
import { RecordTable, type Col } from '@/components/bongkaran/record-table'
import { GlassCard } from '@/components/ui/glass-card'
import { InfoHalaman, InfoPop } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import { addDays, formatTanggalIso } from '@/lib/date'
import { Choice } from '@/components/bongkaran/form-bits'
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import { DivergingBars, KolomDuaArah, SebaranChart, TrendChart, warnaProduk } from '@/components/dashboard/charts'
import { HARIAN_MAKS, jumlahHari, kelompokPeriode } from '@/components/dashboard/periode'
import { todayIso } from '@/lib/date'
import { grupLoss, kunciNopol, literBertanda, persenBertanda, ringkasLoss, tampilNopol, tripLoss, type DasarLoss, type GrupLoss, type JenisLoss, type UrutLoss } from '@/lib/losses'
import { kelasPil } from '@/lib/gaya-pilihan'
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
  const [mode, setMode] = useState<'harian' | 'kumulatif'>('harian')
  const navigate = useNavigate()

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
  // Loss berjalan: jumlah sejak awal periode.
  const kumulatif = tren.reduce<{ label: string; judul: string; value: number }[]>((a, x) => [...a, { label: x.label, judul: `s.d. ${x.judul}`, value: Math.round(((a[a.length - 1]?.value ?? 0) + (x.value ?? 0)) * 10) / 10 }], [])
  // Periode sebelumnya sama panjang; dibandingkan dalam % DO karena volumenya bisa berbeda.
  const hariPeriode = jumlahHari(periodeTren)
  const mundur = (t: string) => todayIso(addDays(new Date(`${t}T00:00:00`), -hariPeriode))
  const lalu = range.from ? ringkasLoss(tripLoss(selesai, (r) => r.tanggal >= mundur(periodeTren.dari) && r.tanggal <= mundur(periodeTren.sampai) && (produk === 'semua' || r.produk === produk), jenis).trips) : null
  const pct = volume ? (total / volume) * 100 : null
  const beda = pct !== null && lalu?.pct != null && lalu.n ? Math.round((pct - lalu.pct) * 100) / 100 : null
  const perProduk = grupProduk(trips)
  const batas = app.rules.batasLossL
  const lewatBatas = trips.filter((t) => Math.abs(t.nilai) > batas).length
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

      <div className="animate-entrance-1 flex flex-col gap-space-sm">
        <Choice label="Jenis loss" value={jenis} onChange={(j) => (setJenis(j), setPilih(null))} options={[{ value: 'transport', label: 'Transport loss' }, { value: 'discharge', label: 'Discharge loss' }]} />
        <DateFilter id="loss-range" value={range} onChange={(r) => (setRange(r), setPilih(null))} />
        <ChipFilter label="Produk" value={produk} onChange={(v) => (setProduk(v), setPilih(null))} options={[{ value: 'semua', label: 'Semua produk' }, ...daftarProduk.map((p) => ({ value: p, label: p }))]} />
      </div>

      <GlassCard level={2} aria-label={`Ringkasan ${namaJenis.toLowerCase()}`} className="animate-entrance-2 flex flex-col gap-space-md p-space-md">
        <div className="flex flex-col gap-1.5">
          <span className="flex items-center justify-between gap-2 text-body-md font-semibold text-on-surface-variant">
            Total {namaJenis.toLowerCase()}
            <InfoPop judul="Membaca grafik">
              <p>Merah ke bawah = loss, biru ke atas = gain.</p>
              <p>Tanpa kolom: tidak ada bongkaran pada {hariPeriode > HARIAN_MAKS ? 'pekan' : 'hari'} itu. Berjalan = jumlah sejak awal periode.</p>
            </InfoPop>
          </span>
          <span className="tabular text-[2.5rem] font-bold leading-none tracking-tight text-on-surface">{trips.length ? liter(total) : '-'}</span>
          <span className="flex flex-wrap items-center gap-x-space-sm gap-y-1 text-body-sm">
            {pct !== null && <span className="tabular text-on-surface-variant">{persen(pct)} dari DO</span>}
            {beda !== null && (
              <span className={cn('tabular flex items-center gap-0.5 font-semibold', beda < 0 ? 'text-error' : beda > 0 ? 'text-emerald-800' : 'text-on-surface-variant')}>
                {beda === 0 ? null : beda < 0 ? <ArrowDownRight aria-hidden="true" className="size-4" /> : <ArrowUpRight aria-hidden="true" className="size-4" />}
                {beda === 0 ? 'Sama dengan periode lalu' : `${Math.abs(beda).toLocaleString('id-ID', { minimumFractionDigits: 2 })} poin ${beda < 0 ? 'lebih buruk' : 'lebih baik'} dari periode lalu`}
              </span>
            )}
          </span>
        </div>
        {trips.length > 0 && (
          <>
            <div role="radiogroup" aria-label="Tampilan grafik" className="flex gap-1.5">
              {(
                [
                  ['harian', hariPeriode > HARIAN_MAKS ? 'Per pekan' : 'Per hari'],
                  ['kumulatif', 'Berjalan'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={kelasPil(mode === k)}>
                  {l}
                </button>
              ))}
            </div>
            {mode === 'harian' ? (
              <KolomDuaArah label={`${namaJenis} per ${hariPeriode > HARIAN_MAKS ? 'pekan' : 'hari'}`} format={liter} data={tren.map((x, i) => ({ ...x, sub: jumlahTren[i]?.value ? `${jumlahTren[i].value} bongkaran` : undefined }))} />
            ) : (
              <TrendChart data={kumulatif} label={`${namaJenis} berjalan`} format={liter} warnaNegatif="#d03b3b" ringkas={false} />
            )}
            <dl className="grid grid-cols-3 gap-space-sm border-t border-outline-variant/60 pt-space-sm">
              {(
                [
                  ['Loss', `${nLoss} dari ${trips.length}`],
                  [`Lewat ±${batas} L`, String(lewatBatas)],
                  ['Terbesar', terburuk && terburuk.nilai < 0 ? liter(terburuk.nilai) : '-'],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex flex-col">
                  <dt className="text-xs text-on-surface-variant">{k}</dt>
                  <dd className="tabular text-body-lg font-bold text-on-surface">{v}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </GlassCard>

      {trips.length > 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          <h2 className="text-body-lg font-bold text-on-surface">Sebaran tiap bongkaran</h2>
          <p className="text-body-sm text-on-surface-variant">Pita hijau = dalam batas ±{batas} L. Ketuk titik dua kali untuk membuka laporan.</p>
          <SebaranChart label={`Sebaran ${namaJenis.toLowerCase()}`} format={liter} batas={batas} warnaBaris={warnaProduk} onPilih={(id) => navigate(`/input/${encodeURIComponent(id)}`)} data={perProduk.flatMap((g) => g.trips.map((t) => ({ kunci: t.r.id, baris: g.produk, value: t.nilai, judul: `${formatTanggalIso(t.r.tanggal)}, ${tampilNopol(kunciNopol(t.r.nopol))}`, sub: t.r.namaDriver })))} />
          <ul className="flex flex-col divide-y divide-outline-variant/40 border-t border-outline-variant/40">
            {perProduk.map((g, i) => (
              <li key={g.produk} className="flex min-h-11 items-center gap-2 py-1 text-body-md">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: warnaProduk(g.produk, i) }} />
                <span className="min-w-0 flex-1 text-on-surface">{g.produk}</span>
                <span className="tabular text-body-sm text-on-surface-variant">{g.pct === null ? '' : persen(g.pct)}</span>
                <span className={cn('tabular w-24 text-right font-bold', nada(g.total))}>{liter(g.total)}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {trips.length > 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          <h2 className="text-body-lg font-bold text-on-surface">Loss terbesar</h2>
          <div className="grid grid-cols-2 gap-space-xs">
            <Choice label="Ranking berdasarkan" value={dasar} onChange={(v) => (setDasar(v), setPilih(null))} options={[{ value: 'supir', label: 'Supir' }, { value: 'nopol', label: 'Nopol' }]} />
            <Choice label="Urutkan" value={urut} onChange={setUrut} options={[{ value: 'liter', label: 'Liter' }, { value: 'persen', label: '% DO' }]} />
          </div>
          {top.length ? (
            <DivergingBars
              label={`${namaJenis} terbesar per ${dasar}`}
              data={top.map((g) => ({ kunci: g.kunci, label: g.label, value: urut === 'persen' ? (g.pct ?? 0) : g.total, sub: `${g.trips.length} bongkaran, ${g.nLoss} loss · ${g.perProduk.map((x) => `${x.produk} ${liter(x.total)}`).join(', ')}` }))}
              format={urut === 'persen' ? persen : liter}
              aktif={pilih}
              onPilih={(k) => setPilih(pilih === k ? null : k)}
            />
          ) : (
            <span className="text-body-md text-on-surface-variant">Tidak ada {dasar} dengan loss bersih pada periode ini.</span>
          )}
        </GlassCard>
      )}
      {!trips.length && <GlassCard className="p-space-md text-body-md text-on-surface-variant">Belum ada bongkaran selesai pada filter ini.</GlassCard>}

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

      {grup.length > 0 && (
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1 px-space-xs text-body-md font-semibold text-primary">
            <ChevronRight aria-hidden="true" className="size-5 transition-transform group-open:rotate-90" />
            Tabel lengkap per {dasar}
          </summary>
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
        </details>
      )}

      {tidakWajar.length > 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-sm border border-amber-300 p-space-md">
          <span className="text-body-md font-bold text-amber-900">{tidakWajar.length} bongkaran perlu dicek, tidak ikut dihitung</span>
          <span className="text-body-sm text-on-surface-variant">Nilai {namaJenis.toLowerCase()} di atas 5% DO, kemungkinan salah input. Perbaiki di laporannya.</span>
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

/** Loss per produk, terbesar dulu. */
function grupProduk(trips: ReturnType<typeof tripLoss>['trips']) {
  const peta = new Map<string, typeof trips>()
  for (const t of trips) peta.set(t.r.produk || '-', [...(peta.get(t.r.produk || '-') ?? []), t])
  return [...peta.entries()].map(([produk, x]) => ({ produk, trips: x, ...ringkasLoss(x) })).sort((a, b) => a.total - b.total)
}
