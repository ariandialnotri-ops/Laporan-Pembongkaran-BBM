import { useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * Grafik ringan (SVG, tanpa pustaka) untuk dashboard HP: batang (besaran per waktu/kategori) dan donat
 * (komposisi). Palet & aturan tanda mengikuti skill dataviz: batang ≤ 24 px dengan ujung membulat 4 px dan
 * dasar rata, celah 2 px warna permukaan antar-segmen, grid samar, label teks memakai warna teks (bukan
 * warna seri), ketuk/hover untuk nilai. Palet kategori tervalidasi (CVD & normal-vision lolos).
 */

/** Warna kategori tetap (urutan tidak diputar). */
export const KATEGORI = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
/** Warna produk untuk grafik (identitas tetap per produk, tervalidasi sebagai satu set). */
export const WARNA_PRODUK: Record<string, string> = {
  Pertalite: '#1baf7a',
  Pertamax: '#2a78d6',
  'Pertamax Turbo': '#e34948',
  Biosolar: '#eda100',
  'Pertamina Dex': '#6250d6',
}
export const warnaProduk = (p: string, i: number) => WARNA_PRODUK[p] ?? KATEGORI[i % KATEGORI.length]
/** Warna status (tidak dipakai untuk seri biasa). */
export const STATUS_WARNA = { baik: '#0ca30c', peringatan: '#fab219', serius: '#ec835a', kritis: '#d03b3b' }

const SURFACE = '#ffffff'

/** Skala sumbu "rapi": 0..maks dibulatkan ke 1/2/5 × 10^n, 4 garis. Data bilangan bulat (jumlah) → langkah ≥ 1 agar label tidak kembar. */
function skala(maks: number, bulat = false) {
  if (maks <= 0) return { atas: 4, langkah: 1 }
  const kasar = maks / 4
  const p = 10 ** Math.floor(Math.log10(kasar))
  const n = kasar / p
  let langkah = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
  if (bulat) langkah = Math.max(1, Math.ceil(langkah))
  return { atas: langkah * 4, langkah }
}
const singkat = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb` : v.toLocaleString('id-ID', { maximumFractionDigits: 1 }))

export interface Batang {
  label: string
  /** Label panjang untuk tooltip, mis. "Kamis, 23 Okt". */
  judul?: string
  value: number
}

/** Grafik batang satu seri (judul kartu menamai serinya, jadi tanpa legenda). */
export function BarChart({
  data,
  warna = KATEGORI[0],
  satuan = '',
  format = singkat,
  tinggi = 190,
  className,
  label,
  rataRata = true,
  rujukan,
}: {
  data: Batang[]
  warna?: string
  satuan?: string
  format?: (v: number) => string
  tinggi?: number
  className?: string
  label: string
  /** Garis putus-putus rata-rata periode (bawaan aktif bila ≥ 3 batang). */
  rataRata?: boolean
  /** Garis target/acuan, mis. { value: 95, label: 'Target' }. */
  rujukan?: { value: number; label: string }
}) {
  const [aktif, setAktif] = useState<number | null>(null)
  const { atas, langkah } = skala(Math.max(0, rujukan?.value ?? 0, ...data.map((d) => d.value)), data.every((d) => Number.isInteger(d.value)))
  const terisi = data.filter((d) => d.value > 0)
  const rata = rataRata && data.length >= 3 && terisi.length ? data.reduce((a, d) => a + d.value, 0) / data.length : null
  const kiri = 48
  const bawah = 22
  const atasPad = 18
  const lebar = 320
  const tPlot = tinggi - bawah - atasPad
  const band = (lebar - kiri) / Math.max(1, data.length)
  // Batang selebar mungkin (≤ 32 px) agar terbaca di HP; label nilai langsung di atas batang bila ≤ 10 batang.
  const bw = Math.min(32, Math.max(6, band * 0.6))
  const labelNilai = data.length <= 10
  const y = (v: number) => atasPad + tPlot - (v / atas) * tPlot
  // Label sumbu-x jarang bila batang banyak.
  const tiap = Math.ceil(data.length / 7)
  const pilih = aktif !== null ? data[aktif] : null
  if (!data.some((d) => d.value > 0))
    return (
      <div className={cn('flex h-28 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant', className)} role="img" aria-label={`${label}: belum ada data`}>
        Belum ada data pada periode ini
      </div>
    )
  return (
    <div className={cn('relative', className)}>
      <svg viewBox={`0 0 ${lebar} ${tinggi}`} className="w-full" role="img" aria-label={`${label}: ${data.map((d) => `${d.judul ?? d.label} ${format(d.value)}${satuan}`).join(', ')}`} onMouseLeave={() => setAktif(null)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={kiri} x2={lebar} y1={y(i * langkah)} y2={y(i * langkah)} stroke="#e3e6ec" strokeDasharray={i ? '3 4' : undefined} strokeWidth={1} />
            <text x={kiri - 6} y={y(i * langkah) + 4} textAnchor="end" className="fill-on-surface-variant text-xs">
              {format(i * langkah)}
            </text>
          </g>
        ))}
        {rata !== null && (
          <g aria-hidden="true">
            <line x1={kiri} x2={lebar} y1={y(rata)} y2={y(rata)} stroke="#5a6680" strokeDasharray="5 4" strokeWidth={1.2} />
          </g>
        )}
        {rujukan && (
          <g aria-hidden="true">
            <line x1={kiri} x2={lebar} y1={y(rujukan.value)} y2={y(rujukan.value)} stroke={STATUS_WARNA.baik} strokeWidth={1.5} />
            <text x={kiri + 4} y={y(rujukan.value) - 4} className="tabular fill-on-surface text-[10px] font-bold">
              {rujukan.label} {format(rujukan.value)}
            </text>
          </g>
        )}
        {data.map((d, i) => {
          const cx = kiri + band * i + band / 2
          const h = Math.max(0, y(0) - y(d.value))
          const r = Math.min(4, h, bw / 2)
          const x0 = cx - bw / 2
          const yt = y(d.value)
          return (
            <g key={i} onMouseEnter={() => setAktif(i)} onClick={() => setAktif(aktif === i ? null : i)} className="cursor-pointer">
              <rect x={kiri + band * i} y={atasPad} width={band} height={tPlot} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x0},${y(0)} V${yt + r} Q${x0},${yt} ${x0 + r},${yt} H${x0 + bw - r} Q${x0 + bw},${yt} ${x0 + bw},${yt + r} V${y(0)} Z`}
                  fill={warna}
                  opacity={aktif === null || aktif === i ? 1 : 0.45}
                />
              )}
              {labelNilai && d.value > 0 && (
                <text x={cx} y={yt - 5} textAnchor="middle" className="tabular fill-on-surface text-xs font-semibold">
                  {format(d.value)}
                </text>
              )}
              {i % tiap === 0 && (
                <text x={cx} y={tinggi - 6} textAnchor="middle" className="fill-on-surface-variant text-xs">
                  {d.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {rata !== null && (
        <span className="mt-1 flex items-center justify-end gap-1.5 text-xs text-on-surface-variant">
          <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-on-surface-variant" />
          Rata-rata <b className="tabular text-on-surface">{format(rata)}{satuan}</b>
        </span>
      )}
      {pilih && aktif !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-on-surface px-2 py-1 text-xs font-semibold text-surface shadow-md"
          style={{ left: `${Math.min(85, Math.max(15, ((kiri + band * aktif + band / 2) / lebar) * 100))}%` }}
        >
          {pilih.judul ?? pilih.label}: {format(pilih.value)}
          {satuan}
        </div>
      )}
    </div>
  )
}

