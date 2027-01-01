import { useMemo } from 'react'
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
  rendah: { label: 'Rendah', warna: STATUS_WARNA.peringatan, Ikon: TriangleAlert, teks: 'text-amber-800' },
  aman: { label: 'Aman', warna: STATUS_WARNA.baik, Ikon: CircleCheck, teks: 'text-emerald-800' },
}

interface Titik {
  waktu: string
  liter: number
  sumber: string
}

const sama = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()

/**
 * Status stok BBM per produk: pengukuran terakhir (stok awal shift atau stok akhir Tank Delivery Report
 * setelah bongkar, mana yang lebih baru) dibanding kapasitas total tangki produk itu, plus tren 14 pengukuran.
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
          if (v !== null && v >= 0) titik.push({ waktu: new Date(s.createdAt).toISOString(), liter: v, sumber: `Stok awal shift ${s.shift}, ${formatTanggalIso(s.tanggal)}` })
        }
        for (const r of app.reports) {
          if (r.status !== 'selesai' || !sama(r.produk, p) || r.realStok === null) continue
          const jam = r.jamSelesai || r.jam || '00:00'
          titik.push({ waktu: new Date(`${r.tanggal}T${jam.padStart(5, '0')}:00`).toISOString(), liter: r.realStok, sumber: `Stok akhir bongkar, ${formatTanggalIso(r.tanggal)} ${jam}` })
        }
        titik.sort((a, b) => a.waktu.localeCompare(b.waktu))
        const akhir = titik[titik.length - 1] ?? null
        const persen = akhir && kapasitas ? Math.min(100, (akhir.liter / kapasitas) * 100) : null
        const bulat = persen === null ? null : Math.round(persen)
        const status: Status | null = bulat === null ? null : bulat < BATAS_KRITIS ? 'kritis' : bulat < BATAS_RENDAH ? 'rendah' : 'aman'
        return { produk: p, warna: warnaProduk(p, i), kapasitas, akhir, persen, status, tren: titik.slice(-14) }
      })
      .filter((x) => x.kapasitas > 0)
  }, [app.daily, app.reports])

  if (!data.length) return null
  const perhatian = data.filter((d) => d.status === 'kritis' || d.status === 'rendah').length
  return (
    <section aria-labelledby="stok-bbm" className={cn('flex flex-col gap-3 rounded-md bg-surface-container-lowest p-4 shadow-sm', className)}>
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
            <p>Garis kecil di kanan: 14 pengukuran terakhir.</p>
          </InfoPop>
        </div>
      </div>
      <ul className="flex flex-col gap-3">
        {data.map((d) => {
          const st = d.status ? STATUS[d.status] : null
          return (
            <li key={d.produk} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-body-sm">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-on-surface">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: d.warna }} />
                  <span className="truncate">{d.produk}</span>
                </span>
                {st ? (
                  <span className={cn('flex shrink-0 items-center gap-1 font-semibold', st.teks)}>
                    <st.Ikon aria-hidden="true" className="size-3.5" />
                    {st.label}
                  </span>
                ) : (
                  <span className="shrink-0 text-on-surface-variant">Belum ada data</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div
                  role="meter"
                  aria-label={`Stok ${d.produk}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={d.persen !== null ? Math.round(d.persen) : undefined}
                  title={d.akhir ? d.akhir.sumber : undefined}
                  className="relative h-3 flex-1 overflow-hidden rounded-full bg-surface-container-high"
                >
                  {d.persen !== null && <div className="h-full rounded-full" style={{ width: `${Math.max(2, d.persen)}%`, background: st?.warna }} />}
                  <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${BATAS_KRITIS}%` }} />
                  <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${BATAS_RENDAH}%` }} />
                </div>
                <span className="tabular w-12 text-right text-body-sm font-bold text-on-surface">{d.persen !== null ? `${Math.round(d.persen)}%` : '-'}</span>
                <Tren titik={d.tren} kapasitas={d.kapasitas} warna={d.warna} />
              </div>
              <span className="tabular text-xs text-on-surface-variant">
                {d.akhir ? `${Math.round(d.akhir.liter).toLocaleString('id-ID')} dari ${Math.round(d.kapasitas).toLocaleString('id-ID')} L · ${d.akhir.sumber}` : `Kapasitas ${Math.round(d.kapasitas).toLocaleString('id-ID')} L`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Tren({ titik, kapasitas, warna }: { titik: Titik[]; kapasitas: number; warna: string }) {
  const W = 64
  const H = 22
  if (titik.length < 2) return <span className="w-16" aria-hidden="true" />
  const pts = titik.map((t, i) => `${((i / (titik.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 2 - (Math.min(t.liter, kapasitas) / kapasitas) * (H - 4)).toFixed(1)}`).join(' ')
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="shrink-0">
      <polyline points={pts} fill="none" stroke={warna} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
