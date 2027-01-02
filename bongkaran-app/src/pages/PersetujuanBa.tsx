import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, ClipboardCheck, LoaderCircle, Send, TriangleAlert, Undo2 } from 'lucide-react'
import { CheckRow, Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { RingkasanBongkaran } from '@/components/bongkaran/ringkasan-bongkaran'
import { SignaturePad } from '@/components/bongkaran/signature-pad'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Sheet } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useApp, useSyncOnOpen } from '@/lib/app-state'
import { kirimKeDrive } from '@/lib/drive'
import { formatTanggalIso } from '@/lib/date'
import { ekspor, muatFoto, dibatalkan } from '@/lib/ekspor'
import { formatSigned } from '@/lib/format'
import { labelStatusBa, menungguPeran, ringkasReport, statusBa, TONE_STATUS_BA } from '@/lib/persetujuan'
import type { ExportKind } from '@/lib/report/export'
import { evaluateAll, normalizeReport, summarize, type Report, type ReportSummary } from '@/lib/sop'
import { usePhotoSrc } from '@/lib/use-photo-src'
import { buildWaText } from '@/lib/wa'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Lama menunggu sejak waktu tertentu: "2 jam", "1 hari". */
function lamaTunggu(sejak: number | null | undefined) {
  if (!sejak) return ''
  const jam = Math.max(0, Math.floor((Date.now() - sejak) / 3600000))
  return jam < 24 ? `${jam || '<1'} jam` : `${Math.floor(jam / 24)} hari`
}

type Tab = 'saya' | 'proses' | 'kembali' | 'closed'