export interface Irisan {
  label: string
  value: number
  warna: string
}

/** Donat komposisi + legenda dengan persentase (identitas tidak hanya warna). */
export function DonutChart({ data, tengah, subTengah, label, format = singkat, satuan = '' }: { data: Irisan[]; tengah?: string; subTengah?: string; label: string; format?: (v: number) => string; satuan?: string }) {
  const [aktif, setAktif] = useState<number | null>(null)
  const isi = data.filter((d) => d.value > 0)
  const total = isi.reduce((a, d) => a + d.value, 0)
  const R = 54
  const t = 18
  const C = 2 * Math.PI * R
  let off = 0
  return (
    <div className="flex flex-col items-center gap-space-md sm:flex-row">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90" role="img" aria-label={`${label}: ${isi.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(', ')}`}>
          <circle cx={70} cy={70} r={R} fill="none" stroke="#eef0f4" strokeWidth={t} />
          {total > 0 &&
            isi.map((d, i) => {
              const pjg = (d.value / total) * C
              // Celah 2 px warna permukaan antar-irisan (bukan bila hanya satu irisan).
              const gap = isi.length > 1 ? 2 : 0
              const el = (
                <circle
                  key={d.label}
                  cx={70}
                  cy={70}
                  r={R}
                  fill="none"
                  stroke={d.warna}
                  strokeWidth={aktif === i ? t + 4 : t}
                  strokeDasharray={`${Math.max(0, pjg - gap)} ${C - Math.max(0, pjg - gap)}`}
                  strokeDashoffset={-off}
                  className="cursor-pointer transition-[stroke-width] duration-150"
                  onClick={() => setAktif(aktif === i ? null : i)}
                  onMouseEnter={() => setAktif(i)}
                  onMouseLeave={() => setAktif(null)}
                />
              )
              off += pjg
              return el
            })}
          <circle cx={70} cy={70} r={R - t / 2 - 1} fill={SURFACE} />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="tabular text-headline-md font-bold leading-tight text-on-surface">{aktif !== null && isi[aktif] ? `${Math.round((isi[aktif].value / total) * 100)}%` : (tengah ?? (total ? '100%' : '-'))}</span>
          <span className="max-w-20 truncate text-xs text-on-surface-variant">{aktif !== null && isi[aktif] ? isi[aktif].label : subTengah}</span>
        </div>
      </div>
      <ul className="flex w-full min-w-0 flex-1 flex-col gap-space-xs">
        {isi.map((d, i) => (
          <li key={d.label}>
            <button type="button" onClick={() => setAktif(aktif === i ? null : i)} className={cn('flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-body-sm', aktif === i && 'bg-surface-container-low')}>
              <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: d.warna }} />
              <span className="min-w-0 flex-1 leading-snug text-on-surface">{d.label}</span>
              <span className="tabular shrink-0 font-semibold text-on-surface">{Math.round((d.value / total) * 100)}%</span>
            </button>
            {aktif === i && (
              <span className="tabular block pl-6 text-xs text-on-surface-variant">
                {format(d.value)}
                {satuan}
              </span>
            )}
          </li>
        ))}
        {!isi.length && <li className="text-body-sm text-on-surface-variant">Belum ada data pada periode ini.</li>}
      </ul>
    </div>
  )
}

