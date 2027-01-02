import { lazy, Suspense, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Grafik dashboard, satu gaya di semua fitur. Batang, tren, dan donat memakai komponen EvilCharts
 * (Recharts, lihat grafik-evil.tsx) yang dimuat terpisah supaya halaman tetap cepat terbuka; daftar
 * peringkat dan sebaran digambar langsung di sini.
 * - rugi merah di bawah nol, untung kobalt di atas nol, selalu dengan tanda − / +;
 * - garis acuan (rata-rata, target, batas) putus-putus dengan nama & angka di kunci bawah grafik;
 * - teks memakai warna teks, warna seri hanya untuk tanda; status selalu disertai ikon & label;
 * - "Lihat tabel" menampilkan angka lengkap.
 */

import { KATEGORI, KOBALT, WARNA_PRODUK, warnaProduk } from '@/lib/warna-produk'
export { KATEGORI, KOBALT, WARNA_PRODUK, warnaProduk }

/**
 * Warna status (bukan untuk seri biasa). Tervalidasi berurutan baik → peringatan → kritis → serius
 * (susun irisan status dengan urutan ini); selalu tampil bersama ikon & label.
 */
export const STATUS_WARNA = { baik: '#3fae5f', peringatan: '#e9a31b', kritis: '#b8312f', serius: '#f0855a' }

/** Rugi & untung (losses): selalu disertai tanda minus/plus. */
const WARNA_RUGI = '#d03b3b'
const WARNA_UNTUNG = KOBALT
const BatangEvil = lazy(() => import('./grafik-evil').then((m) => ({ default: m.BatangEvil })))
const TrenEvil = lazy(() => import('./grafik-evil').then((m) => ({ default: m.TrenEvil })))
const DonatEvil = lazy(() => import('./grafik-evil').then((m) => ({ default: m.DonatEvil })))

/** Ruang grafik setinggi aslinya selama modulnya dimuat, agar halaman tidak melompat. */
const Ruang = ({ tinggi, children }: { tinggi: number; children: ReactNode }) => (
  <div style={{ height: tinggi }}>
    <Suspense fallback={<div className="cekung size-full animate-pulse rounded-md bg-surface-container-low" />}>{children}</Suspense>
  </div>
)

const SURFACE = '#faf7f1'
const GRID = '#e6dfd3'
const SUMBU = '#b9b1a3'
const ACUAN = '#555961'

/** 12.500 → "12,5 rb". */
const singkat = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb` : v.toLocaleString('id-ID', { maximumFractionDigits: 1 }))

function Kosong({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn('flex h-28 items-center justify-center rounded-md bg-surface-container-low text-body-sm text-on-surface-variant', className)} role="img" aria-label={`${label}: belum ada data`}>
      Belum ada data pada periode ini
    </div>
  )
}

/** Angka penting di atas grafik. */
const Sorot = ({ label, nilai, sub, warna }: { label: string; nilai: string; sub?: string; warna?: string }) => (
  <span className="flex flex-col">
    <span className="text-xs text-on-surface-variant">{label}</span>
    <span className="tabular text-headline-md font-bold leading-tight" style={{ color: warna }}>
      {nilai}
    </span>
    {sub && <span className="text-xs text-on-surface-variant">{sub}</span>}
  </span>
)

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

/** Kartu nilai saat titik disentuh: judul, nilai besar, penanda warna seri. */
function Tooltip({ kiriPersen, warna, judul, nilai, sub }: { kiriPersen: number; warna?: string; judul: ReactNode; nilai: ReactNode; sub?: ReactNode }) {
  return (
    <div role="status" className="grafik-kartu pointer-events-none absolute -top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-surface-container-lowest px-3 py-2 shadow-[0_10px_26px_rgba(84,70,50,0.24)]" style={{ left: `${Math.min(80, Math.max(20, kiriPersen))}%` }}>
      <span className="block text-xs text-on-surface-variant">{judul}</span>
      <span className="tabular flex items-center gap-1.5 text-body-lg font-bold text-on-surface">
        {warna && <span aria-hidden="true" className="h-3.5 w-1 rounded-full" style={{ background: warna }} />}
        {nilai}
      </span>
      {sub && <span className="block text-xs text-on-surface-variant">{sub}</span>}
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
  warna = KOBALT,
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
  if (!data.some((d) => d.value > 0)) return <Kosong label={label} className={className} />
  const rata = rataRata && data.length >= 3 ? data.reduce((a, d) => a + d.value, 0) / data.length : null
  const maks = data.reduce((m, d) => (d.value > m.value ? d : m))
  const fmt = (v: number) => `${format(v)}${satuan}`
  return (
    <div className={cn('flex flex-col gap-space-xs', className)}>
      {ringkas && (
        <p className="flex flex-wrap gap-x-space-lg gap-y-1">
          <Sorot label="Tertinggi" nilai={fmt(maks.value)} sub={maks.judul ?? maks.label} />
          {rata !== null && <Sorot label="Rata-rata" nilai={fmt(Math.round(rata * 10) / 10)} />}
        </p>
      )}
      <Ruang tinggi={tinggi}>
        <BatangEvil data={data} warna={warna} warnaNegatif={WARNA_RUGI} sumbu={format} format={fmt} label={label} acuan={[...(rata !== null ? [rata] : []), ...(rujukan ? [rujukan.value] : [])]} />
      </Ruang>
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

/**
 * Komposisi (bagian dari keseluruhan): donat dengan total di tengah dan daftar nilai & persen di sampingnya.
 * Ketuk baris atau irisan untuk menyorot satu bagian.
 */
export function DonutChart({ data, tengah, subTengah, label, format = singkat, satuan = '' }: { data: Irisan[]; tengah?: string; subTengah?: string; label: string; format?: (v: number) => string; satuan?: string }) {
  const [aktif, setAktif] = useState<number | null>(null)
  const isi = data.filter((d) => d.value > 0)
  const total = isi.reduce((a, d) => a + d.value, 0)
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0)
  if (!isi.length) return <Kosong label={label} />
  const p = aktif === null ? null : isi[aktif]
  return (
    <div className="flex flex-col items-center gap-space-sm sm:flex-row sm:gap-space-lg">
      <div className="relative w-48 shrink-0" role="img" aria-label={`${label}: ${isi.map((d) => `${d.label} ${pct(d.value)}%`).join(', ')}`}>
        <Ruang tinggi={192}>
          <DonatEvil data={isi} aktif={aktif} onPilih={(i) => setAktif(aktif === i ? null : i)} />
        </Ruang>
        <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center">
          <span className="tabular text-headline-md font-bold leading-tight text-on-surface">{p ? `${pct(p.value)}%` : (tengah ?? format(total))}</span>
          <span className="line-clamp-2 text-xs text-on-surface-variant">{p ? p.label : tengah ? subTengah : [satuan.trim(), subTengah].filter(Boolean).join(' ')}</span>
        </span>
      </div>
      <ul className="flex w-full min-w-0 flex-col">
        {isi.map((d, i) => (
          <li key={d.label}>
            <button type="button" aria-pressed={aktif === i} onClick={() => setAktif(aktif === i ? null : i)} className={cn('flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 py-1 text-left text-body-sm', aktif === i && 'bg-surface-container')}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: d.warna }} />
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
            <span aria-hidden="true" className="cekung block h-3 w-full overflow-hidden rounded-full bg-surface-container">
              <span className="grafik-sapu block h-full rounded-full" style={{ width: `${Math.max(2, (d.value / maks) * 100)}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${d.warna} 62%, white), ${d.warna})` }} />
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
 * Grafik tren (garis mulus + area memudar) untuk deret waktu; nilai negatif berwarna `warnaNegatif` di bawah
 * garis nol (mis. losses). Geser/ketuk untuk nilai tiap titik.
 */
export function TrendChart({
  data,
  warna = KOBALT,
  format = singkat,
  satuan = '',
  tinggi = 200,
  label,
  rujukan,
  warnaNegatif,
  ringkas = true,
  className,
}: {
  data: TitikTren[]
  warna?: string
  format?: (v: number) => string
  satuan?: string
  tinggi?: number
  label: string
  rujukan?: { value: number; label: string }
  /** Warna garis & area di bawah nol (mis. merah untuk loss). */
  warnaNegatif?: string
  /** Nilai terakhir & rata-rata di atas grafik. */
  ringkas?: boolean
  className?: string
}) {
  const ada = data.filter((d): d is TitikTren & { value: number } => d.value !== null && Number.isFinite(d.value))
  if (!ada.length) return <Kosong label={label} className={className} />
  const akhir = ada[ada.length - 1]
  const fmt = (v: number) => `${format(v)}${satuan}`
  const rata = ada.reduce((a, d) => a + d.value, 0) / ada.length
  return (
    <div className={cn('flex flex-col gap-space-xs', className)}>
      {ringkas && (
        <p className="flex flex-wrap gap-x-space-lg gap-y-1">
          <Sorot label="Terakhir" nilai={fmt(akhir.value)} sub={akhir.judul ?? akhir.label} warna={akhir.value < 0 ? warnaNegatif : undefined} />
          {ada.length >= 3 && <Sorot label="Rata-rata" nilai={fmt(Math.round(rata * 100) / 100)} />}
        </p>
      )}
      <Ruang tinggi={tinggi}>
        <TrenEvil data={data} warna={warna} warnaNegatif={warnaNegatif ?? warna} sumbu={format} format={fmt} label={label} acuan={rujukan ? [rujukan.value] : []} />
      </Ruang>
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
  warnaNegatif = WARNA_RUGI,
  warnaPositif = WARNA_UNTUNG,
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
  // Satu arah saja: semua batang mulai dari kiri supaya mudah dibandingkan.
  const nol = dua ? 50 : 0
  return (
    <div className="flex flex-col gap-space-xs">
      {dua && (
        <span aria-hidden="true" className="flex justify-between pl-8 text-xs font-semibold text-on-surface-variant">
          <span>← loss</span>
          <span>gain →</span>
        </span>
      )}
      <ol className="flex flex-col gap-1" aria-label={label}>
        {data.map((d, i) => {
          const w = (Math.abs(d.value) / maks) * (dua ? 50 : 100)
          const neg = d.value < 0
          const keKiri = neg && dua
          const w0 = neg ? warnaNegatif : warnaPositif
          const isi = (
            <>
              <span className="flex items-baseline gap-2 text-body-sm">
                <span className={cn('tabular flex size-6 shrink-0 items-center justify-center self-center rounded-full text-xs font-bold', i < 3 ? 'bg-on-surface text-surface' : 'bg-surface-container text-on-surface-variant')}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-on-surface">{d.label}</span>
                <span className="tabular shrink-0 font-bold text-on-surface">{format(d.value)}</span>
              </span>
              <span className="cekung relative ml-8 block h-3 rounded-full bg-surface-container" aria-hidden="true">
                {nol > 0 && nol < 100 && <span className="absolute -inset-y-1 w-px" style={{ left: `${nol}%`, background: SUMBU }} />}
                <span
                  className={cn('absolute inset-y-0', keKiri ? 'grafik-sapu-kiri rounded-l-full' : cn('grafik-sapu', dua ? 'rounded-r-full' : 'rounded-full'))}
                  style={{ width: `${Math.max(1, w)}%`, background: `linear-gradient(${keKiri ? 270 : 90}deg, color-mix(in srgb, ${w0} 62%, white), ${w0})`, ...(keKiri ? { right: `${100 - nol}%` } : { left: `${nol}%` }) }}
                />
              </span>
              {d.sub && <span className="ml-8 block text-xs text-on-surface-variant">{d.sub}</span>}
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

export interface KolomDua {
  label: string
  judul?: string
  /** null = tidak ada bongkaran pada titik itu. */
  value: number | null
  sub?: string
}

/** Kolom dua arah per hari/pekan: rugi turun (merah), untung naik (kobalt) dari garis nol. */
export function KolomDuaArah({ data, label, format = singkat, tinggi = 210 }: { data: KolomDua[]; label: string; format?: (v: number) => string; tinggi?: number }) {
  if (!data.some((d) => d.value !== null)) return <Kosong label={label} />
  return (
    <Ruang tinggi={tinggi}>
      <BatangEvil data={data} warna={WARNA_UNTUNG} warnaNegatif={WARNA_RUGI} sumbu={format} format={format} label={label} kosong="Tidak ada bongkaran" acuan={[]} />
    </Ruang>
  )
}

export interface TitikSebaran {
  kunci: string
  /** Baris (mis. produk). */
  baris: string
  value: number
  judul: string
  sub?: string
}

/**
 * Sebaran: setiap titik satu kejadian, satu baris per kelompok, sumbu mendatar sama untuk semua baris.
 * Pita hijau = dalam batas. Menunjukkan apakah kerugian merata atau berasal dari beberapa kejadian saja.
 */
export function SebaranChart({ data, label, format = singkat, batas, warnaBaris, onPilih }: { data: TitikSebaran[]; label: string; format?: (v: number) => string; batas?: number; warnaBaris: (b: string, i: number) => string; onPilih?: (kunci: string) => void }) {
  const [aktif, setAktif] = useState<string | null>(null)
  if (!data.length) return <Kosong label={label} />
  const baris = [...new Set(data.map((d) => d.baris))]
  const ujung = Math.max(batas ?? 0, ...data.map((d) => Math.abs(d.value))) * 1.08 || 1
  const lebar = 320
  const tb = 56
  const pad = 8
  const tinggi = baris.length * tb + 26
  const x = (v: number) => pad + ((v + ujung) / (2 * ujung)) * (lebar - pad * 2)
  const p = data.find((d) => d.kunci === aktif)
  // Titik berdekatan ditumpuk ke atas/bawah supaya tidak saling menutupi.
  const titik = baris.flatMap((b, r) => {
    const isi = data.filter((d) => d.baris === b).sort((a, c) => a.value - c.value)
    const pos: { x: number; y: number }[] = []
    return isi.map((d) => {
      const cx = x(d.value)
      let geser = 0
      for (let k = 0; k < 7; k++) {
        geser = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 8
        if (!pos.some((q) => Math.hypot(q.x - cx, q.y - geser) < 9)) break
      }
      pos.push({ x: cx, y: geser })
      return { d, cx, cy: r * tb + 37 + Math.max(-9, Math.min(12, geser)) }
    })
  })
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${lebar} ${tinggi}`} className="w-full overflow-visible" role="img" aria-label={`${label}: ${data.length} titik, ${data.filter((d) => d.value < 0).length} di bawah nol`}>
        {batas !== undefined && <rect x={x(-batas)} y={0} width={x(batas) - x(-batas)} height={tinggi - 24} rx={6} fill={STATUS_WARNA.baik} opacity={0.16} />}
        <line x1={x(0)} x2={x(0)} y1={0} y2={tinggi - 24} stroke={ACUAN} strokeWidth={1.25} />
        {baris.map((b, r) => (
          <g key={b}>
            <line x1={pad} x2={lebar - pad} y1={(r + 1) * tb} y2={(r + 1) * tb} stroke={GRID} />
            <rect x={pad} y={r * tb + 6} width={8} height={8} rx={2} fill={warnaBaris(b, r)} />
            <text x={pad + 12} y={r * tb + 14} className="fill-on-surface text-[11px] font-semibold" stroke={SURFACE} strokeWidth={3} paintOrder="stroke">
              {b}
            </text>
          </g>
        ))}
        {titik.map(({ d, cx, cy }, i) => (
          <g key={d.kunci} tabIndex={0} role="button" aria-label={`${d.judul}: ${format(d.value)}`} className="cursor-pointer outline-none" onMouseEnter={() => setAktif(d.kunci)} onFocus={() => setAktif(d.kunci)} onMouseLeave={() => setAktif(null)} onBlur={() => setAktif(null)} onClick={() => (aktif === d.kunci ? onPilih?.(d.kunci) : setAktif(d.kunci))}>
            <circle cx={cx} cy={cy} r={11} fill="transparent" />
            <circle cx={cx} cy={cy} r={aktif === d.kunci ? 6.5 : 4.5} fill={d.value < 0 ? WARNA_RUGI : WARNA_UNTUNG} stroke={SURFACE} strokeWidth={1.5} opacity={aktif && aktif !== d.kunci ? 0.45 : 0.92} className="grafik-titik" style={{ animationDelay: `${Math.min(i, 40) * 12}ms` }} />
          </g>
        ))}
        {[-ujung, 0, ujung].map((v, i) => (
          <text key={i} x={i === 0 ? pad : i === 1 ? x(0) : lebar - pad} y={tinggi - 6} textAnchor={i === 0 ? 'start' : i === 1 ? 'middle' : 'end'} className="tabular fill-on-surface-variant text-[11px]">
            {i === 1 ? '0' : format(Math.round(v))}
          </text>
        ))}
      </svg>
      {p && <Tooltip kiriPersen={(x(p.value) / lebar) * 100} warna={p.value < 0 ? WARNA_RUGI : WARNA_UNTUNG} judul={p.judul} nilai={format(p.value)} sub={p.sub} />}
    </div>
  )
}
