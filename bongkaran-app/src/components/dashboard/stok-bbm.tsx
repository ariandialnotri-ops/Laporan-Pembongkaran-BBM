import { useId, useMemo } from 'react'
import { CircleAlert, CircleCheck, Fuel, TriangleAlert } from 'lucide-react'
import { InfoPop } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import type { StokRecord } from '@/lib/daily'
import { formatTanggalIso } from '@/lib/date'
import { parseAngka } from '@/lib/format'
import { TANKS } from '@/lib/tank'
import { warnaProduk } from '@/lib/warna-produk'
import { cn } from '@/lib/utils'
import { STATUS_WARNA } from '@/components/dashboard/charts'

/** Batas status isi tangki (% kapasitas produk). */
const BATAS_KRITIS = 20
const BATAS_RENDAH = 40

type Status = 'kritis' | 'rendah' | 'aman'
const STATUS: Record<Status, { label: string; warna: string; Ikon: typeof CircleCheck; teks: string }> = {
  kritis: { label: 'Kritis', warna: STATUS_WARNA.kritis, Ikon: CircleAlert, teks: 'text-error' },
  rendah: { label: 'Rendah', warna: STATUS_WARNA.peringatan, Ikon: TriangleAlert, teks: 'text-amber-900' },
  aman: { label: 'Aman', warna: STATUS_WARNA.baik, Ikon: CircleCheck, teks: 'text-emerald-800' },
}

interface Titik {
  waktu: string
  liter: number
  sumber: string
}

const tanpaTahun = (iso: string) => formatTanggalIso(iso).replace(/ \d{4}$/, '')
const sama = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()

/**
 * Status stok BBM per produk: pengukuran terakhir (stok awal shift atau stok akhir Tank Delivery Report
 * setelah bongkar, mana yang lebih baru) dibanding kapasitas total tangki produk itu. Digambar sebagai gauge setengah lingkaran berwarna produk.
 */