export interface BarisH {
  label: string
  value: number
  warna: string
  /** Teks kecil di bawah label, mis. "2 kejadian". */
  sub?: string
}

/**
 * Batang horizontal per kategori (mis. lama stop penyaluran per produk): label + titik warna di kiri, batang
 * membulat di jalur abu, nilai di kanan memakai warna teks. Diurutkan dari terbesar.
 */
export function HBarChart({ data, format = singkat, label }: { data: BarisH[]; format?: (v: number) => string; label: string }) {
  const isi = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
  const maks = Math.max(0, ...isi.map((d) => d.value))
  if (!isi.length)
    return (
      <div className="flex h-24 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant" role="img" aria-label={`${label}: belum ada data`}>
        Belum ada data pada periode ini
      </div>
    )
  return (
    <ul className="flex flex-col gap-space-sm" aria-label={label}>
      {isi.map((d) => (
        <li key={d.label} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-body-sm font-semibold text-on-surface">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: d.warna }} />
              <span className="truncate">{d.label}</span>
              {d.sub && <span className="shrink-0 text-xs font-normal text-on-surface-variant">· {d.sub}</span>}
            </span>
            <span className="tabular shrink-0 text-body-sm font-bold text-on-surface">{format(d.value)}</span>
          </span>
          <span aria-hidden="true" className="h-3 w-full overflow-hidden rounded-full bg-surface-container-high">
            <span className="block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(3, (d.value / maks) * 100)}%`, background: d.warna }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

export interface TitikTren {
  label: string
  /** Label panjang untuk tooltip. */
  judul?: string
  /** null = tidak ada data pada titik itu (garis terputus). */
  value: number | null
}

/**
 * Grafik tren (garis + area lembut) untuk deret waktu; mendukung nilai negatif dengan garis nol tegas
 * (mis. losses: di bawah nol = loss, di atas = gain). Hover/ketuk menampilkan garis bantu & nilai; titik
 * terakhir diberi label langsung. Satu seri: judul kartu menamai serinya, jadi tanpa legenda.
 */
export function TrendChart({
  data,
  warna = KATEGORI[0],
  format = singkat,
  satuan = '',
  tinggi = 190,
  label,
  rujukan,
  warnaNegatif,
  className,
}: {
  data: TitikTren[]
  warna?: string
  format?: (v: number) => string
  satuan?: string
  tinggi?: number
  label: string
  rujukan?: { value: number; label: string }
  /** Warna titik bernilai negatif (mis. merah untuk loss). */
  warnaNegatif?: string
  className?: string
}) {
  const [aktif, setAktif] = useState<number | null>(null)
  const ada = data.map((d, i) => ({ ...d, i })).filter((d): d is TitikTren & { i: number; value: number } => d.value !== null && Number.isFinite(d.value))
  if (!ada.length)
    return (
      <div className={cn('flex h-28 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant', className)} role="img" aria-label={`${label}: belum ada data`}>
        Belum ada data pada periode ini
      </div>
    )
  const nilai = ada.map((d) => d.value).concat(rujukan ? [rujukan.value] : [])
  let mn = Math.min(0, ...nilai)
  let mx = Math.max(0, ...nilai)
  if (mn === mx) mx = mn + 1
  const pad = (mx - mn) * 0.12
  mn = mn < 0 ? mn - pad : mn
  mx = mx + pad
  const kiri = 50
  const kanan = 12
  const atasPad = 16
  const bawah = 22
  const lebar = 320
  const tPlot = tinggi - atasPad - bawah
  const x = (i: number) => kiri + (data.length <= 1 ? (lebar - kiri - kanan) / 2 : (i / (data.length - 1)) * (lebar - kiri - kanan))
  const y = (v: number) => atasPad + (1 - (v - mn) / (mx - mn)) * tPlot
  // Garis putus bila ada titik kosong di antaranya.
  let garis = ''
  let sebelum = -2
  for (const d of ada) {
    garis += `${d.i === sebelum + 1 ? 'L' : 'M'}${x(d.i).toFixed(1)},${y(d.value).toFixed(1)} `
    sebelum = d.i
  }
  const nol = y(0)
  const area = `M${x(ada[0].i).toFixed(1)},${nol.toFixed(1)} ${ada.map((d) => `L${x(d.i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')} L${x(ada[ada.length - 1].i).toFixed(1)},${nol.toFixed(1)} Z`
  const grid = [0, 1, 2, 3].map((k) => mn + ((mx - mn) * k) / 3)
  const tiap = Math.ceil(data.length / 7)
  const id = `tr-${warna.slice(1)}-${Math.round(tinggi)}`
  const akhir = ada[ada.length - 1]
  const pilih = aktif !== null ? data[aktif] : null
  const titikWarna = (v: number) => (v < 0 && warnaNegatif ? warnaNegatif : warna)
  return (
    <div className={cn('relative', className)}>
      <svg
        viewBox={`0 0 ${lebar} ${tinggi}`}
        className="w-full"
        role="img"
        aria-label={`${label}: ${ada.map((d) => `${d.judul ?? d.label} ${format(d.value)}${satuan}`).join(', ')}`}
        onMouseLeave={() => setAktif(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={warna} stopOpacity={0.22} />
            <stop offset="100%" stopColor={warna} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        {grid.map((v, k) => (
          <g key={k}>
            <line x1={kiri} x2={lebar - kanan} y1={y(v)} y2={y(v)} stroke="#e3e6ec" strokeDasharray="3 4" strokeWidth={1} />
            <text x={kiri - 6} y={y(v) + 4} textAnchor="end" className="tabular fill-on-surface-variant text-xs">
              {format(Math.round(v * 10) / 10)}
            </text>
          </g>
        ))}
        <line x1={kiri} x2={lebar - kanan} y1={nol} y2={nol} stroke="#9aa3b2" strokeWidth={1.2} />
        {rujukan && (
          <g aria-hidden="true">
            <line x1={kiri} x2={lebar - kanan} y1={y(rujukan.value)} y2={y(rujukan.value)} stroke={STATUS_WARNA.kritis} strokeDasharray="5 4" strokeWidth={1.2} />
            <text x={kiri + 4} y={y(rujukan.value) - 4} className="tabular fill-on-surface text-[10px] font-bold">
              {rujukan.label} {format(rujukan.value)}
            </text>
          </g>
        )}
        <path d={area} fill={`url(#${id})`} />
        <path d={garis} fill="none" stroke={warna} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {aktif !== null && <line x1={x(aktif)} x2={x(aktif)} y1={atasPad} y2={atasPad + tPlot} stroke="#5a6680" strokeWidth={1} strokeDasharray="2 3" />}
        {ada.map((d) => (
          <circle key={d.i} cx={x(d.i)} cy={y(d.value)} r={aktif === d.i || d === akhir ? 4.5 : 3} fill={SURFACE} stroke={titikWarna(d.value)} strokeWidth={2} />
        ))}
        {aktif === null && (
          <text x={Math.min(x(akhir.i), lebar - kanan - 2)} y={y(akhir.value) - 9} textAnchor="end" className="tabular fill-on-surface text-xs font-bold">
            {format(akhir.value)}
          </text>
        )}
        {data.map((d, i) => (
          <g key={i}>
            <rect x={x(i) - (lebar - kiri) / Math.max(1, data.length) / 2} y={atasPad} width={(lebar - kiri) / Math.max(1, data.length)} height={tPlot} fill="transparent" onMouseEnter={() => setAktif(i)} onClick={() => setAktif(aktif === i ? null : i)} />
            {i % tiap === 0 && (
              <text x={x(i)} y={tinggi - 6} textAnchor="middle" className="fill-on-surface-variant text-xs">
                {d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      {pilih && aktif !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-on-surface px-2 py-1 text-xs font-semibold text-surface shadow-md"
          style={{ left: `${Math.min(85, Math.max(15, (x(aktif) / lebar) * 100))}%` }}
        >
          {pilih.judul ?? pilih.label}: {pilih.value === null ? 'tidak ada data' : `${format(pilih.value)}${satuan}`}
        </div>
      )}
    </div>
  )
}

export interface BarisDua {
  kunci: string
  label: string
  value: number
  /** Teks kecil di bawah label. */
  sub?: string
}

/**
 * Batang dua arah dari garis nol (mis. losses): negatif ke kiri (merah, loss), positif ke kanan (biru, gain).
 * Label di atas batang, nilai di ujung batang memakai warna teks; baris bisa diketuk.
 */
export function DivergingBars({
  data,
  format = singkat,
  label,
  aktif,
  onPilih,
  warnaNegatif = STATUS_WARNA.kritis,
  warnaPositif = KATEGORI[0],
}: {
  data: BarisDua[]
  format?: (v: number) => string
  label: string
  aktif?: string | null
  onPilih?: (kunci: string) => void
  warnaNegatif?: string
  warnaPositif?: string
}) {
  if (!data.length)
    return (
      <div className="flex h-24 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant" role="img" aria-label={`${label}: belum ada data`}>
        Belum ada data pada periode ini
      </div>
    )
  const maks = Math.max(1e-9, ...data.map((d) => Math.abs(d.value)))
  const adaPositif = data.some((d) => d.value > 0)
  const adaNegatif = data.some((d) => d.value < 0)
  // Garis nol di tengah bila ada dua arah; di kanan bila semua loss, di kiri bila semua gain.
  const nol = adaPositif && adaNegatif ? 50 : adaNegatif ? 100 : 0
  return (
    <ol className="flex flex-col gap-2.5" aria-label={label}>
      {data.map((d, i) => {
        const w = (Math.abs(d.value) / maks) * (adaPositif && adaNegatif ? 50 : 100)
        const neg = d.value < 0
        const isi = (
          <>
            <span className="flex items-baseline gap-2 text-body-sm">
              <span className="tabular w-5 shrink-0 text-right font-bold text-on-surface-variant">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-semibold text-on-surface">{d.label}</span>
              <span className="tabular shrink-0 font-bold text-on-surface">{format(d.value)}</span>
            </span>
            <span className="relative ml-7 block h-3 rounded-full bg-surface-container-high" aria-hidden="true">
              {nol > 0 && nol < 100 && <span className="absolute inset-y-[-3px] w-px bg-outline" style={{ left: `${nol}%` }} />}
              <span
                className="absolute inset-y-0 rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${Math.max(1.5, w)}%`, background: neg ? warnaNegatif : warnaPositif, ...(neg ? { right: `${100 - nol}%` } : { left: `${nol}%` }) }}
              />
            </span>
            {d.sub && <span className="ml-7 block truncate text-xs text-on-surface-variant">{d.sub}</span>}
          </>
        )
        return (
          <li key={d.kunci}>
            {onPilih ? (
              <button type="button" onClick={() => onPilih(d.kunci)} aria-expanded={aktif === d.kunci} className={cn('flex w-full flex-col gap-1 rounded-md px-1 py-1 text-left active:bg-surface-container-low', aktif === d.kunci && 'bg-primary-fixed/40')}>
                {isi}
              </button>
            ) : (
              <div className="flex flex-col gap-1 px-1 py-1">{isi}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
