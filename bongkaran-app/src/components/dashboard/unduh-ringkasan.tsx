import { useState } from 'react'
import { FileDown, LoaderCircle, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { labelPeriode, type PeriodeDashboard } from '@/components/dashboard/periode'
import { useKpiFinance, useKpiHsse, useKpiOperation, type HasilKpi } from '@/components/dashboard/kpi-highlight'
import { useApp } from '@/lib/app-state'
import { ekspor } from '@/lib/ekspor'
import { formatTanggalIso } from '@/lib/date'
import { grupLoss, ringkasLoss, tripLoss } from '@/lib/losses'
import { cn } from '@/lib/utils'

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
 * Unduh seluruh dashboard (KPI Operation, Sales/Finance, HSSE sesuai akses, bongkaran & losses) sebagai satu
 * Executive Summary PDF untuk periode terpilih.
 */
export function UnduhRingkasan({ periode, modul, className }: { periode: PeriodeDashboard; modul: { operation: boolean; finance: boolean; hsse: boolean }; className?: string }) {
  const app = useApp()
  const toast = useToast()
  const op = useKpiOperation(periode)
  const fin = useKpiFinance(periode)
  const hsse = useKpiHsse(periode)
  const [busy, setBusy] = useState(false)
  const siap = app.loaded && (!modul.operation || op.kini) && (!modul.finance || fin.kini) && (!modul.hsse || hsse.kini)

  const unduh = async () => {
    setBusy(true)
    try {
      await ekspor('Membuat Executive Summary', async (lapor) => {
        lapor(6, 'Mengumpulkan data dashboard')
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
            modul: [
              ...(modul.operation ? pakai('Operation, Delivery & Kualitas', op) : []),
              ...(modul.finance ? pakai('Sales / Finance', fin) : []),
              ...(modul.hsse ? pakai('HSSE', hsse) : []),
            ],
            losses,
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
    <Button variant="soft" className={cn('w-full sm:w-auto', className)} disabled={!siap || busy} onClick={() => void unduh()}>
      {busy || !siap ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileDown aria-hidden="true" />}
      Unduh executive summary
    </Button>
  )
}
