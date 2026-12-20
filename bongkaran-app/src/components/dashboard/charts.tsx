import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Grafik ringan (SVG, tanpa pustaka) untuk dashboard HP, gaya tenang:
 * - garis bantu 1 px polos dan samar, sumbu nol sedikit lebih tegas;
 * - batang ≤ 24 px, ujung membulat 4 px, dasar rata; area di bawah garis warna seri 10% rata;
 * - angka langsung hanya di titik penting (tertinggi & terakhir), nilai lain lewat ketuk/hover;
 * - garis acuan (rata-rata, target, batas) abu putus-putus 1,5 px dengan nama & angka di kunci bawah grafik;
 * - teks memakai warna teks, warna seri hanya untuk tanda; status selalu disertai ikon & label;
 * - setiap grafik punya "Lihat tabel" supaya angka lengkap terbaca tanpa mengetuk satu per satu.
 * Palet kategori & produk tervalidasi (CVD & normal-vision, pasangan bersebelahan).
 */

import { KATEGORI, WARNA_PRODUK, warnaProduk } from '@/lib/warna-produk'
export { KATEGORI, WARNA_PRODUK, warnaProduk }

/**
 * Warna status (bukan untuk seri biasa). Tervalidasi berurutan baik → peringatan → kritis → serius
 * (susun irisan status dengan urutan ini); selalu tampil bersama ikon & label.
 */
export const STATUS_WARNA = { baik: '#3fae5f', peringatan: '#e9a31b', kritis: '#b8312f', serius: '#f0855a' }

const SURFACE = '#ffffff'
const GRID = '#edf0f5'
const SUMBU = '#c9d0dc'
const ACUAN = '#4b5468'

