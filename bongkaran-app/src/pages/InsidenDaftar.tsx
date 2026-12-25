import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ChevronRight, CircleCheck, Plus } from 'lucide-react'
import { ChipFilter } from '@/components/bongkaran/chip-filter'
import { Loading } from '@/components/bongkaran/load-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { IkonIlustrasi } from '@/components/ui/ikon-ilustrasi'
import { Pill } from '@/components/ui/pill'
import { useApp, useSyncOnOpen } from '@/lib/app-state'
import type { InsidenRecord } from '@/lib/daily'
import { formatTanggalIso } from '@/lib/date'
import { ILUS_JENIS, JENIS_INSIDEN, saringStatus, statusMeta, SARINGAN_STATUS, umurLaporan, waktuClosed, type SaringanStatus } from '@/lib/insiden'
import { cn } from '@/lib/utils'

const PER_HALAMAN = 20

/** Lapor Kejadian > satu jenis: laporan yang belum & sudah closed, dengan tombol lapor baru di atasnya. */
export function InsidenDaftar() {
  const app = useApp()
  useSyncOnOpen()
  const { jenis = '' } = useParams()
  const [status, setStatus] = useState<SaringanStatus>('belum')
  const [batas, setBatas] = useState(PER_HALAMAN)
  const info = JENIS_INSIDEN.find((j) => j.value === jenis)
  if (!info) return <Navigate to="/insiden/baru" replace />
  if (!app.loaded) return <Loading />

  const semua = app.daily.filter((d): d is InsidenRecord => d.kind === 'insiden' && d.data.jenis === info.value)
  const rows = saringStatus(semua, status)
  const nama = info.label.toLowerCase()

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-center gap-space-sm">
          <IkonIlustrasi nama={ILUS_JENIS[info.value]} className="size-14 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col">
            <h2 className="text-headline-md font-bold text-on-surface">{info.label}</h2>
            <span className="text-body-sm text-on-surface-variant">{info.desc}</span>
          </span>
        </div>
        <Link to={`/insiden/baru/${info.value}`} className={buttonVariants({ size: 'lg' })}>
          <Plus aria-hidden="true" />
          Lapor {nama} baru
        </Link>
      </GlassCard>

      <div className="animate-entrance-2">
        <ChipFilter
          label="Status laporan"
          value={status}
          onChange={(v) => {
            setStatus(v)
            setBatas(PER_HALAMAN)
          }}
          options={SARINGAN_STATUS.map((x) => ({ value: x.value, label: `${x.label} ${saringStatus(semua, x.value).length}` }))}
        />
      </div>

      {rows.length ? (
        <ul className="animate-entrance-3 flex flex-col gap-space-xs">
          {rows.slice(0, batas).map((r) => (
            <li key={r.id}>
              <Kartu r={r} />
            </li>
          ))}
        </ul>
      ) : (
        <GlassCard level={1} className="animate-entrance-3 flex flex-col items-center gap-space-xs p-space-lg text-center">
          <CircleCheck aria-hidden="true" className="size-8 text-emerald-600" />
          <span className="text-body-md font-semibold text-on-surface">{status === 'belum' && semua.length ? `Semua laporan ${nama} sudah closed` : `Belum ada laporan ${nama}${status === 'belum' ? '' : ' dengan status ini'}`}</span>
        </GlassCard>
      )}
      {rows.length > batas && (
        <Button variant="glass" onClick={() => setBatas((n) => n + PER_HALAMAN)}>
          Tampilkan {Math.min(PER_HALAMAN, rows.length - batas)} lagi
        </Button>
      )}
    </div>
  )
}

function Kartu({ r }: { r: InsidenRecord }) {
  const d = r.data
  const s = statusMeta(d.status)
  const closed = waktuClosed(d)
  const umur = umurLaporan(r)
  return (
    <Link to={`/laporan/insiden/${encodeURIComponent(r.id)}`} className="glass-2 flex items-center gap-space-sm rounded-lg p-space-md transition-transform duration-200 active:scale-[0.99]">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-start justify-between gap-space-xs">
          <span className="min-w-0 text-body-md font-bold text-on-surface">{d.aset || d.kategori}</span>
          <Pill tone={s.tone}>{s.label}</Pill>
        </span>
        <span className="line-clamp-2 text-body-sm text-on-surface">{d.uraian}</span>
        <span className="tabular text-body-sm text-on-surface-variant">
          {formatTanggalIso(r.tanggal)} {d.jam} · {d.lokasi}
        </span>
        {d.status === 'selesai' ? (
          closed && <span className="text-body-sm font-semibold text-emerald-800">Closed {formatTanggalIso(closed.tanggal)}{closed.oleh ? ` oleh ${closed.oleh}` : ''}</span>
        ) : (
          <span className={cn('text-body-sm font-semibold', umur >= 7 ? 'text-error' : 'text-amber-800')}>{umur ? `Belum closed ${umur} hari` : 'Dilaporkan hari ini'}</span>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
    </Link>
  )
}