/** Report > Persetujuan BA: daftar BA bongkaran yang menunggu verifikasi Pengawas / persetujuan ABH. */
export function DaftarPersetujuanBa() {
  const app = useApp()
  useSyncOnOpen()
  const selesai = app.reports.filter((r) => r.status !== 'draft' || r.persetujuan?.kembali)
  const saya = selesai.filter((r) => menungguPeran(r, app.role))
  const proses = selesai.filter((r) => ['menunggu-pengawas', 'menunggu-abh'].includes(statusBa(r)) && !menungguPeran(r, app.role))
  const kembali = selesai.filter((r) => statusBa(r) === 'dikembalikan')
  const closed = selesai.filter((r) => statusBa(r) === 'closed')
  const [tab, setTab] = useState<Tab>(saya.length ? 'saya' : 'proses')
  if (!app.loaded) return <Loading />
  const daftar = { saya, proses, kembali, closed }[tab].sort((a, b) => (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt))
  const TABS: { v: Tab; label: string; n: number }[] = [
    { v: 'saya', label: 'Menunggu saya', n: saya.length },
    { v: 'proses', label: 'Dalam proses', n: proses.length },
    { v: 'kembali', label: 'Dikembalikan', n: kembali.length },
    { v: 'closed', label: 'Closed', n: closed.length },
  ]
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex items-start gap-space-sm p-space-md">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-fixed text-primary">
          <ClipboardCheck className="size-5" />
        </span>
        <span className="min-w-0 flex-1 self-center text-body-md font-bold text-on-surface">Persetujuan Berita Acara bongkaran</span>
        <InfoPop judul="Persetujuan BA">
          <p>Pengawas memverifikasi dulu, lalu ABH menyetujui.</p>
          <p>BA berstatus Closed setelah keduanya tanda tangan dan submit.</p>
        </InfoPop>
      </GlassCard>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList count={4} index={TABS.findIndex((t) => t.v === tab)} aria-label="Saring persetujuan">
          {TABS.map((t) => (
            <TabsTrigger key={t.v} value={t.v}>
              <span className="text-body-sm leading-tight">
                {t.label} {t.n}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {daftar.length === 0 ? (
        <GlassCard level={1} className="p-space-md text-center text-body-md text-on-surface-variant">
          {tab === 'saya' ? 'Tidak ada BA yang menunggu tanda tangan Anda.' : 'Tidak ada BA di daftar ini.'}
        </GlassCard>
      ) : (
        <ul className="flex flex-col gap-space-sm">
          {daftar.map((r) => (
            <li key={r.id}>
              <KartuBa r={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function KartuBa({ r }: { r: ReportSummary }) {
  const st = statusBa(r)
  const anomali = r.status === 'anomali' || r.densityAnomaly
  const sejak = st === 'menunggu-abh' && r.persetujuan?.pengawasAt ? Date.parse(r.persetujuan.pengawasAt) : r.finishedAt
  return (
    <Link
      to={`/persetujuan/ba/${encodeURIComponent(r.id)}`}
      className={cn('glass-2 flex items-center gap-space-sm rounded-lg p-space-sm active:scale-[0.99]', anomali && 'ring-1 ring-error/40')}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-body-md font-bold text-on-surface">
            {r.produk || '-'} · {r.nopol || 'MT'}
          </span>
          {anomali && <Pill tone="error">Anomali</Pill>}
        </span>
        <span className="text-body-sm text-on-surface-variant">
          {r.noBA ? `BA ${r.noBA} · ` : ''}
          {formatTanggalIso(r.tanggal)} {r.jam} · kepala shift {r.petugas || '-'}
        </span>
        <span className="tabular text-body-sm text-on-surface-variant">
          Selisih {r.gainLoss !== null && r.gainLoss !== undefined ? formatSigned(r.gainLoss, 0, ' L') : '-'}
          {st === 'menunggu-pengawas' || st === 'menunggu-abh' ? ` · menunggu ${lamaTunggu(sejak)}` : ''}
        </span>
        {st === 'dikembalikan' && r.persetujuan?.kembali && <span className="text-body-sm text-error">Alasan: {r.persetujuan.kembali.alasan}</span>}
        <span>
          <Pill tone={TONE_STATUS_BA[st]}>{labelStatusBa(r)}</Pill>
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
    </Link>
  )
}

const CEK = ['Data volume, selisih, dan density sudah saya periksa', 'Foto evidence lengkap dan terbaca', 'Tanda tangan lapangan (kepala shift, security, supir MT) lengkap']

/**
 * Detail persetujuan satu BA: ringkasan & evidence (hanya baca), lalu tanda tangan + Submit oleh peran yang
 * mendapat giliran (Pengawas, lalu ABH), atau Kembalikan ke kepala shift dengan alasan.
 */
export function DetailPersetujuanBa() {
  const app = useApp()
  const { id = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const [report, setReport] = useState<Report | null>(null)
  const [muat, setMuat] = useState<'muat' | 'ok' | 'hilang'>('muat')
  const [cek, setCek] = useState<boolean[]>(CEK.map(() => false))
  const [nama, setNama] = useState(app.displayName === 'Mode lokal' ? '' : app.displayName)
  const [img, setImg] = useState('')
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'submit' | 'kembali' | null>(null)
  const [generating, setGenerating] = useState<ExportKind | null>(null)
  const [lembarKembali, setLembarKembali] = useState(false)
  const [alasan, setAlasan] = useState('')

  useEffect(() => {
    let alive = true
    app.backend
      .getReport(id)
      .then((r) => {
        if (!alive) return
        if (r) {
          setReport(normalizeReport(r))
          setMuat('ok')
        } else setMuat('hilang')
      })
      .catch(() => alive && setMuat('hilang'))
    return () => {
      alive = false
    }
  }, [id, app.backend])

  const fotos = useMemo(() => (report ? Object.values(report.photos).flat() : []), [report])
  const srcOf = usePhotoSrc(fotos)
  const evaluation = useMemo(() => (report ? evaluateAll(report, app.rules) : null), [report, app.rules])
  const waText = useMemo(() => (report && evaluation ? buildWaText(report, evaluation.derived, app.settings) : ''), [report, evaluation, app.settings])

  if (muat === 'muat' || !app.loaded) return <Loading />
  if (muat === 'hilang' || !report || !evaluation)
    return (
      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <span className="text-body-md font-bold">Berita Acara tidak ditemukan</span>
        <Link to="/persetujuan/ba" className={buttonVariants({ variant: 'glass' })}>
          Kembali ke daftar
        </Link>
      </GlassCard>
    )

  const d = report.data
  const ringkas = ringkasReport(report)
  const giliran = menungguPeran(ringkas, app.role)
  const peran = app.role === 'abh' ? 'abh' : 'pengawas'
  const label = peran === 'abh' ? 'ABH' : 'Pengawas'
  const bolehKembalikan = report.status !== 'draft' && (app.role === 'pengawas' || app.role === 'abh') && statusBa(ringkas) !== 'closed'

  /** Simpan perubahan persetujuan; ringkasan dasar diambil dari ringkasan tersimpan supaya data lain tidak berubah. */
  const simpan = async (next: Report) => {
    const dasar = app.reports.find((r) => r.id === next.id) ?? summarize(report, evaluation)
    const baru = summarize(next, evaluateAll(next, app.rules))
    const summary: ReportSummary = { ...dasar, status: next.status, finishedAt: next.finishedAt, updatedAt: next.updatedAt, ttdKurang: baru.ttdKurang, persetujuan: baru.persetujuan }
    await app.backend.saveReport(next, summary)
    app.upsertSummary(summary)
    setReport(next)
  }

  const submit = async () => {
    if (cek.some((c) => !c)) return setError('Centang semua poin pemeriksaan dulu.')
    if (!nama.trim()) return setError(`Isi nama ${label.toLowerCase()}.`)
    if (!img) return setError('Tanda tangan dulu sebelum submit.')
    const status = peran === 'pengawas' ? (d.ttd?.abh?.img ? 'Closed' : 'Diverifikasi Pengawas · Menunggu ABH') : 'Closed'
    const ok = await konfirmasi({
      jenis: 'kirim',
      judul: peran === 'pengawas' ? 'Submit verifikasi BA ini?' : 'Setujui dan close BA ini?',
      pesan: (
        <>
          Tanda tangan Anda dikunci dan tidak bisa diubah. Status menjadi <b>{status}</b>.{peran === 'pengawas' && !d.ttd?.abh?.img ? ' ABH mendapat notifikasi.' : ''}
        </>
      ),
      ya: 'Ya, submit',
    })
    if (!ok) return
    setBusy('submit')
    setError(null)
    try {
      const at = new Date().toISOString()
      const next: Report = {
        ...report,
        updatedAt: Date.now(),
        data: {
          ...d,
          ttd: { ...d.ttd, [peran]: { nama: nama.trim(), img, at } },
          persetujuan: { ...d.persetujuan, [peran]: { nama: nama.trim(), at, catatan: catatan.trim() || undefined } },
        },
      }
      await simpan(next)
      if (statusBa(ringkasReport(next)) === 'closed') kirimKeDrive(app, `ba:${next.id}`, next.updatedAt)
      toast(peran === 'pengawas' ? 'Verifikasi terkirim ke ABH' : 'BA disetujui · Closed')
      setImg('')
    } catch (e) {
      setError(`Gagal submit: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  const kembalikan = async () => {
    if (alasan.trim().length < 5) return setError('Tulis alasan pengembalian (minimal 5 huruf).')
    setBusy('kembali')
    setError(null)
    try {
      const { pengawas: _p, abh: _a, ...ttdLain } = d.ttd ?? {}
      const next: Report = {
        ...report,
        status: 'draft',
        finishedAt: null,
        updatedAt: Date.now(),
        data: {
          ...d,
          ttd: ttdLain,
          persetujuan: { kembali: [...(d.persetujuan?.kembali ?? []), { peran, nama: nama.trim() || app.displayName, alasan: alasan.trim(), at: new Date().toISOString() }] },
        },
      }
      await simpan(next)
      setLembarKembali(false)
      toast('BA dikembalikan ke kepala shift')
      nav('/persetujuan/ba')
    } catch (e) {
      setError(`Gagal mengembalikan: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  const runExport = async (kind: ExportKind) => {
    setGenerating(kind)
    try {
      await ekspor('Membuat Berita Acara', async (lapor) => {
        const ex = await import('@/lib/report/export')
        const x = evaluation.derived
        const file = `BA_Pembongkaran_${(d.nopol || 'MT').replace(/[^a-zA-Z0-9]/g, '')}_${d.tanggalDatang}`
        if (kind === 'xlsx') await ex.exportBaXlsx(report, x, app.settings, `${file}.xlsx`, lapor)
        else if (kind === 'jpg') await ex.exportBaJpg(report, x, app.settings, `${file}.jpg`, lapor)
        else if (kind === 'pdf-ba') await ex.exportBaPdf(report, x, app.settings, null, `${file}.pdf`, lapor)
        else await ex.exportBaPdf(report, x, app.settings, await muatFoto(fotos, (p) => app.backend.photoDataUrl(p), lapor, 12, 50), `${file}_lampiran.pdf`, lapor)
      })
    } catch (e) {
      if (dibatalkan(e)) return
      toast(`Gagal membuat BA: ${pesan(e)}`, TriangleAlert)
    } finally {
      setGenerating(null)
    }
  }

  return (
    <div className="flex flex-col gap-space-md">
      <RingkasanBongkaran tanpaTombolPersetujuan report={report} evaluation={evaluation} settings={app.settings} srcOf={srcOf} onExport={(k) => void runExport(k)} generating={generating} waText={waText} />

      {giliran ? (
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md" aria-labelledby="ttd-persetujuan">
          <span id="ttd-persetujuan" role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">
            {peran === 'pengawas' ? 'Verifikasi Pengawas' : 'Persetujuan ABH'}
          </span>
          <span className="text-body-sm font-semibold text-on-surface-variant">Saya sudah memeriksa</span>
          {CEK.map((c, i) => (
            <CheckRow key={c} checked={cek[i]} disabled={busy !== null} onChange={(v) => (setError(null), setCek(cek.map((x, j) => (j === i ? v : x))))}>
              {c}
            </CheckRow>
          ))}
          <Field label={`Nama ${label.toLowerCase()}`} htmlFor="ps-nama">
            <Input id="ps-nama" autoComplete="off" value={nama} disabled={busy !== null} onChange={(e) => setNama(e.target.value)} />
          </Field>
          <Field label="Tanda tangan">
            <SignaturePad label={label} value={img} disabled={busy !== null} onChange={(v) => (setError(null), setImg(v))} />
          </Field>
          <Field label={peran === 'pengawas' ? 'Catatan untuk ABH (opsional)' : 'Catatan (opsional)'} htmlFor="ps-catatan">
            <Textarea id="ps-catatan" rows={2} value={catatan} disabled={busy !== null} onChange={(e) => setCatatan(e.target.value)} />
          </Field>
          <ErrorBox text={lembarKembali ? null : error} />
          <Button size="lg" disabled={busy !== null} onClick={() => void submit()}>
            {busy === 'submit' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
            {busy === 'submit' ? 'Mengirim…' : peran === 'pengawas' ? 'Submit verifikasi' : 'Submit persetujuan'}
          </Button>
        </GlassCard>
      ) : (
        <GlassCard level={1} className="p-space-md text-body-sm text-on-surface-variant">
          {statusBa(ringkas) === 'closed'
            ? 'BA ini sudah Closed.'
            : app.role === 'abh' && statusBa(ringkas) === 'menunggu-pengawas'
              ? 'Menunggu verifikasi Pengawas dulu. ABH dapat menandatangani setelah Pengawas submit.'
              : app.role === 'pengawas' || app.role === 'abh'
                ? 'Bukan giliran Anda pada BA ini.'
                : 'Tanda tangan persetujuan hanya oleh Pengawas dan ABH.'}
        </GlassCard>
      )}

      {bolehKembalikan && (
        <Button variant="ghost" className="text-error" disabled={busy !== null} onClick={() => (setError(null), setLembarKembali(true))}>
          <Undo2 aria-hidden="true" />
          Kembalikan ke kepala shift
        </Button>
      )}

      <Link to="/persetujuan/ba" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'self-center')}>
        Daftar Persetujuan BA
      </Link>

      <Sheet
        open={lembarKembali}
        onOpenChange={(o) => busy === null && setLembarKembali(o)}
        title="Kembalikan ke kepala shift"
        description="Form dibuka lagi untuk revisi. Tanda tangan pengawas & ABH dihapus dan BA diverifikasi ulang."
        footer={
          <Button variant="danger" size="lg" className="w-full" disabled={busy !== null} onClick={() => void kembalikan()}>
            {busy === 'kembali' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Undo2 aria-hidden="true" />}
            Kembalikan
          </Button>
        }
      >
        <Field label="Alasan (wajib)" htmlFor="ps-alasan" hint="Contoh: foto dipping akhir tidak terbaca, ulangi foto.">
          <Textarea id="ps-alasan" rows={3} value={alasan} onChange={(e) => (setError(null), setAlasan(e.target.value))} />
        </Field>
        <ErrorBox text={lembarKembali ? error : null} />
      </Sheet>
    </div>
  )
}