/** Skala sumbu "rapi": 0..maks dibulatkan ke 1/2/2,5/5 × 10^n, ±4 garis. Data bilangan bulat → langkah ≥ 1. */
function skala(maks: number, bulat = false) {
  if (maks <= 0) return { atas: 4, langkah: 1 }
  const kasar = maks / 4
  const p = 10 ** Math.floor(Math.log10(kasar))
  const n = kasar / p
  let langkah = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
  if (bulat) langkah = Math.max(1, Math.ceil(langkah))
  return { atas: langkah * Math.max(1, Math.ceil(maks / langkah - 1e-9)), langkah }
}
const singkat = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb` : v.toLocaleString('id-ID', { maximumFractionDigits: 1 }))

function Kosong({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn('flex h-28 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant', className)} role="img" aria-label={`${label}: belum ada data`}>
      Belum ada data pada periode ini
    </div>
  )
}

/** Kunci garis acuan di bawah grafik: "- - - Rata-rata 32.500 L". */
function KunciAcuan({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <span className="mt-1 flex flex-wrap items-center justify-end gap-x-space-sm gap-y-0.5 text-xs text-on-surface-variant">
      {items.map((t) => (
        <span key={t} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="w-5 border-t-[1.5px] border-dashed border-on-surface-variant" />
          <span className="tabular">{t}</span>
        </span>
      ))}
    </span>
  )
}

/** Tombol "Lihat tabel" + tabel angka lengkap grafik. */
function TabelData({ kolom, baris }: { kolom: string[]; baris: ReactNode[][] }) {
  const [buka, setBuka] = useState(false)
  if (!baris.length) return null
  return (
    <div className="flex flex-col">
      <button type="button" onClick={() => setBuka((b) => !b)} aria-expanded={buka} className="min-h-9 self-start text-xs font-semibold text-primary">
        {buka ? 'Tutup tabel' : 'Lihat tabel'}
      </button>
      {buka && (
        <div className="max-h-72 overflow-auto rounded-md ring-1 ring-inset ring-outline-variant/50">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface-container-lowest">
              <tr>
                {kolom.map((k, i) => (
                  <th key={k} scope="col" className={cn('border-b border-outline-variant/50 px-2 py-1.5 font-semibold text-on-surface-variant', i ? 'text-right' : 'text-left')}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {baris.map((b, r) => (
                <tr key={r} className="border-b border-outline-variant/30 last:border-0">
                  {b.map((c, i) => (
                    <td key={i} className={cn('px-2 py-1.5 text-on-surface', i ? 'tabular text-right' : 'text-left')}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Tooltip({ kiriPersen, children }: { kiriPersen: number; children: ReactNode }) {
  return (
    <div role="status" className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-on-surface px-2.5 py-1.5 text-xs leading-snug text-surface shadow-md" style={{ left: `${Math.min(84, Math.max(16, kiriPersen))}%` }}>
      {children}
    </div>
  )
}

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
  ringkas = true,
}: {
  data: Batang[]
  warna?: string
  satuan?: string
  format?: (v: number) => string
  tinggi?: number
  className?: string
  label: string
  /** Garis acuan rata-rata periode (bawaan aktif bila ≥ 3 batang). */
  rataRata?: boolean
  /** Garis target/acuan, mis. { value: 95, label: 'Target' }. */
  rujukan?: { value: number; label: string }
  /** Kalimat ringkas di atas grafik (nilai tertinggi). */
  ringkas?: boolean
}) {
  const [aktif, setAktif] = useState<number | null>(null)
  if (!data.some((d) => d.value > 0)) return <Kosong label={label} className={className} />
  const { atas, langkah } = skala(Math.max(0, rujukan?.value ?? 0, ...data.map((d) => d.value)), data.every((d) => Number.isInteger(d.value)))
  const rata = rataRata && data.length >= 3 ? data.reduce((a, d) => a + d.value, 0) / data.length : null
  const kiri = 44
  const kanan = 6
  const bawah = 22
  const atasPad = 18
  const lebar = 320
  const tPlot = tinggi - bawah - atasPad
  const band = (lebar - kiri - kanan) / Math.max(1, data.length)
  const bw = Math.min(24, Math.max(4, band * 0.62))
  const y = (v: number) => atasPad + tPlot - (v / atas) * tPlot
  const iMaks = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0)
  const iAkhir = data.length - 1
  const tiap = Math.ceil(data.length / 7)
  const pilih = aktif !== null ? data[aktif] : null
  const garisGrid: number[] = []
  for (let v = 0; v <= atas + 1e-9; v += langkah) garisGrid.push(v)
  const fmt = (v: number) => `${format(v)}${satuan}`
  return (
    <div className={cn('flex flex-col', className)}>
      {ringkas && (
        <p className="mb-1 text-body-sm text-on-surface">
          Tertinggi <b>{data[iMaks].judul ?? data[iMaks].label}</b>, <span className="tabular">{fmt(data[iMaks].value)}</span>
        </p>
      )}
      <div className="relative">
        <svg viewBox={`0 0 ${lebar} ${tinggi}`} className="w-full overflow-visible" role="img" aria-label={`${label}: ${data.map((d) => `${d.judul ?? d.label} ${fmt(d.value)}`).join(', ')}`} onMouseLeave={() => setAktif(null)}>
          {garisGrid.map((v, i) => (
            <g key={i}>
              <line x1={kiri} x2={lebar - kanan} y1={y(v)} y2={y(v)} stroke={i ? GRID : SUMBU} strokeWidth={1} />
              <text x={kiri - 6} y={y(v) + 4} textAnchor="end" className="tabular fill-on-surface-variant text-[11px]">
                {format(v)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = kiri + band * i + band / 2
            const h = Math.max(0, y(0) - y(d.value))
            const r = Math.min(4, h, bw / 2)
            const x0 = cx - bw / 2
            const yt = y(d.value)
            return (
              <g key={i}>
                {h > 0 && <path d={`M${x0},${y(0)} V${yt + r} Q${x0},${yt} ${x0 + r},${yt} H${x0 + bw - r} Q${x0 + bw},${yt} ${x0 + bw},${yt + r} V${y(0)} Z`} fill={warna} opacity={aktif === null || aktif === i ? 1 : 0.35} />}
                {(i === iMaks || i === iAkhir) && d.value > 0 && aktif === null && (
                  <text x={cx} y={yt - 6} textAnchor="middle" className="tabular fill-on-surface text-[11px] font-bold">
                    {format(d.value)}
                  </text>
                )}
                {(iAkhir - i) % tiap === 0 && (
                  <text x={cx} y={tinggi - 6} textAnchor="middle" className="fill-on-surface-variant text-[11px]">
                    {d.label}
                  </text>
                )}
              </g>
            )
          })}
          {rata !== null && <line x1={kiri} x2={lebar - kanan} y1={y(rata)} y2={y(rata)} stroke={ACUAN} strokeDasharray="6 4" strokeWidth={1.5} aria-hidden="true" />}
          {rujukan && <line x1={kiri} x2={lebar - kanan} y1={y(rujukan.value)} y2={y(rujukan.value)} stroke={ACUAN} strokeDasharray="2 3" strokeWidth={1.5} aria-hidden="true" />}
          {data.map((d, i) => (
            <rect
              key={i}
              x={kiri + band * i}
              y={atasPad}
              width={band}
              height={tPlot}
              fill="transparent"
              tabIndex={0}
              aria-label={`${d.judul ?? d.label}: ${fmt(d.value)}`}
              className="cursor-pointer outline-none"
              onMouseEnter={() => setAktif(i)}
              onFocus={() => setAktif(i)}
              onBlur={() => setAktif(null)}
              onClick={() => setAktif(aktif === i ? null : i)}
            />
          ))}
        </svg>
        {pilih && aktif !== null && (
          <Tooltip kiriPersen={((kiri + band * aktif + band / 2) / lebar) * 100}>
            {pilih.judul ?? pilih.label}
            <br />
            <b className="tabular">{fmt(pilih.value)}</b>
          </Tooltip>
        )}
      </div>
      <KunciAcuan items={[...(rata !== null ? [`Rata-rata ${fmt(Math.round(rata * 10) / 10)}`] : []), ...(rujukan ? [`${rujukan.label} ${fmt(rujukan.value)}`] : [])]} />
      <TabelData kolom={['Periode', 'Nilai']} baris={data.map((d) => [d.judul ?? d.label, fmt(d.value)])} />
    </div>
  )
}

export interface Irisan {
  label: string
  value: number
  warna: string
  /** Ikon status di legenda (wajib untuk irisan berwarna status). */
  ikon?: ReactNode
}

/** Warna latar terang → teks gelap di dalam segmen. */
function terang(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150
}

/**
 * Komposisi (bagian dari keseluruhan): satu bar mendatar bersegmen dengan celah putih 2 px, persen di dalam
 * segmen bila muat, lalu daftar legenda (nilai & persen). Menggantikan donat: lebih mudah membandingkan.
 * Nama komponen tetap DonutChart agar pemakai lama tidak berubah.
 */
export function DonutChart({ data, tengah, subTengah, label, format = singkat, satuan = '' }: { data: Irisan[]; tengah?: string; subTengah?: string; label: string; format?: (v: number) => string; satuan?: string }) {
  const [aktif, setAktif] = useState<number | null>(null)
  const isi = data.filter((d) => d.value > 0)
  const total = isi.reduce((a, d) => a + d.value, 0)
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0)
  if (!isi.length) return <Kosong label={label} />
  return (
    <div className="flex flex-col gap-space-sm">
      <div className="flex items-baseline gap-1.5">
        <span className="tabular text-headline-md font-bold leading-tight text-on-surface">{tengah ?? format(total)}</span>
        <span className="text-body-sm text-on-surface-variant">{tengah ? subTengah : [satuan.trim(), subTengah].filter(Boolean).join(' ')}</span>
      </div>
      <div className="flex h-7 w-full gap-[2px] overflow-hidden rounded-lg" role="img" aria-label={`${label}: ${isi.map((d) => `${d.label} ${pct(d.value)}%`).join(', ')}`}>
        {isi.map((d, i) => (
          <span
            key={d.label}
            aria-hidden="true"
            onClick={() => setAktif(aktif === i ? null : i)}
            onMouseEnter={() => setAktif(i)}
            onMouseLeave={() => setAktif(null)}
            className="flex h-full min-w-[3px] cursor-pointer items-center justify-center transition-opacity"
            style={{ flexGrow: d.value, flexBasis: 0, background: d.warna, opacity: aktif === null || aktif === i ? 1 : 0.3 }}
          >
            {pct(d.value) >= 12 && <span className={cn('tabular text-[11px] font-bold', terang(d.warna) ? 'text-[#0a1c30]' : 'text-white')}>{pct(d.value)}%</span>}
          </span>
        ))}
      </div>
      <ul className="flex flex-col">
        {isi.map((d, i) => (
          <li key={d.label}>
            <button type="button" aria-pressed={aktif === i} onClick={() => setAktif(aktif === i ? null : i)} className={cn('flex min-h-9 w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left text-body-sm', aktif === i && 'bg-surface-container-low')}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: d.warna }} />
              {d.ikon && <span className="flex shrink-0 items-center">{d.ikon}</span>}
              <span className="min-w-0 flex-1 leading-snug text-on-surface">{d.label}</span>
              <span className="tabular shrink-0 text-xs text-on-surface-variant">
                {format(d.value)}
                {satuan}
              </span>
              <span className="tabular w-10 shrink-0 text-right font-bold text-on-surface">{pct(d.value)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface BarisH {
  label: string
  value: number
  warna: string
  /** Teks kecil di samping label, mis. "2 kejadian". */
  sub?: string
}

/** Batang horizontal berperingkat (terbesar di atas): label + penanda warna, batang ramping, nilai di kanan. */
export function HBarChart({ data, format = singkat, label }: { data: BarisH[]; format?: (v: number) => string; label: string }) {
  const isi = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
  const maks = Math.max(0, ...isi.map((d) => d.value))
  if (!isi.length) return <Kosong label={label} className="h-24" />
  return (
    <div className="flex flex-col gap-space-xs">
      <ul className="flex flex-col gap-space-sm" aria-label={label}>
        {isi.map((d) => (
          <li key={d.label} className="flex flex-col gap-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 text-body-sm font-semibold text-on-surface">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: d.warna }} />
                <span className="truncate">{d.label}</span>
                {d.sub && <span className="shrink-0 text-xs font-normal text-on-surface-variant">· {d.sub}</span>}
              </span>
              <span className="tabular shrink-0 text-body-sm font-bold text-on-surface">{format(d.value)}</span>
            </span>
            <span aria-hidden="true" className="block h-2.5 w-full">
              <span className="block h-full rounded-r-[4px] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(2, (d.value / maks) * 100)}%`, background: d.warna }} />
            </span>
          </li>
        ))}
      </ul>
      <TabelData kolom={['Kategori', 'Nilai']} baris={isi.map((d) => [d.sub ? `${d.label} (${d.sub})` : d.label, format(d.value)])} />
    </div>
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
 * Grafik tren (garis 2 px + area 10%) untuk deret waktu; mendukung nilai negatif dengan garis nol tegas
 * (mis. losses: di bawah nol = loss). Geser/ketuk untuk garis bantu & nilai; nilai terakhir diberi label.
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
  /** Warna titik akhir/terpilih bila bernilai negatif (mis. merah untuk loss). */
  warnaNegatif?: string
  className?: string
}) {
  const [aktif, setAktif] = useState<number | null>(null)
  const ada = data.map((d, i) => ({ ...d, i })).filter((d): d is TitikTren & { i: number; value: number } => d.value !== null && Number.isFinite(d.value))
  if (!ada.length) return <Kosong label={label} className={className} />
  const nilai = ada.map((d) => d.value).concat(rujukan ? [rujukan.value] : [])
  let mn = Math.min(0, ...nilai)
  let mx = Math.max(0, ...nilai)
  if (mn === mx) mx = mn + 1
  const pad = (mx - mn) * 0.12
  mn = mn < 0 ? mn - pad : mn
  mx = mx + pad
  const kiri = 46
  const kanan = 34
  const atasPad = 14
  const bawah = 22
  const lebar = 320
  const tPlot = tinggi - atasPad - bawah
  const x = (i: number) => kiri + (data.length <= 1 ? (lebar - kiri - kanan) / 2 : (i / (data.length - 1)) * (lebar - kiri - kanan))
  const y = (v: number) => atasPad + (1 - (v - mn) / (mx - mn)) * tPlot
  let garis = ''
  let sebelum = -2
  for (const d of ada) {
    garis += `${d.i === sebelum + 1 ? 'L' : 'M'}${x(d.i).toFixed(1)},${y(d.value).toFixed(1)} `
    sebelum = d.i
  }
  const nol = y(0)
  const area = `M${x(ada[0].i).toFixed(1)},${nol.toFixed(1)} ${ada.map((d) => `L${x(d.i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')} L${x(ada[ada.length - 1].i).toFixed(1)},${nol.toFixed(1)} Z`
  const grid = [0, 1, 2, 3].map((k) => mn + ((mx - mn) * k) / 3)
  const tiap = Math.ceil(data.length / 6)
  const akhir = ada[ada.length - 1]
  const pilih = aktif !== null ? data[aktif] : null
  const titikWarna = (v: number) => (v < 0 && warnaNegatif ? warnaNegatif : warna)
  const fmt = (v: number) => `${format(v)}${satuan}`
  const iDari = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const sx = ((clientX - r.left) / r.width) * lebar
    return Math.max(0, Math.min(data.length - 1, Math.round(((sx - kiri) / (lebar - kiri - kanan)) * (data.length - 1))))
  }
  const rata = ada.reduce((a, d) => a + d.value, 0) / ada.length
  return (
    <div className={cn('flex flex-col', className)}>
      <p className="mb-1 text-body-sm text-on-surface">
        Terakhir <b>{akhir.judul ?? akhir.label}</b>, <span className="tabular font-bold">{fmt(akhir.value)}</span>
        {ada.length >= 3 && (
          <span className="text-on-surface-variant">
            {' '}
            · rata-rata <span className="tabular">{fmt(Math.round(rata * 100) / 100)}</span>
          </span>
        )}
      </p>
      <div className="relative">
        <svg
          viewBox={`0 0 ${lebar} ${tinggi}`}
          className="w-full touch-pan-y overflow-visible"
          role="img"
          aria-label={`${label}: ${ada.map((d) => `${d.judul ?? d.label} ${fmt(d.value)}`).join(', ')}`}
          onPointerMove={(e) => setAktif(iDari(e.clientX, e.currentTarget))}
          onPointerDown={(e) => setAktif(iDari(e.clientX, e.currentTarget))}
          onPointerLeave={() => setAktif(null)}
        >
          {grid.map((v, k) => (
            <g key={k}>
              <line x1={kiri} x2={lebar - kanan} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={1} />
              <text x={kiri - 6} y={y(v) + 4} textAnchor="end" className="tabular fill-on-surface-variant text-[11px]">
                {format(Math.round(v * 10) / 10 || 0)}
              </text>
            </g>
          ))}
          <line x1={kiri} x2={lebar - kanan} y1={nol} y2={nol} stroke={SUMBU} strokeWidth={1.5} />
          <path d={area} fill={warna} fillOpacity={0.1} />
          {rujukan && <line x1={kiri} x2={lebar - kanan} y1={y(rujukan.value)} y2={y(rujukan.value)} stroke={ACUAN} strokeDasharray="6 4" strokeWidth={1.5} aria-hidden="true" />}
          <path d={garis} fill="none" stroke={warna} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          {aktif !== null && <line x1={x(aktif)} x2={x(aktif)} y1={atasPad} y2={atasPad + tPlot} stroke="#6b7486" strokeWidth={1} />}
          {aktif !== null && pilih?.value != null && <circle cx={x(aktif)} cy={y(pilih.value)} r={5} fill={titikWarna(pilih.value)} stroke={SURFACE} strokeWidth={2} />}
          <circle cx={x(akhir.i)} cy={y(akhir.value)} r={4.5} fill={titikWarna(akhir.value)} stroke={SURFACE} strokeWidth={2} />
          {aktif === null && (
            <text x={x(akhir.i) + 8} y={y(akhir.value) + 4} className="tabular fill-on-surface text-[11px] font-bold">
              {format(akhir.value)}
            </text>
          )}
          {data.map((d, i) =>
            (data.length - 1 - i) % tiap === 0 ? (
              <text key={i} x={x(i)} y={tinggi - 6} textAnchor="middle" className="fill-on-surface-variant text-[11px]">
                {d.label}
              </text>
            ) : null,
          )}
        </svg>
        {pilih && aktif !== null && (
          <Tooltip kiriPersen={(x(aktif) / lebar) * 100}>
            {pilih.judul ?? pilih.label}
            <br />
            <b className="tabular">{pilih.value === null ? 'tidak ada data' : fmt(pilih.value)}</b>
          </Tooltip>
        )}
      </div>
      <KunciAcuan items={rujukan ? [`${rujukan.label} ${fmt(rujukan.value)}`] : []} />
      <TabelData kolom={['Periode', 'Nilai']} baris={data.map((d) => [d.judul ?? d.label, d.value === null ? '-' : fmt(d.value)])} />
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
 * Batang dua arah dari garis nol (mis. losses): negatif ke kiri (loss), positif ke kanan (gain).
 * Batang ramping tanpa jalur abu; nilai memakai warna teks; baris bisa diketuk.
 */
export function DivergingBars({
  data,
  format = singkat,
  label,
  aktif,
  onPilih,
  warnaNegatif = '#d03b3b',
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
  if (!data.length) return <Kosong label={label} className="h-24" />
  const maks = Math.max(1e-9, ...data.map((d) => Math.abs(d.value)))
  const adaPositif = data.some((d) => d.value > 0)
  const adaNegatif = data.some((d) => d.value < 0)
  const dua = adaPositif && adaNegatif
  const nol = dua ? 50 : adaNegatif ? 100 : 0
  return (
    <div className="flex flex-col gap-space-xs">
      {dua && (
        <span aria-hidden="true" className="flex justify-between pl-8 text-[11px] font-semibold text-on-surface-variant">
          <span>← loss</span>
          <span>gain →</span>
        </span>
      )}
      <ol className="flex flex-col gap-1" aria-label={label}>
        {data.map((d, i) => {
          const w = (Math.abs(d.value) / maks) * (dua ? 50 : 100)
          const neg = d.value < 0
          const isi = (
            <>
              <span className="flex items-baseline gap-2 text-body-sm">
                <span className="tabular w-5 shrink-0 text-right text-xs font-bold text-on-surface-variant">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-on-surface">{d.label}</span>
                <span className="tabular shrink-0 font-bold text-on-surface">{format(d.value)}</span>
              </span>
              <span className="relative ml-7 block h-2.5" aria-hidden="true">
                {nol > 0 && nol < 100 && <span className="absolute -inset-y-1 w-px" style={{ left: `${nol}%`, background: SUMBU }} />}
                <span
                  className={cn('absolute inset-y-0 transition-[width] duration-500 motion-reduce:transition-none', neg ? 'rounded-l-[4px]' : 'rounded-r-[4px]')}
                  style={{ width: `${Math.max(1, w)}%`, background: neg ? warnaNegatif : warnaPositif, ...(neg ? { right: `${100 - nol}%` } : { left: `${nol}%` }) }}
                />
              </span>
              {d.sub && <span className="ml-7 block truncate text-xs text-on-surface-variant">{d.sub}</span>}
            </>
          )
          return (
            <li key={d.kunci}>
              {onPilih ? (
                <button type="button" onClick={() => onPilih(d.kunci)} aria-expanded={aktif === d.kunci} className={cn('flex w-full flex-col gap-1 rounded-md px-1 py-1.5 text-left active:bg-surface-container-low', aktif === d.kunci && 'bg-primary-fixed/40')}>
                  {isi}
                </button>
              ) : (
                <div className="flex flex-col gap-1 px-1 py-1.5">{isi}</div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
