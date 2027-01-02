import { Link } from 'react-router-dom'
import { Check, Undo2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Pill } from '@/components/ui/pill'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso } from '@/lib/date'
import { labelStatusBa, menungguPeran, ringkasReport, statusBa, TONE_STATUS_BA } from '@/lib/persetujuan'
import type { Report } from '@/lib/sop'
import { cn } from '@/lib/utils'

const waktu = (iso?: string) => (iso ? `${formatTanggalIso(iso.slice(0, 10))} ${new Date(iso).toTimeString().slice(0, 5)}` : '')

/** Pil status BA (Berjalan / Menunggu Pengawas / Menunggu ABH / Closed / Dikembalikan). */
export function PillStatusBa({ report }: { report: Report }) {
  const r = ringkasReport(report)
  return <Pill tone={TONE_STATUS_BA[statusBa(r)]}>{labelStatusBa(r)}</Pill>
}

/**
 * Progres persetujuan BA: selesai kepala shift -> verifikasi Pengawas -> persetujuan ABH (Closed).
 * Menampilkan pengembalian terakhir bila ada dan tombol ke halaman Persetujuan BA bila giliran peran ini.
 */
export function ProgresPersetujuan({ report, tanpaTombol }: { report: Report; tanpaTombol?: boolean }) {
  const app = useApp()
  const d = report.data
  const r = ringkasReport(report)
  const st = statusBa(r)
  const p = d.persetujuan
  const kembali = p?.kembali?.[p.kembali.length - 1]
  const langkah = [
    { judul: 'Selesai kepala shift', done: report.status !== 'draft', info: report.finishedAt ? waktu(new Date(report.finishedAt).toISOString()) : st === 'dikembalikan' ? 'Menunggu revisi' : 'Belum' },
    {
      judul: 'Verifikasi Pengawas',
      done: !!d.ttd?.pengawas?.img,
      info: d.ttd?.pengawas?.img ? `${d.ttd.pengawas.nama || '-'} · ${waktu(p?.pengawas?.at || d.ttd.pengawas.at)}` : st === 'menunggu-pengawas' ? 'Menunggu' : 'Belum',
      catatan: p?.pengawas?.catatan,
    },
    {
      judul: 'Persetujuan ABH · Closed',
      done: !!d.ttd?.abh?.img && !!d.ttd?.pengawas?.img,
      info: d.ttd?.abh?.img ? `${d.ttd.abh.nama || '-'} · ${waktu(p?.abh?.at || d.ttd.abh.at)}` : st === 'menunggu-abh' ? 'Menunggu' : 'Belum',
      catatan: p?.abh?.catatan,
    },
  ]
  const aktif = langkah.findIndex((l) => !l.done)
  return (
    <div className="flex flex-col gap-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body-sm font-semibold text-on-surface-variant">Progres persetujuan BA</span>
        <Pill tone={TONE_STATUS_BA[st]}>{labelStatusBa(r)}</Pill>
      </div>
      {kembali && (st === 'dikembalikan' || st === 'menunggu-pengawas') && (
        <div className="flex items-start gap-space-xs rounded-md bg-error-container/50 p-space-sm text-body-sm text-on-error-container">
          <Undo2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            Dikembalikan oleh <b>{kembali.nama}</b> ({kembali.peran === 'abh' ? 'ABH' : 'Pengawas'}) {waktu(kembali.at)}: {kembali.alasan}
          </span>
        </div>
      )}
      <ol className="flex flex-col">
        {langkah.map((l, i) => (
          <li key={l.judul} className="relative flex gap-space-sm pb-space-sm last:pb-0">
            {i < langkah.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-6 bottom-0 w-0.5 bg-outline-variant/60" />}
            <span
              aria-hidden="true"
              className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', l.done ? 'bg-emerald-600 text-white' : i === aktif && st !== 'berjalan' && st !== 'dikembalikan' ? 'bg-primary-container ring-4 ring-primary-fixed' : 'bg-outline-variant')}
            >
              {l.done && <Check className="size-3.5" />}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-body-md font-semibold text-on-surface">
                {l.judul}
                <span className="sr-only">{l.done ? ', selesai' : ', belum'}</span>
              </span>
              <span className="text-body-sm text-on-surface-variant">{l.info}</span>
              {'catatan' in l && l.catatan ? <span className="text-body-sm italic text-on-surface">“{l.catatan}”</span> : null}
            </span>
          </li>
        ))}
      </ol>
      {!tanpaTombol && menungguPeran(r, app.role) && (
        <Link to={`/persetujuan/ba/${encodeURIComponent(report.id)}`} className={buttonVariants({ size: 'lg' })}>
          {app.role === 'abh' ? 'Buka persetujuan ABH' : 'Buka verifikasi Pengawas'}
        </Link>
      )}
    </div>
  )
}