export function KartuStokBbm({ className }: { className?: string }) {
  const app = useApp()
  const data = useMemo(() => {
    const produk = [...new Set(TANKS.map((t) => t.produk))]
    const stok = app.daily.filter((d): d is StokRecord => d.kind === 'stok')
    return produk
      .map((p, i) => {
        const kapasitas = TANKS.filter((t) => sama(t.produk, p)).reduce((n, t) => n + t.capacity, 0)
        const titik: Titik[] = []
        for (const s of stok) {
          const key = Object.keys(s.data.items).find((k) => sama(k, p))
          const v = key ? parseAngka(s.data.items[key].volume) : null
          if (v !== null && v >= 0) titik.push({ waktu: new Date(s.createdAt).toISOString(), liter: v, sumber: `Shift ${s.shift}, ${tanpaTahun(s.tanggal)}` })
        }
        for (const r of app.reports) {
          if (r.status !== 'selesai' || !sama(r.produk, p) || r.realStok === null) continue
          const jam = r.jamSelesai || r.jam || '00:00'
          titik.push({ waktu: new Date(`${r.tanggal}T${jam.padStart(5, '0')}:00`).toISOString(), liter: r.realStok, sumber: `Bongkar ${tanpaTahun(r.tanggal)}, ${jam}` })
        }
        titik.sort((a, b) => a.waktu.localeCompare(b.waktu))
        const akhir = titik[titik.length - 1] ?? null
        const persen = akhir && kapasitas ? Math.min(100, (akhir.liter / kapasitas) * 100) : null
        const bulat = persen === null ? null : Math.round(persen)
        const status: Status | null = bulat === null ? null : bulat < BATAS_KRITIS ? 'kritis' : bulat < BATAS_RENDAH ? 'rendah' : 'aman'
        return { produk: p, warna: warnaProduk(p, i), kapasitas, akhir, persen, status }
      })
      .filter((x) => x.kapasitas > 0)
  }, [app.daily, app.reports])

  if (!data.length) return null
  const perhatian = data.filter((d) => d.status === 'kritis' || d.status === 'rendah').length
  return (
    <section aria-labelledby="stok-bbm" className={cn('flex flex-col gap-3 glass-2 rounded-lg p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Fuel aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="flex min-w-0 flex-col">
            <h2 id="stok-bbm" className="text-headline-md font-bold text-on-surface">
              Status Stok BBM
            </h2>
            <span className="text-xs text-on-surface-variant">{perhatian ? `${perhatian} produk perlu perhatian` : 'Isi tangki per produk'}</span>
          </span>
          <InfoPop judul="Status Stok BBM">
            <p>Stok = pengukuran terakhir: stok awal shift atau stok akhir Tank Delivery Report sesudah bongkar, mana yang lebih baru.</p>
            <p>
              Persen dihitung dari kapasitas total tangki produk itu (tabel kalibrasi). Kritis di bawah {BATAS_KRITIS}%, rendah di bawah {BATAS_RENDAH}%.
            </p>
            <p>Angka tengah = volume stok. Persen di ujung jarum = isi terhadap kapasitas. Dua tanda yang lebih tegas = batas kritis dan rendah.</p>
          </InfoPop>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-x-space-md gap-y-space-md sm:grid-cols-3 lg:grid-cols-5">
        {data.map((d, i) => {
          const st = d.status ? STATUS[d.status] : null
          return (
            <li key={d.produk} className={cn('flex min-w-0 flex-col items-center text-center', i === data.length - 1 && i % 2 === 0 && 'col-span-2 mx-auto w-1/2 sm:col-span-1 sm:w-full')}>
              <span className="max-w-full truncate text-body-sm font-semibold text-on-surface">{d.produk}</span>
              <Gauge persen={d.persen} liter={d.akhir?.liter ?? null} warna={d.warna} label={`Stok ${d.produk}`} />
              {st ? (
                <span className={cn('flex mt-1 items-center gap-1 text-body-sm font-semibold', st.teks)}>
                  <st.Ikon aria-hidden="true" className="size-3.5" />
                  {st.label}
                </span>
              ) : (
                <span className="text-body-sm text-on-surface-variant">Belum ada data</span>
              )}
              <span className="tabular text-xs text-on-surface-variant">
                Kapasitas {Math.round(d.kapasitas).toLocaleString('id-ID')} L
              </span>
              {d.akhir && <span className="text-xs text-on-surface-variant">{d.akhir.sumber}</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const CX = 100
const CY = 98
const LUAR = 84
const DALAM = 57

/** Titik pada busur: 0% di kiri, 50% di puncak, 100% di kanan. */
const titikBusur = (persen: number, r: number) => {
  const s = Math.PI * (1 - persen / 100)
  return [CX + r * Math.cos(s), CY - r * Math.sin(s)] as const
}
/** Pita setengah lingkaran dari `a`% sampai `b`%. */
function pita(a: number, b: number, luar: number, dalam: number) {
  const f = ([x, y]: readonly [number, number]) => `${x.toFixed(2)},${y.toFixed(2)}`
  return `M${f(titikBusur(a, luar))} A${luar},${luar} 0 0 1 ${f(titikBusur(b, luar))} L${f(titikBusur(b, dalam))} A${dalam},${dalam} 0 0 0 ${f(titikBusur(a, dalam))} Z`
}

/**
 * Gauge setengah lingkaran: isi berwarna produk, makin pekat ke ujung, dengan jarum gelap tepat di persen isi
 * dan persennya tertulis di ujung jarum. Angka tengah = volume stok dalam liter.
 * Tanda kecil tiap 10%; batas kritis & rendah lebih tegas.
 */
function Gauge({ persen, liter, warna, label }: { persen: number | null; liter: number | null; warna: string; label: string }) {
  const id = useId()
  const v = persen ?? 0
  const [ux, uy] = titikBusur(v, (LUAR + DALAM) / 2)
  const [ax, ay] = titikBusur(0, (LUAR + DALAM) / 2)
  const [j1x, j1y] = titikBusur(v, DALAM - 2)
  const [j2x, j2y] = titikBusur(v, DALAM + 13)
  // Dekat kedua ujung busur, persen ditulis di bawah ujungnya supaya tidak menabrak gauge di sebelahnya.
  const ujung = v < 14 || v > 86
  const [px, py] = ujung ? [v < 50 ? CX - (LUAR + DALAM) / 2 : CX + (LUAR + DALAM) / 2, CY + 9] : titikBusur(v, LUAR + 14)
  const gelap = `color-mix(in srgb, ${warna} 78%, #14202e)`
  return (
    <svg role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen === null ? undefined : Math.round(persen)} aria-valuetext={persen === null ? 'Belum ada data' : `${Math.round(liter ?? 0).toLocaleString('id-ID')} liter, ${Math.round(persen)}%`} viewBox="6 -12 188 114" className="w-full max-w-56 overflow-visible">
      <defs>
        {/* Pekat ke arah jarum */}
        <linearGradient id={`${id}i`} gradientUnits="userSpaceOnUse" x1={ax} y1={ay} x2={v > 3 ? ux : ax + 1} y2={v > 3 ? uy : ay}>
          <stop offset="0" stopColor={warna} stopOpacity={0.22} />
          <stop offset="0.55" stopColor={warna} stopOpacity={0.8} />
          <stop offset="1" stopColor={warna} />
        </linearGradient>
        {/* Terang di tepi luar, gelap di tepi dalam */}
        <radialGradient id={`${id}r`} gradientUnits="userSpaceOnUse" cx={CX} cy={CY} r={LUAR}>
          <stop offset={DALAM / LUAR} stopColor={gelap} stopOpacity={0.55} />
          <stop offset="0.8" stopColor={warna} stopOpacity={0} />
          <stop offset="0.93" stopColor="#ffffff" stopOpacity={0.42} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0.05} />
        </radialGradient>
        <linearGradient id={`${id}j`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={warna} stopOpacity={0.24} />
          <stop offset="1" stopColor={warna} stopOpacity={0.07} />
        </linearGradient>
        <radialGradient id={`${id}g`} gradientUnits="userSpaceOnUse" cx={ux} cy={uy} r={46}>
          <stop offset="0" stopColor={warna} stopOpacity={0.5} />
          <stop offset="1" stopColor={warna} stopOpacity={0} />
        </radialGradient>
        <pattern id={`${id}t`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.85" fill="#ffffff" />
        </pattern>
        <radialGradient id={`${id}p`} gradientUnits="userSpaceOnUse" cx={ux} cy={uy} r={62}>
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.9} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
        <mask id={`${id}m`}>
          <path d={pita(0, v, LUAR, DALAM)} fill={`url(#${id}p)`} />
        </mask>
      </defs>
      <path d={pita(0, 100, LUAR + 4, LUAR)} fill={`url(#${id}j)`} />
      <path d={pita(0, 100, LUAR, DALAM)} fill={`url(#${id}j)`} />
      {persen !== null && persen > 0 && (
        <g className="grafik-muncul">
          <path d={pita(v, 100, LUAR, DALAM)} fill={`url(#${id}g)`} />
          <path d={pita(0, v, LUAR, DALAM)} fill={`url(#${id}i)`} />
          <path d={pita(0, v, LUAR, DALAM)} fill={`url(#${id}r)`} />
          <rect x={0} y={0} width={200} height={110} fill={`url(#${id}t)`} mask={`url(#${id}m)`} />
        </g>
      )}
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((t) => {
        const batas = t === BATAS_KRITIS || t === BATAS_RENDAH
        const [x1, y1] = titikBusur(t, DALAM + 2.5)
        const [x2, y2] = titikBusur(t, DALAM + (batas ? 9 : 6.5))
        return <line key={t} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2b2f36" strokeOpacity={batas ? 0.7 : 0.28} strokeWidth={batas ? 1.8 : 1.3} strokeLinecap="round" />
      })}
      {persen !== null && <line x1={j1x} y1={j1y} x2={j2x} y2={j2y} stroke="#2b2f36" strokeWidth={3.6} strokeLinecap="round" />}
      {persen !== null && (
        <text x={px} y={py + 5} textAnchor="middle" className="tabular fill-on-surface text-[14px] font-bold">
          {Math.round(persen)}%
        </text>
      )}
      <text x={CX} y={CY - 16} textAnchor="middle" className="tabular fill-on-surface text-[20px] font-bold">
        {liter === null ? '-' : Math.round(liter).toLocaleString('id-ID')}
      </text>
      <text x={CX} y={CY - 2} textAnchor="middle" className="fill-on-surface-variant text-[12.5px]">
        liter
      </text>
    </svg>
  )
}
