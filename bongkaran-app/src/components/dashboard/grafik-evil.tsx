import { useId, useMemo } from 'react'
import { ReferenceLine, Tooltip as RTooltip } from 'recharts'
import { EvilAreaChart } from '@/components/evilcharts/charts/recharts-area-chart'
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart'
import { EvilPieChart } from '@/components/evilcharts/charts/recharts-pie-chart'
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart'

/**
 * Grafik HERMES di atas komponen EvilCharts (MIT, src/components/evilcharts). Dimuat malas dari charts.tsx
 * karena Recharts & Motion cukup besar.
 */

interface Titik {
  label: string
  judul?: string
  value: number | null
  sub?: string
}
type Baris = { i: number; label: string; judul: string; nilai: number | null; naik: number; turun: number; sub: string }

const ACUAN = '#555961'
const gaya = 'size-full aspect-auto [&_.recharts-surface]:overflow-visible'
const teksSumbu = { fontSize: 12, fill: 'var(--on-surface-variant)' }

const keBaris = (data: Titik[]): Baris[] =>
  data.map((d, i) => ({ i, label: d.label, judul: d.judul ?? d.label, nilai: d.value, naik: Math.max(0, d.value ?? 0), turun: Math.min(0, d.value ?? 0), sub: d.sub ?? '' }))

/** Kartu nilai bergaya kaca buram saat titik disentuh. */
function Kartu({ active, payload, format, warna, warnaNegatif, kosong }: { active?: boolean; payload?: readonly { payload?: Baris }[]; format: (v: number) => string; warna: string; warnaNegatif: string; kosong: string }) {
  const b = payload?.[0]?.payload
  if (!active || !b) return null
  return (
    <div className="rounded-md border border-white bg-surface-container-lowest/90 px-3 py-2 shadow-[0_10px_26px_rgba(84,70,50,0.24)] backdrop-blur-sm">
      <span className="block text-xs text-on-surface-variant">{b.judul}</span>
      <span className="tabular flex items-center gap-1.5 whitespace-nowrap text-body-lg font-bold text-on-surface">
        {b.nilai !== null && <span aria-hidden="true" className="h-3.5 w-1 rounded-full" style={{ background: b.nilai < 0 ? warnaNegatif : warna }} />}
        {b.nilai === null ? kosong : format(b.nilai)}
      </span>
      {b.sub && <span className="block text-xs text-on-surface-variant">{b.sub}</span>}
    </div>
  )
}

interface PropGrafik {
  data: Titik[]
  warna: string
  warnaNegatif: string
  /** Format angka sumbu (tanpa satuan). */
  sumbu: (v: number) => string
  format: (v: number) => string
  label: string
  acuan: number[]
  kosong?: string
}

const ringkasan = (label: string, data: Titik[], format: (v: number) => string) => `${label}: ${data.map((d) => `${d.judul ?? d.label} ${d.value === null ? 'tidak ada data' : format(d.value)}`).join(', ')}`
/** Tanda sumbu dibulatkan agar tidak muncul pecahan panjang. */
const rapi = (f: (v: number) => string) => (v: number) => f(Math.round(v * 100) / 100 || 0)

export function BatangEvil({ data, warna, warnaNegatif, sumbu, format, label, acuan, kosong = 'Tidak ada data' }: PropGrafik) {
  const baris = useMemo(() => keBaris(data), [data])
  const config = { naik: { label, colors: { light: [`color-mix(in srgb, ${warna} 62%, white)`, warna] } }, turun: { label, colors: { light: [`color-mix(in srgb, ${warnaNegatif} 62%, white)`, warnaNegatif] } } } satisfies ChartConfig
  const adaTurun = data.some((d) => (d.value ?? 0) < 0)
  const adaNaik = data.some((d) => (d.value ?? 0) > 0)
  const bulat = data.every((d) => Number.isInteger(d.value ?? 0))
  return (
    <div role="img" aria-label={ringkasan(label, data, format)} className="size-full">
      <EvilBarChart data={baris} config={config} stackType="stacked" barRadius={7} className={gaya} backgroundVariant="dots" chartProps={{ margin: { top: 10, right: 4, bottom: 0, left: 0 }, maxBarSize: 30 }}>
        <EvilBarChart.Grid stroke="var(--outline-variant)" strokeOpacity={0.55} />
        <EvilBarChart.XAxis dataKey="i" tickFormatter={(i: number) => baris[i]?.label ?? ''} tick={teksSumbu} minTickGap={10} />
        <EvilBarChart.YAxis tickFormatter={rapi(sumbu)} tick={teksSumbu} tickCount={5} allowDecimals={!bulat} tickMargin={4} />
        {adaTurun && <ReferenceLine y={0} stroke="var(--outline)" strokeWidth={1.25} />}
        {acuan.map((v, i) => (
          <ReferenceLine key={i} y={v} stroke={ACUAN} strokeDasharray={i ? '2 3' : '6 4'} strokeWidth={1.5} ifOverflow="extendDomain" />
        ))}
        <RTooltip cursor={{ fill: 'var(--primary)', fillOpacity: 0.07, radius: 10 } as object} content={(p) => <Kartu active={p.active} payload={p.payload as never} format={format} warna={warna} warnaNegatif={warnaNegatif} kosong={kosong} />} />
        {(adaNaik || !adaTurun) && <EvilBarChart.Bar dataKey="naik" variant="default" glowing={data.length <= 14} enableHoverHighlight />}
        {adaTurun && <EvilBarChart.Bar dataKey="turun" variant="default" glowing={data.length <= 14} enableHoverHighlight />}
      </EvilBarChart>
    </div>
  )
}

