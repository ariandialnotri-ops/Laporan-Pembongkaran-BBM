import { useMemo, useState } from 'react'
import { CalendarClock, Plus, Trash2 } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Sheet } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { genId } from '@/lib/image'
import { JENIS_IZIN, kondisiIzin, labelStatus, STATUS_PENGAJUAN, type Izin, type IzinData, type JenisIzin, type StatusPengajuan } from '@/lib/nfr'
import { useCatatan } from '@/lib/use-catatan'
import { cn } from '@/lib/utils'
import { InfoHalaman } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const NADA = { berakhir: 'error', segera: 'primary', berlaku: 'success' } as const
const nadaStatus = (s: StatusPengajuan) => (s === 'disetujui' ? 'success' : s === 'ditolak' ? 'error' : s === 'belum' ? 'neutral' : 'cyan')

/** Finance > Izin Tenant & BAK: masa berlaku izin prinsip tenant NFR & BAK, status dan progres perpanjangan. */
export default function IzinTenant() {
  const app = useApp()
  const { recs, error, muat } = useCatatan<IzinData>('izin', '2000-01-01', '2999-12-31')
  const [filter, setFilter] = useState<'semua' | JenisIzin>('semua')
  const [buka, setBuka] = useState<Izin | 'baru' | null>(null)
  const hari = todayIso()
  const urut = useMemo(() => [...(recs ?? [])].sort((a, b) => a.tanggal.localeCompare(b.tanggal)), [recs])
  if (!app.loaded || recs === null) return <Loading />
  const tampil = urut.filter((r) => filter === 'semua' || r.data.jenis === filter)
  const hitung = (k: 'berakhir' | 'segera' | 'berlaku') => urut.filter((r) => kondisiIzin(r.data, hari).kode === k).length
  const tabs = ['semua', 'izin_prinsip', 'bak'] as const
  return (
    <div className="flex flex-col gap-space-md">
      <InfoHalaman judul="Izin Tenant & BAK">
        <p>Email pengingat dikirim otomatis ke ABH & Admin 90, 60, dan 30 hari sebelum berakhir, kecuali perpanjangannya sudah disetujui.</p>
      </InfoHalaman>
      <GlassCard className="grid grid-cols-3 gap-space-sm p-space-md text-center">
        {(
          [
            ['berakhir', 'Sudah berakhir', 'text-error'],
            ['segera', '≤ 90 hari', 'text-amber-700'],
            ['berlaku', 'Berlaku', 'text-emerald-700'],
          ] as const
        ).map(([k, l, c]) => (
          <div key={k} className="flex flex-col">
            <b className={cn('text-headline-lg tabular-nums', c)}>{hitung(k)}</b>
            <span className="text-body-sm text-on-surface-variant">{l}</span>
          </div>
        ))}
      </GlassCard>
      <Button size="lg" onClick={() => setBuka('baru')}>
        <Plus aria-hidden="true" />
        Tambah izin / BAK
      </Button>
      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
        <TabsList count={3} index={tabs.indexOf(filter)}>
          <TabsTrigger value="semua">Semua</TabsTrigger>
          <TabsTrigger value="izin_prinsip">Izin Prinsip</TabsTrigger>
          <TabsTrigger value="bak">BAK</TabsTrigger>
        </TabsList>
      </Tabs>
      <ErrorBox text={error} />
      {!tampil.length && <p className="px-space-xs text-body-sm text-on-surface-variant">Belum ada data.</p>}
      <ul className="flex flex-col gap-2">
        {tampil.map((r) => {
          const k = kondisiIzin(r.data, hari)
          const akhir = r.data.progres[r.data.progres.length - 1]
          return (
            <li key={r.id}>
              <button type="button" onClick={() => setBuka(r)} className={cn('flex w-full flex-col gap-1 rounded-md border bg-surface-container-lowest p-space-sm text-left', k.kode === 'berakhir' ? 'border-error/60' : k.kode === 'segera' ? 'border-amber-400' : 'border-outline-variant/60')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-body-md font-semibold text-on-surface">{r.data.tenant}</span>
                    <span className="text-body-sm text-on-surface-variant">
                      {JENIS_IZIN.find((j) => j.key === r.data.jenis)?.pendek}
                      {r.data.usaha ? ` · ${r.data.usaha}` : ''}
                      {r.data.nomor ? ` · No. ${r.data.nomor}` : ''}
                    </span>
                  </div>
                  <Pill tone={NADA[k.kode]}>{k.teks}</Pill>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-body-sm">
                  <span className="text-on-surface-variant">Berakhir {formatTanggalIso(r.data.berakhir)}</span>
                  <Pill tone={nadaStatus(r.data.status)}>{labelStatus(r.data.status)}</Pill>
                </div>
                {akhir && (
                  <span className="text-body-sm text-on-surface-variant">
                    Progres terakhir {formatTanggalIso(akhir.tanggal)}: {akhir.catatan || labelStatus(akhir.status)}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {buka && <LembarIzin izin={buka === 'baru' ? null : buka} onTutup={() => setBuka(null)} onUbah={muat} />}
    </div>
  )
}

const kosong = (): IzinData => ({ jenis: 'izin_prinsip', tenant: '', usaha: '', nomor: '', penerbit: '', mulai: '', berakhir: '', pic: '', status: 'belum', progres: [], catatan: '' })

function LembarIzin({ izin, onTutup, onUbah }: { izin: Izin | null; onTutup: () => void; onUbah: () => Promise<unknown> }) {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const [d, setD] = useState<IzinData>(() => ({ ...kosong(), ...izin?.data }))
  const [prog, setProg] = useState<{ status: StatusPengajuan; catatan: string; tanggal: string }>({ status: izin?.data.status ?? 'belum', catatan: '', tanggal: todayIso() })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (p: Partial<IzinData>) => setD((x) => ({ ...x, ...p }))

  async function simpan() {
    setErr(null)
    if (!d.tenant.trim()) return setErr('Nama tenant / pihak wajib diisi.')
    if (!d.berakhir) return setErr('Tanggal berakhir wajib diisi.')
    if (d.mulai && d.mulai > d.berakhir) return setErr('Tanggal mulai melewati tanggal berakhir.')
    let data: IzinData = { ...d, tenant: d.tenant.trim(), usaha: d.usaha.trim(), nomor: d.nomor.trim(), penerbit: d.penerbit.trim(), pic: d.pic.trim(), catatan: d.catatan.trim() }
    // Progres baru dicatat bila status berubah atau ada catatan.
    if (prog.catatan.trim() || prog.status !== (izin?.data.status ?? 'belum')) {
      data = { ...data, status: prog.status, progres: [...data.progres, { tanggal: prog.tanggal, status: prog.status, catatan: prog.catatan.trim(), oleh: app.displayName }] }
    }
    setBusy(true)
    try {
      await app.backend.saveCatatan<IzinData>('izin', { id: izin?.id ?? genId('izin'), tanggal: data.berakhir, shift: 0, data, createdAt: izin?.createdAt ?? Date.now(), updatedAt: Date.now(), createdBy: null })
      toast('Tersimpan')
      await onUbah()
      onTutup()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }
  async function hapus() {
    if (!izin || !(await konfirmasi({ jenis: 'hapus', judul: 'Hapus data izin?', pesan: <>Data <b>{izin.data.tenant}</b> beserta riwayat progresnya akan dihapus.</> }))) return
    try {
      await app.backend.deleteCatatan('izin', izin.id)
      await onUbah()
      onTutup()
    } catch (e) {
      setErr(pesan(e))
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title={izin ? izin.data.tenant : 'Izin / BAK baru'}
      footer={
        <>
          {izin && ['abh', 'pengawas'].includes(app.role) && (
            <Button variant="ghost" size="lg" aria-label="Hapus" onClick={() => void hapus()}>
              <Trash2 aria-hidden="true" className="text-error" />
            </Button>
          )}
          <Button size="lg" className="flex-1" disabled={busy} onClick={() => void simpan()}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </>
      }
    >
      <Field label="Jenis dokumen">
        <div className="grid grid-cols-2 gap-2">
          {JENIS_IZIN.map((j) => (
            <button key={j.key} type="button" onClick={() => set({ jenis: j.key })} className={cn('min-h-12 rounded-md border px-2 text-body-sm font-semibold', d.jenis === j.key ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant')}>
              {j.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label={d.jenis === 'bak' ? 'Pihak yang bersepakat' : 'Nama tenant'} htmlFor="tenant">
        <Input id="tenant" value={d.tenant} onChange={(e) => set({ tenant: e.target.value })} />
      </Field>
      <Field label="Jenis usaha / perihal" htmlFor="usaha">
        <Input id="usaha" value={d.usaha} onChange={(e) => set({ usaha: e.target.value })} placeholder="Mis. minimarket, ATM, kafe, sewa lahan" />
      </Field>
      <div className="grid grid-cols-2 gap-space-sm">
        <Field label="Nomor dokumen" htmlFor="nomor">
          <Input id="nomor" value={d.nomor} onChange={(e) => set({ nomor: e.target.value })} />
        </Field>
        <Field label="Penerbit / penandatangan" htmlFor="penerbit">
          <Input id="penerbit" value={d.penerbit} onChange={(e) => set({ penerbit: e.target.value })} />
        </Field>
        <Field label="Berlaku mulai" htmlFor="mulai">
          <Input id="mulai" type="date" value={d.mulai} onChange={(e) => set({ mulai: e.target.value })} />
        </Field>
        <Field label="Berakhir *" htmlFor="berakhir">
          <Input id="berakhir" type="date" value={d.berakhir} onChange={(e) => set({ berakhir: e.target.value })} />
        </Field>
      </div>
      <Field label="PIC" htmlFor="pic">
        <Input id="pic" value={d.pic} onChange={(e) => set({ pic: e.target.value })} placeholder="Penanggung jawab pengurusan" />
      </Field>
      <Field label="Catatan" htmlFor="catatan">
        <Textarea id="catatan" value={d.catatan} onChange={(e) => set({ catatan: e.target.value })} rows={2} />
      </Field>

      <div className="flex flex-col gap-space-sm rounded-md border border-outline-variant/60 p-space-sm">
        <span className="flex items-center gap-2 text-body-md font-bold text-on-surface">
          <CalendarClock aria-hidden="true" className="size-4 text-primary" />
          Status pengajuan perpanjangan
        </span>
        <div className="grid grid-cols-2 gap-2">
          {STATUS_PENGAJUAN.map((s) => (
            <button key={s.key} type="button" onClick={() => setProg({ ...prog, status: s.key })} className={cn('min-h-11 rounded-md border px-2 text-body-sm font-semibold', prog.status === s.key ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant')}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_2fr] gap-space-sm">
          <Field label="Tanggal" htmlFor="ptgl">
            <Input id="ptgl" type="date" value={prog.tanggal} max={todayIso()} onChange={(e) => e.target.value && setProg({ ...prog, tanggal: e.target.value })} />
          </Field>
          <Field label="Catatan progres" htmlFor="pcat">
            <Input id="pcat" value={prog.catatan} onChange={(e) => setProg({ ...prog, catatan: e.target.value })} placeholder="Mis. dokumen dikirim ke Pertamina" />
          </Field>
        </div>
        {d.status === 'disetujui' || prog.status === 'disetujui' ? <span className="text-body-sm text-on-surface-variant">Bila perpanjangan disetujui, ubah juga tanggal berlaku & berakhir ke masa yang baru.</span> : null}
        {d.progres.length > 0 && (
          <ol className="flex flex-col gap-1 border-l-2 border-outline-variant pl-space-sm">
            {[...d.progres].reverse().map((p, i) => (
              <li key={i} className="text-body-sm">
                <b className="text-on-surface">{formatTanggalIso(p.tanggal)} · {labelStatus(p.status)}</b>
                <span className="block text-on-surface-variant">
                  {p.catatan || '-'} · {p.oleh}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <ErrorBox text={err} />
    </Sheet>
  )
}