export function TrenEvil({ data, warna, warnaNegatif, sumbu, format, label, acuan }: PropGrafik) {
  const id = useId().replace(/:/g, '')
  const baris = useMemo(() => keBaris(data), [data])
  const config = { nilai: { label, colors: { light: [`color-mix(in srgb, ${warna} 62%, white)`, warna] } } } satisfies ChartConfig
  const angka = data.flatMap((d) => (d.value === null ? [] : [d.value]))
  const maks = Math.max(...angka)
  const min = Math.min(...angka)
  const negatif = min < 0
  // Warna berganti tepat di garis nol. Kotak garis = rentang data, kotak area = rentang data + nol.
  const nolGaris = maks <= 0 ? 0 : min >= 0 ? 1 : maks / (maks - min)
  const nolArea = Math.max(0, maks) / (Math.max(0, maks) - Math.min(0, min) || 1)
  // Garis rata: gradien tidak tergambar pada kotak setinggi nol, jadi dipakai warna polos.
  const garis = maks === min ? (min < 0 ? warnaNegatif : warna) : negatif ? `url(#${id}g)` : undefined
  // Titik mengikuti warna sisi nolnya (loss merah, gain kobalt).
  const titik = (r: number) => (d: { cx?: number; cy?: number; index?: number; payload?: Baris }) =>
    d.cx === undefined || d.cy === undefined || d.payload?.nilai == null ? <g key={d.index} /> : <circle key={d.index} cx={d.cx} cy={d.cy} r={r} fill="var(--glass-2-bg)" stroke={d.payload.nilai < 0 ? warnaNegatif : warna} strokeWidth={2.5} />
  return (
    <div role="img" aria-label={ringkasan(label, data, format)} className="size-full touch-pan-y">
      <EvilAreaChart data={baris} config={config} curveType="monotone" className={gaya} chartProps={{ margin: { top: 12, right: 10, bottom: 0, left: 0 } }}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
            <stop offset={nolGaris} stopColor={warna} />
            <stop offset={nolGaris} stopColor={warnaNegatif} />
          </linearGradient>
          <linearGradient id={`${id}a`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={maks > 0 ? warna : warnaNegatif} stopOpacity={maks > 0 ? 0.42 : 0.03} />
            <stop offset={nolArea} stopColor={maks > 0 ? warna : warnaNegatif} stopOpacity={0.03} />
            <stop offset={nolArea} stopColor={warnaNegatif} stopOpacity={0.03} />
            <stop offset="1" stopColor={warnaNegatif} stopOpacity={0.42} />
          </linearGradient>
        </defs>
        <EvilAreaChart.Grid stroke="var(--outline-variant)" strokeOpacity={0.55} />
        <EvilAreaChart.XAxis dataKey="i" tickFormatter={(i: number) => baris[i]?.label ?? ''} tick={teksSumbu} minTickGap={14} padding={{ left: 6, right: 6 }} />
        <EvilAreaChart.YAxis tickFormatter={rapi(sumbu)} tick={teksSumbu} tickCount={5} tickMargin={4} />
        {negatif && <ReferenceLine y={0} stroke="var(--outline)" strokeWidth={1.25} />}
        {acuan.map((v, i) => (
          <ReferenceLine key={i} y={v} stroke={ACUAN} strokeDasharray="6 4" strokeWidth={1.5} ifOverflow="extendDomain" />
        ))}
        <RTooltip cursor={{ stroke: 'var(--primary)', strokeDasharray: '3 3', strokeOpacity: 0.6 }} content={(p) => <Kartu active={p.active} payload={p.payload as never} format={format} warna={warna} warnaNegatif={warnaNegatif} kosong="Tidak ada data" />} />
        <EvilAreaChart.Area dataKey="nilai" variant="gradient" strokeVariant="solid" strokeWidth={3} areaProps={{ dataKey: 'nilai', dot: data.length <= 16 ? titik(3.5) : false, activeDot: titik(6), ...(garis ? { stroke: garis } : {}), ...(negatif ? { fill: `url(#${id}a)`, fillOpacity: 1 } : {}) }} />

      </EvilAreaChart>
    </div>
  )
}

export function DonatEvil({ data, aktif, onPilih }: { data: { label: string; value: number; warna: string }[]; aktif: number | null; onPilih: (i: number) => void }) {
  // Kunci seri aman untuk id SVG & nama variabel CSS (label bisa berisi spasi).
  const baris = data.map((d, i) => ({ nama: `s${i}`, value: d.value }))
  const config: ChartConfig = Object.fromEntries(data.map((d, i) => [`s${i}`, { label: d.label, colors: { light: [`color-mix(in srgb, ${d.warna} 78%, white)`, d.warna] } }]))
  return (
    <EvilPieChart data={baris} config={config} dataKey="value" nameKey="nama" className="size-full aspect-auto [&_.recharts-surface]:overflow-visible">
      <EvilPieChart.Pie innerRadius="66%" outerRadius="94%" cornerRadius={9} paddingAngle={data.length > 1 ? 3 : 0} startAngle={90} endAngle={-270} glowingSectors={aktif === null ? [] : [`s${aktif}`]} pieProps={{ dataKey: 'value', onClick: (_: unknown, i: number) => onPilih(i), className: 'cursor-pointer' } as never} />
    </EvilPieChart>
  )
}
