import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePic } from '@/components/bongkaran/verifikasi-dialog'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Beaker, CircleCheck, CloudUpload, Flag, Layers, LoaderCircle, Lock, Plus, Ruler, Save, Timer, Trash2, Truck, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { ekspor, muatFoto, type Lapor } from '@/lib/ekspor'
import type { ExportKind } from '@/lib/report/export'
import { FinishPanel } from '@/components/bongkaran/finish-panel'
import { RingkasanBongkaran } from '@/components/bongkaran/ringkasan-bongkaran'
import { LoadError, Loading } from '@/components/bongkaran/load-state'
import { StepContent } from '@/components/bongkaran/sop-steps'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Pill } from '@/components/ui/pill'
import { Sheet } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import { clearBackup, readBackup, readStep, writeBackup, writeStep } from '@/lib/draft-backup'
import { compressImage } from '@/lib/image'
import { grupMtBaru, KETERANGAN_BERSAMA, kunciBersama, SLOT_BERSAMA, terapkanBersama } from '@/lib/grup-mt'
import { anomaliAkhir, anomaliInput, blankReport, durasiTahap, evaluateAll, labelDurasi, normalizeReport, summarize, suggestNoBA, type StepState, type Photo, type Report, type ReportData, type ReportStatus, type StepId } from '@/lib/sop'
import { buildWaText } from '@/lib/wa'
import { formatTanggalIso, nowHm } from '@/lib/date'
import { diam } from '@/lib/proses'
import { useKeTerkirim } from '@/lib/terkirim'
import { cn } from '@/lib/utils'

type Phase = 'bongkaran' | 'quality' | 'quantity'

/** 14 tahap SOP dikelompokkan ke tiga tab form PANTAS. */
const PHASES: { id: Phase; label: string; icon: LucideIcon; steps: StepId[] }[] = [
  { id: 'bongkaran', label: 'Bongkaran', icon: Truck, steps: ['mt', 'lo', 'tera', 'atg_before', 'safety', 'dip_before', 'segel', 'water', 'dip_mt'] },
  { id: 'quality', label: 'Quality', icon: Beaker, steps: ['sampel', 'density'] },
  { id: 'quantity', label: 'Quantity', icon: Ruler, steps: ['hose', 'atg_after', 'dip_after'] },
]
const ORDER: StepId[] = PHASES.flatMap((p) => p.steps)
const phaseOf = (id: StepId) => PHASES.find((p) => p.steps.includes(id))!

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function FormBongkar() {
  const { id = '' } = useParams()
  const app = useApp()
  const [loaded, setLoaded] = useState<{ report: Report; restored: boolean } | null>(null)
  const [loadError, setLoadError] = useState<Error | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    app.backend.getReport(id).then(
      (r) => {
        if (!alive) return
        if (!r) {
          clearBackup(id)
          return setLoadError(new Error('Data bongkaran tidak ditemukan'))
        }
        // Perubahan terakhir belum sempat terkirim (halaman dimuat ulang): pakai cadangan perangkat.
        const backup = app.backend.mode === 'supabase' && r.status === 'draft' ? readBackup(id) : null
        if (!backup) clearBackup(id)
        setLoaded(backup ? { report: normalizeReport(backup), restored: true } : { report: normalizeReport(r), restored: false })
      },
      (e: unknown) => alive && setLoadError(e instanceof Error ? e : new Error(String(e))),
    )
    return () => {
      alive = false
    }
  }, [app.backend, id, tick])

  if (loadError) return <LoadError error={loadError} onRetry={() => (setLoadError(null), setTick((t) => t + 1))} />
  if (!loaded) return <Loading />
  return <BongkarEditor key={loaded.report.id} initial={loaded.report} restored={loaded.restored} />
}

function BongkarEditor({ initial, restored }: { initial: Report; restored: boolean }) {
  const app = useApp()
  const konfirmasi = useKonfirmasi()
  const pic = usePic()
  const toast = useToast()
  const navigate = useNavigate()
  const keTerkirim = useKeTerkirim()
  const [report, setReport] = useState(initial)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  // Modal "Simpan sementara": menyimpan draf saat itu juga lalu menampilkan ringkasan tahap.
  const [sementara, setSementara] = useState<'tutup' | 'menyimpan' | 'ok' | 'gagal'>('tutup')
  const [photoBusy, setPhotoBusy] = useState<string | null>(null)
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({})
  const [generating, setGenerating] = useState<ExportKind | null>(null)
  const [error, setError] = useState<string[] | null>(null)

  const rules = app.rules
  const evaluation = useMemo(() => evaluateAll(report, rules), [report, rules])
  const readOnly = report.status !== 'draft'
  const firstOpen = evaluation.steps.find((s) => !s.complete)?.id
  // Kembali ke langkah terakhir yang dibuka (mis. setelah halaman dimuat ulang).
  const [view, setView] = useState<StepId | 'finish'>(() => {
    if (initial.status !== 'draft' || !firstOpen) return 'finish'
    const last = readStep(initial.id)
    return last && last !== 'finish' && evaluation.steps.some((s) => s.id === last && !s.locked) ? last : firstOpen
  })

  // ---------- Simpan otomatis: jeda 600 ms, berurutan, dan dikirim sebelum keluar halaman ----------
  const pending = useRef<Report | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const firstRender = useRef(true)
  /** Simpan tanpa jeda (setelah foto ditambah/dihapus). */
  const urgent = useRef(false)
  /** Penyimpanan terakhir gagal (untuk modal Simpan sementara). */
  const gagalTerakhir = useRef(false)

  // save/flush harus stabil: bila ikut berubah setiap state aplikasi berubah,
  // efek autosave terpicu lagi dan menyimpan terus-menerus tanpa henti.
  const latest = useRef({ backend: app.backend, upsertSummary: app.upsertSummary, rules, toast, reports: app.reports })
  useEffect(() => {
    latest.current = { backend: app.backend, upsertSummary: app.upsertSummary, rules, toast, reports: app.reports }
  })
  /** Data administrasi MT terakhir yang sudah disalin ke bongkaran paralel (grup MT yang sama). */
  const kunciGrup = useRef(kunciBersama(initial))

  const sinkronGrup = async (sumber: Report) => {
    const { backend, upsertSummary, rules, reports } = latest.current
    const saudara = reports.filter((s) => s.grupMt === sumber.data.grupMt && s.id !== sumber.id && s.status === 'draft')
    for (const s of saudara) {
      // Penyalinan latar: tanpa lembar proses yang menutupi form.
      const t = await diam(() => backend.getReport(s.id))
      if (!t || t.status !== 'draft') continue
      const n = terapkanBersama(normalizeReport(t), sumber)
      if (kunciBersama(n) === kunciBersama(normalizeReport(t))) continue
      const ringkas = summarize(n, evaluateAll(n, rules))
      await diam(() => backend.saveReport(n, ringkas))
      upsertSummary(ringkas)
    }
  }

  const save = useCallback((r: Report) => {
    const { backend, upsertSummary, rules, toast } = latest.current
    const summary = summarize(r, evaluateAll(r, rules))
    upsertSummary(summary)
    chain.current = chain.current.then(async () => {
      try {
        await diam(() => backend.saveReport(r, summary))
        if (backend.mode === 'supabase') clearBackup(r.id, r.updatedAt)
        gagalTerakhir.current = false
        // Bongkaran paralel: data administrasi MT yang berubah disalin ke laporan lain MT ini (yang masih draft).
        const kunci = kunciBersama(r)
        if (r.data.grupMt && r.status === 'draft' && kunci !== kunciGrup.current) {
          kunciGrup.current = kunci
          await sinkronGrup(r).catch((e: unknown) => toast(`Gagal menyalin data MT ke bongkaran paralel: ${pesan(e)}`, TriangleAlert))
        }
        if (!pending.current) setSaveState('saved')
      } catch (e) {
        gagalTerakhir.current = true
        setSaveState('error')
        toast(`Gagal menyimpan: ${pesan(e)}`, TriangleAlert)
      }
    })
    return chain.current
  }, [])
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    const p = pending.current
    pending.current = null
    return p ? save(p) : chain.current
  }, [save])

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    if (latest.current.backend.mode === 'supabase') writeBackup(report)
    pending.current = report
    setSaveState('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), urgent.current ? 0 : 600)
    urgent.current = false
  }, [report, flush])

  const [keRiwayat, setKeRiwayat] = useState(false)

  // Isian dari cadangan perangkat langsung dikirim ke server.
  useEffect(() => {
    if (restored) void save(initial)
  }, [restored, initial, save])

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && void flush()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      void flush()
    }
  }, [flush])

  // ---------- Foto ----------
  useEffect(() => {
    if (app.backend.mode !== 'supabase') return
    const missing = Object.values(report.photos)
      .flat()
      .filter((p) => !p.dataUrl && !photoUrls[p.id])
    if (!missing.length) return
    app.backend
      .signedUrls(missing)
      .then((m) => setPhotoUrls((prev) => ({ ...prev, ...m })))
      .catch((e: unknown) => toast(`Gagal memuat foto: ${pesan(e)}`, TriangleAlert))
  }, [report.photos, photoUrls, app.backend, toast])
  const srcOf = useCallback((p: Photo) => p.dataUrl || photoUrls[p.id], [photoUrls])

  // Foto yang baru diambil ditampilkan dari blob lokal (tanpa salinan base64).
  const objectUrls = useRef<string[]>([])
  useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const setData = useCallback((patch: Partial<ReportData>) => {
    setError(null)
    setReport((prev) => ({ ...prev, updatedAt: Date.now(), data: { ...prev.data, ...patch } }))
  }, [])

  const addPhotos = async (slot: string, files: File[]) => {
    setPhotoBusy(slot)
    try {
      for (const f of files) {
        const blob = await compressImage(f)
        const photo = await app.backend.uploadPhoto(report.id, blob, f.name)
        if (!photo.dataUrl) {
          const url = URL.createObjectURL(blob)
          objectUrls.current.push(url)
          setPhotoUrls((prev) => ({ ...prev, [photo.id]: url }))
        }
        urgent.current = true
        setReport((prev) => ({ ...prev, updatedAt: Date.now(), photos: { ...prev.photos, [slot]: [...(prev.photos[slot] ?? []), photo] } }))
      }
      setError(null)
    } catch (e) {
      toast(`Gagal mengunggah foto: ${pesan(e)}`, TriangleAlert)
    } finally {
      setPhotoBusy(null)
    }
  }
  const removePhoto = (slot: string, index: number) => {
    const photo = report.photos[slot]?.[index]
    urgent.current = true
    setReport((prev) => ({ ...prev, updatedAt: Date.now(), photos: { ...prev.photos, [slot]: (prev.photos[slot] ?? []).filter((_, i) => i !== index) } }))
    // Foto administrasi MT bongkaran paralel juga dipakai laporan lain: file tidak dihapus dari penyimpanan.
    const dipakaiBersama = !!report.data.grupMt && (SLOT_BERSAMA as readonly string[]).includes(slot)
    if (photo && !dipakaiBersama) void app.backend.deletePhoto(photo).catch(() => {})
  }

  // ---------- Bongkaran paralel (1 MT, beberapa produk) ----------
  const [tambahBusy, setTambahBusy] = useState(false)
  /** Buat laporan produk lain untuk MT yang sama; data administrasi MT ikut tersalin, lalu pindah ke laporan baru. */
  const tambahParalel = async () => {
    setTambahBusy(true)
    try {
      const grupMt = report.data.grupMt || grupMtBaru()
      const kini: Report = { ...report, updatedAt: Date.now(), data: { ...report.data, grupMt } }
      if (timer.current) clearTimeout(timer.current)
      pending.current = null
      kunciGrup.current = kunciBersama(kini)
      setReport(kini)
      await save(kini)
      const baru = terapkanBersama(blankReport(app.settings, app.session.user?.id ?? null), kini)
      const ringkas = summarize(baru, evaluateAll(baru, rules))
      await app.backend.saveReport(baru, ringkas)
      app.upsertSummary(ringkas)
      toast('Bongkaran paralel dibuat, data administrasi MT sudah tersalin')
      guard.bypass()
      navigate(`/input/${baru.id}`)
    } catch (e) {
      toast(`Gagal membuat bongkaran paralel: ${pesan(e)}`, TriangleAlert)
    } finally {
      setTambahBusy(false)
    }
  }

  // ---------- Navigasi langkah ----------
  const go = (next: StepId | 'finish') => {
    setError(null)
    setView(next)
    writeStep(report.id, next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const stepState = view === 'finish' ? null : evaluation.steps.find((s) => s.id === view)!
  const index = view === 'finish' ? ORDER.length : ORDER.indexOf(view)
  const phase = view === 'finish' ? null : phaseOf(view)

  const lanjut = async () => {
    if (!stepState) return
    if (evaluation.densityAnomaly && stepState.id === 'density') return go('finish')
    if (!stepState.complete) return setError(stepState.issues)
    // Input yang melewati batas pemeriksaan silang: minta pengguna memeriksa ulang (tidak memblokir).
    // Tahap terakhir merekap semua selisih berindikasi anomali sebelum masuk Finish.
    const akhir = stepState.id === ORDER[ORDER.length - 1]
    const temuan = akhir ? anomaliAkhir(report, evaluation.derived, rules) : anomaliInput(stepState.id, report, evaluation.derived, rules)
    if (
      temuan.length &&
      !(await konfirmasi({
        jenis: 'ubah',
        judul: akhir ? 'Terdapat selisih berindikasi anomali' : 'Periksa kembali data yang Anda isi',
        pesan: (
          <span className="flex flex-col gap-1 text-left">
            {akhir && <span>Periksa kembali data yang Anda isi:</span>}
            {temuan.map((t) => (
              <span key={t}>• {t}</span>
            ))}
          </span>
        ),
        ya: 'Data sudah benar',
        tidak: 'Periksa lagi',
      }))
    )
      return
    // Cek ulang hasil utama: Transport Loss (deepstick MT) dan Discharge Loss/Gain (Tank Delivery Report akhir).
    const cek = stepState.id === 'dip_mt' ? { nama: 'Transport Loss', nilai: evaluation.derived.transportLoss, rumus: 'Liter kompartemen dari deepstick − volume buku tera' } : stepState.id === 'atg_after' ? { nama: 'Discharge Loss/Gain', nilai: evaluation.derived.gainLoss, rumus: 'Stok akhir Tank Delivery Report − stok akhir teoritis' } : null
    if (cek && cek.nilai !== null && !(await konfirmasi({ jenis: 'ubah', judul: `Cek ulang hasil ${cek.nama}`, pesan: <CekHasil {...cek} nilai={cek.nilai} />, ya: 'Angka sudah benar', tidak: 'Periksa lagi' }))) return
    // Waktu tiap tahap dicatat otomatis saat pertama kali di-submit (lama pengerjaan per tahap);
    // jam selesai bongkar tercatat saat tahap P-Insyst akhir di-submit.
    const sid = stepState.id
    const kini = new Date().toISOString()
    const picKini = pic()
    setReport((prev) => {
      const w = prev.data.waktuTahap ?? {}
      const patch: Partial<ReportData> = {}
      if (!w[sid]) patch.waktuTahap = { ...w, [sid]: kini }
      if (!prev.data.picTahap?.[sid]) patch.picTahap = { ...prev.data.picTahap, [sid]: picKini }
      if (sid === 'atg_after' && !prev.data.jamSelesaiBongkar) patch.jamSelesaiBongkar = nowHm()
      return Object.keys(patch).length ? { ...prev, updatedAt: Date.now(), data: { ...prev.data, ...patch } } : prev
    })
    void flush()
    const next = ORDER[index + 1]
    const pindahTab = next && phaseOf(next).id !== phase!.id
    toast(pindahTab ? `Data ${phase!.label.toLowerCase()} tersimpan` : 'Tersimpan')
    go(next ?? 'finish')
  }
  const kembali = () => go(index > 0 ? ORDER[index - 1] : ORDER[0])

  const phaseUnlocked = (p: (typeof PHASES)[number]) => !evaluation.steps.find((s) => s.id === p.steps[0])!.locked
  /** Tab membuka langkah pertama yang belum lengkap di bagian itu. */
  const pilihTab = (value: string) => {
    const p = PHASES.find((x) => x.id === value)
    if (!p) return go('finish')
    go(p.steps.find((sid) => !evaluation.steps.find((x) => x.id === sid)!.complete) ?? p.steps[0])
  }

  // ---------- Selesai & output ----------
  const finish = (status: ReportStatus) => {
    setReport((prev) => ({
      ...prev,
      status,
      finishedAt: Date.now(),
      updatedAt: Date.now(),
      data: { ...prev.data, noBA: prev.data.noBA || suggestNoBA(app.settings, prev) },
    }))
    setKeRiwayat(true)
  }
  const simpanSementara = async () => {
    setSementara('menyimpan')
    try {
      await flush()
      setSementara(gagalTerakhir.current ? 'gagal' : 'ok')
    } catch {
      setSementara('gagal')
    }
  }
  const fileBase = `BA_Pembongkaran_${(report.data.nopol || 'MT').replace(/[^a-zA-Z0-9]/g, '')}_${report.data.tanggalDatang}`
  const photoData = (lapor: Lapor) => muatFoto(Object.values(report.photos).flat(), (p) => app.backend.photoDataUrl(p), lapor, 12, 50)
  const JUDUL_EKSPOR: Record<ExportKind, string> = {
    xlsx: 'Membuat Excel Berita Acara',
    jpg: 'Membuat JPG Berita Acara',
    'pdf-ba': 'Membuat PDF Berita Acara',
    pdf: 'Membuat PDF BA + lampiran foto',
  }
  // Laporan mengikuti template Excel referensi; modul dimuat saat dibutuhkan.
  const runExport = async (kind: ExportKind) => {
    setGenerating(kind)
    try {
      await ekspor(JUDUL_EKSPOR[kind], async (lapor) => {
        lapor(4, 'Menyimpan data terakhir')
        await flush()
        lapor(9, 'Memuat modul laporan')
        const ex = await import('@/lib/report/export')
        const x = evaluation.derived
        if (kind === 'xlsx') await ex.exportBaXlsx(report, x, app.settings, `${fileBase}.xlsx`, lapor)
        else if (kind === 'jpg') await ex.exportBaJpg(report, x, app.settings, `${fileBase}.jpg`, lapor)
        // PDF BA saja: tanpa memuat foto, jauh lebih cepat.
        else if (kind === 'pdf-ba') await ex.exportBaPdf(report, x, app.settings, null, `${fileBase}.pdf`, lapor)
        else await ex.exportBaPdf(report, x, app.settings, await photoData(lapor), `${fileBase}_lampiran.pdf`, lapor)
      })
    } catch (e) {
      toast(`Gagal membuat ${kind === 'xlsx' ? 'Excel' : kind === 'jpg' ? 'JPG' : 'PDF'}: ${pesan(e)}`, TriangleAlert)
    } finally {
      setGenerating(null)
    }
  }
  const selesaiLangkah = evaluation.steps.filter((s) => s.complete).length
  const guard = useLeaveGuard({
    active: !readOnly,
    title: 'Keluar dari form bongkaran?',
    detail: `Bongkaran ${report.data.nopol || 'MT'} belum selesai (${selesaiLangkah} dari ${evaluation.steps.length} langkah). Data tersimpan otomatis sebagai draf dan dapat dilanjutkan dari menu Input > Input Bongkaran.`,
    beforeLeave: flush,
    // Halaman turunan (ubah nomor LO) dan pindah ke bongkaran paralel MT yang sama bukan meninggalkan form.
    izinkan: (path) =>
      path.startsWith(`/input/${report.id}/`) ||
      (!!report.data.grupMt && app.reports.some((r) => r.grupMt === report.data.grupMt && path === `/input/${encodeURIComponent(r.id)}`)),
  })
  // Setelah diselesaikan, pindah ke Arsip Pembongkaran (penyimpanan terakhir dijalankan saat halaman ditutup).
  useEffect(() => {
    if (!keRiwayat || report.status === 'draft') return
    guard.bypass()
    const anomali = report.status === 'anomali'
    keTerkirim({
      judul: anomali ? 'Bongkaran ditutup sebagai anomali' : 'Bongkaran selesai terkirim',
      detail: `${report.data.nopol || 'MT'}, ${formatTanggalIso(report.data.tanggalDatang)}. Berita Acara siap diunduh & ditandatangani.`,
      peringatan: anomali ? 'Ditutup sebagai anomali: periksa catatan dan tindak lanjut.' : undefined,
      baris: [
        ['No. BA', report.data.noBA || '-'],
        ['Langkah SOP', `${selesaiLangkah} dari ${evaluation.steps.length}`],
      ],
      aksi: [
        ...(anomali ? [] : [{ to: `/sample/${encodeURIComponent(report.id)}`, label: 'Lanjut uji kualitas pasca penerimaan' }]),
        { to: '/laporan/ba', label: 'Berita Acara' },
        { to: `/laporan/bongkaran?baru=${encodeURIComponent(report.id)}`, label: 'Arsip pembongkaran' },
      ],
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keRiwayat, report.status, report.id])
  const waText = useMemo(() => buildWaText(report, evaluation.derived, app.settings), [report, evaluation, app.settings])

  const hapus = async () => {
    if (!(await konfirmasi({ judul: 'Hapus data bongkaran?', pesan: <>Laporan bongkaran <b>{report.data.noBA || report.id}</b> beserta semua fotonya akan dihapus.</> }))) return
    if (timer.current) clearTimeout(timer.current)
    pending.current = null
    await chain.current
    try {
      await app.backend.deleteReport(report.id)
      clearBackup(report.id)
      app.removeSummary(report.id)
      toast('Data bongkaran dihapus')
      guard.bypass()
      navigate('/input/bongkar', { replace: true })
    } catch (e) {
      toast(pesan(e), TriangleAlert)
    }
  }

  const stepProps = {
    report,
    evaluation,
    settings: app.settings,
    rules,
    plans: app.plans,
    usedLoIds: app.usedLoIds,
    readOnly,
    setData,
    addPhotos,
    removePhoto,
    photoBusy,
    srcOf,
    beforePick: () => void flush(),
  }

  const tabValue = phase?.id ?? 'selesai'
  const tabIndex = phase ? PHASES.indexOf(phase) : 3

  // Bongkaran yang sudah ditutup: tampil sebagai ringkasan lengkap, bukan tahapan form.
  if (readOnly)
    return (
      <div className="flex flex-col gap-space-md">
        <GrupMtPanel report={report} readOnly busy={false} onTambah={() => {}} />
        <RingkasanBongkaran
          report={report}
          evaluation={evaluation}
          settings={app.settings}
          setData={setData}
          srcOf={srcOf}
          onExport={(k) => void runExport(k)}
          generating={generating}
          waText={waText}
        />
        <div className="flex items-center justify-between gap-2 px-space-xs">
          <Link to="/laporan/bongkaran" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft aria-hidden="true" />
            Arsip pembongkaran
          </Link>
          {app.canDeleteReport(report) && (
            <Button variant="ghost" size="sm" className="text-error" onClick={hapus}>
              <Trash2 aria-hidden="true" />
              Hapus
            </Button>
          )}
        </div>
      </div>
    )

  return (
    <div className="flex flex-col gap-space-md">
      <Tabs value={tabValue} onValueChange={pilihTab}>
        <TabsList count={4} index={tabIndex} aria-label="Bagian formulir" className="animate-entrance-1">
          {PHASES.map((p) => {
            const Icon = p.icon
            return (
              <TabsTrigger key={p.id} value={p.id} disabled={!phaseUnlocked(p)} aria-label={p.label}>
                <Icon aria-hidden="true" />
                <span className="hidden min-[400px]:inline">{p.label}</span>
              </TabsTrigger>
            )
          })}
          <TabsTrigger value="selesai" disabled={!evaluation.allComplete && !evaluation.densityAnomaly && !readOnly} aria-label="Finish">
            <Flag aria-hidden="true" />
            <span className="hidden min-[400px]:inline">Finish</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center justify-center gap-space-xs">
        <Pill tone={saveState === 'error' ? 'error' : 'cyan'}>
          {saveState === 'saving' ? 'Menyimpan…' : saveState === 'error' ? 'Gagal tersimpan' : 'Draf tersimpan'} · {report.data.nopol || 'MT baru'}
        </Pill>
        {app.backend.mode === 'local' && <Pill>Mode lokal</Pill>}
      </div>

      {report.status === 'draft' && report.data.persetujuan?.kembali?.length ? (
        (() => {
          const k = report.data.persetujuan.kembali[report.data.persetujuan.kembali.length - 1]
          return (
            <div role="alert" className="flex items-start gap-space-sm rounded-lg bg-error-container/60 p-space-sm text-on-surface">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
              <div className="flex min-w-0 flex-col">
                <span className="text-body-md font-semibold">Dikembalikan {k.peran === 'abh' ? 'ABH' : 'Pengawas'} · perlu revisi</span>
                <span className="text-body-sm">{k.alasan}</span>
                <span className="text-body-sm text-on-surface-variant">Perbaiki data, lalu selesaikan lagi di tab Finish.</span>
              </div>
            </div>
          )
        })()
      ) : null}

      <GrupMtPanel report={report} readOnly={readOnly} busy={tambahBusy} onTambah={() => void tambahParalel()} />

      {view === 'finish' ? (
        <FinishPanel
          report={report}
          evaluation={evaluation}
          settings={app.settings}
          readOnly={readOnly}
          setData={setData}
          onFinish={finish}
          onPdf={() => runExport('pdf')}
          onPdfBa={() => runExport('pdf-ba')}
          onJpg={() => runExport('jpg')}
          onXlsx={() => runExport('xlsx')}
          generating={generating}
          waText={waText}
        />
      ) : (
        <>
          <GlassCard level={2} className="animate-entrance-2 flex flex-col gap-space-sm p-space-md">
            <div className="flex items-center justify-between gap-2">
              <span className="tabular text-body-sm font-semibold text-on-surface-variant">
                Langkah {index + 1} dari {ORDER.length}
              </span>
              {stepState!.anomaly ? <Pill tone="error">Anomali</Pill> : stepState!.complete ? <Pill tone="primary">Lengkap</Pill> : null}
            </div>
            <h1 className="text-headline-md font-bold leading-tight text-on-surface">{stepState!.title}</h1>
            <WaktuTahap report={report} id={stepState!.id} />
            <span className="text-body-sm text-on-surface-variant">{stepState!.desc}</span>
            <StepRail steps={evaluation.steps} view={view} onGo={go} />
          </GlassCard>

          <div className="animate-entrance-3 flex flex-col gap-space-md">
            {stepState!.locked ? (
              <GlassCard level={1} className="p-space-md text-center text-body-sm text-on-surface-variant">
                {evaluation.densityAnomaly ? 'Pembongkaran dihentikan karena anomali density.' : 'Selesaikan langkah sebelumnya terlebih dahulu.'}
              </GlassCard>
            ) : (
              <StepContent step={stepState!} {...stepProps} />
            )}
          </div>

          {error && (
            <GlassCard level={1} role="alert" className="flex items-start gap-space-sm bg-error-container/70 p-space-sm">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
              <div className="flex flex-col gap-0.5 text-body-sm font-semibold text-on-error-container">
                {error.slice(0, 4).map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
            </GlassCard>
          )}

          {!readOnly && (
            <Button variant="soft" className="w-full" disabled={sementara === 'menyimpan'} onClick={() => void simpanSementara()}>
              {sementara === 'menyimpan' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
              Simpan sementara
            </Button>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-space-xs">
            <Button variant="glass" size="lg" aria-label="Langkah sebelumnya" disabled={index === 0} onClick={kembali}>
              <ArrowLeft aria-hidden="true" />
            </Button>
            {readOnly ? (
              <Button size="lg" onClick={() => go(ORDER[index + 1] ?? 'finish')}>
                Berikutnya
                <ArrowRight aria-hidden="true" />
              </Button>
            ) : evaluation.densityAnomaly && stepState!.id === 'density' ? (
              <Button size="lg" variant="danger" onClick={() => void lanjut()}>
                <TriangleAlert aria-hidden="true" />
                Hentikan & buat BA anomali
              </Button>
            ) : (
              <Button size="lg" onClick={() => void lanjut()}>
                Submit
                <ArrowRight aria-hidden="true" />
              </Button>
            )}
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2 px-space-xs">
        {readOnly ? (
          <span className="flex items-center gap-1.5 px-space-xs text-body-sm text-on-surface-variant">
            <Lock aria-hidden="true" className="size-4" />
            Bongkaran selesai, data terkunci
          </span>
        ) : (
          <Link to="/input/bongkar" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft aria-hidden="true" />
            Daftar bongkaran
          </Link>
        )}
        {app.canDeleteReport(report) && (
          <Button variant="ghost" size="sm" className="text-error" onClick={hapus}>
            <Trash2 aria-hidden="true" />
            Hapus
          </Button>
        )}
      </div>
      {guard.dialog}
      <Sheet
        open={sementara !== 'tutup'}
        onOpenChange={(o) => !o && sementara !== 'menyimpan' && setSementara('tutup')}
        title={sementara === 'menyimpan' ? 'Menyimpan sementara…' : sementara === 'gagal' ? 'Gagal menyimpan' : 'Tersimpan sementara'}
        description={stepState ? `Tahap ${index + 1} dari ${ORDER.length} · ${stepState.title}` : undefined}
      >
        <div className="flex flex-col items-center gap-space-sm pb-space-md text-center">
          <span
            aria-hidden="true"
            className={cn('flex size-16 items-center justify-center rounded-full', sementara === 'gagal' ? 'bg-error-container text-error' : sementara === 'ok' ? 'bg-emerald-50 text-emerald-600' : 'bg-primary/10 text-primary')}
          >
            {sementara === 'menyimpan' ? <CloudUpload className="size-8 animate-pulse" /> : sementara === 'gagal' ? <TriangleAlert className="size-8" /> : <CircleCheck className="size-8" />}
          </span>
          <span className="text-body-md text-on-surface">
            {sementara === 'gagal'
              ? 'Draf belum tersimpan ke server. Periksa sinyal lalu coba lagi; isian tetap ada di perangkat ini.'
              : `Isian & foto ${report.data.nopol || 'MT'} ${report.data.produk || ''} aman sebagai draf. Lanjutkan kapan saja dari Input › Bongkaran.`}
          </span>
          {stepState && sementara === 'ok' && (
            <span className={cn('w-full rounded-md px-space-sm py-space-xs text-left text-body-sm', stepState.complete ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
              {stepState.complete ? 'Tahap ini sudah lengkap.' : `Tahap ini belum lengkap: ${stepState.issues.slice(0, 2).join('; ')}${stepState.issues.length > 2 ? '…' : ''}`}
            </span>
          )}
          <span className="tabular text-xs text-on-surface-variant">{evaluation.steps.filter((x) => x.complete).length} dari {ORDER.length} tahap lengkap</span>
          {sementara !== 'menyimpan' && (
            <div className="grid w-full grid-cols-2 gap-space-xs">
              {sementara === 'gagal' ? (
                <Button variant="glass" onClick={() => void simpanSementara()}>
                  Coba lagi
                </Button>
              ) : (
                <Button
                  variant="glass"
                  onClick={() => {
                    guard.bypass()
                    navigate('/input/bongkar')
                  }}
                >
                  Keluar, lanjut nanti
                </Button>
              )}
              <Button onClick={() => setSementara('tutup')}>Lanjut mengisi</Button>
            </div>
          )}
        </div>
      </Sheet>
    </div>
  )
}

/**
 * Semua 14 langkah dalam satu baris yang bisa digeser. Langkah aktif selalu
 * digulir ke tengah; pemisah tipis menandai batas Bongkaran, Quality, Quantity.
 */
function StepRail({ steps, view, onGo }: { steps: StepState[]; view: StepId | 'finish'; onGo: (id: StepId) => void }) {
  const ref = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-current="step"]')
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [view])
  return (
    <ol ref={ref} aria-label="Langkah 1 sampai 14" className="-mx-space-md flex snap-x items-center gap-1.5 overflow-x-auto px-space-md pb-1 pt-space-2xs [scrollbar-width:none]">
      {ORDER.map((sid, i) => {
        const s = steps.find((x) => x.id === sid)!
        const n = i + 1
        const active = sid === view
        const batas = i > 0 && phaseOf(ORDER[i - 1]).id !== phaseOf(sid).id
        return (
          <li key={sid} className="flex shrink-0 snap-center items-center gap-1.5">
            {batas && <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-outline-variant" />}
            <button
              type="button"
              disabled={s.locked}
              onClick={() => onGo(sid)}
              aria-current={active ? 'step' : undefined}
              aria-label={`Langkah ${n}: ${s.title}${s.complete ? ', lengkap' : s.locked ? ', terkunci' : ''}`}
              className={cn(
                'tabular touch-44 flex size-9 items-center justify-center rounded-full text-numeric-sm font-bold transition-colors duration-200',
                active && 'bg-primary text-on-primary shadow-[0_6px_16px_rgba(0,102,255,0.3)]',
                !active && s.complete && 'bg-primary-fixed text-on-primary-fixed',
                !active && !s.complete && s.anomaly && 'bg-error-container text-on-error-container',
                !active && !s.complete && !s.anomaly && 'inset-field text-on-surface-variant',
                s.locked && 'opacity-40',
              )}
            >
              {n}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Bongkaran paralel: daftar bongkaran lain dari MT yang sama (pindah cepat antar produk) dan tombol
 * tambah produk. Data administrasi MT cukup diisi sekali; laporan lain menerima salinannya otomatis.
 */
function GrupMtPanel({ report, readOnly, busy, onTambah }: { report: Report; readOnly: boolean; busy: boolean; onTambah: () => void }) {
  const app = useApp()
  const grup = report.data.grupMt
  const anggota = grup ? app.reports.filter((r) => r.grupMt === grup).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)) : []
  if (readOnly && anggota.length < 2) return null
  if (!grup)
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onTambah}
        className="animate-entrance-1 flex min-h-12 items-center gap-space-sm rounded-lg bg-surface-container-lowest p-space-sm text-left shadow-sm ring-1 ring-outline-variant/40 active:scale-[0.99] disabled:opacity-60"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <Layers aria-hidden="true" className="size-5" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm font-bold text-on-surface">MT ini membawa produk lain? Bongkar paralel</span>
          <span className="text-xs text-on-surface-variant">Buat bongkaran produk kedua; data administrasi MT tidak perlu diisi ulang.</span>
        </span>
        <Plus aria-hidden="true" className="size-5 shrink-0 text-primary" />
      </button>
    )
  return (
    <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
      <div className="flex items-center gap-space-xs">
        <Layers aria-hidden="true" className="size-5 text-primary" />
        <span className="flex-1 text-body-md font-bold text-on-surface">Bongkaran paralel · {anggota.length} produk</span>
      </div>
      <span className="text-xs text-on-surface-variant">Diisi sekali, tersalin otomatis ke semua produk MT ini: {KETERANGAN_BERSAMA}.</span>
      <div className="flex flex-col gap-space-xs">
        {anggota.map((r) => {
          const ini = r.id === report.id
          const isi = (
            <>
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold', r.status !== 'draft' ? 'bg-emerald-100 text-emerald-700' : ini ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant')}>
                {r.status !== 'draft' ? <CircleCheck aria-hidden="true" className="size-4" /> : anggota.indexOf(r) + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-sm font-semibold text-on-surface">{r.produk || 'Produk belum dipilih'}{ini ? ' (sedang dibuka)' : ''}</span>
                <span className="text-xs text-on-surface-variant">{r.status !== 'draft' ? 'Selesai' : `Tahap ${Math.min(r.doneCount + 1, ORDER.length)}/${ORDER.length}`}</span>
              </span>
              {!ini && <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />}
            </>
          )
          return ini ? (
            <div key={r.id} aria-current="page" className="flex min-h-11 items-center gap-space-sm rounded-md bg-primary/5 px-space-xs ring-1 ring-primary/30">
              {isi}
            </div>
          ) : (
            <Link key={r.id} to={`/input/${encodeURIComponent(r.id)}`} className="flex min-h-11 items-center gap-space-sm rounded-md px-space-xs active:bg-surface-container-low">
              {isi}
            </Link>
          )
        })}
      </div>
      {!readOnly && (
        <Button variant="soft" size="sm" className="self-start" disabled={busy} onClick={onTambah}>
          {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Plus aria-hidden="true" />}
          Tambah produk (MT sama)
        </Button>
      )}
    </GlassCard>
  )
}

/** Waktu pengerjaan tahap: lama (menit) bila sudah di-submit, atau sejak kapan sedang dikerjakan. */
function WaktuTahap({ report, id }: { report: Report; id: StepId }) {
  const { baris } = durasiTahap(report)
  const i = baris.findIndex((b) => b.id === id)
  const b = baris[i]
  if (!b) return null
  const jam = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':')
  if (b.selesai)
    return (
      <span className="flex items-center gap-1.5 text-body-sm font-semibold text-emerald-800">
        <Timer aria-hidden="true" className="size-4" />
        Selesai {jam(b.selesai)} · waktu pengerjaan {labelDurasi(b.menit)}
      </span>
    )
  const sebelum = baris.slice(0, i).reverse().find((x) => x.selesai)?.selesai
  const mulai = sebelum ?? (report.createdAt ? new Date(report.createdAt).toISOString() : null)
  return mulai ? (
    <span className="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
      <Timer aria-hidden="true" className="size-4" />
      Dikerjakan sejak {jam(mulai)} · waktu tercatat otomatis saat tahap disimpan
    </span>
  ) : null
}


/** Rentang wajar hasil Transport Loss & Discharge Loss/Gain yang ditampilkan saat cek ulang (liter). */
const BATAS_CEK_LOSS = 50

function CekHasil({ nama, nilai, rumus }: { nama: string; nilai: number; rumus: string }) {
  const lewat = Math.abs(nilai) > BATAS_CEK_LOSS
  const tanda = nilai > 0 ? 'Gain (lebih)' : nilai < 0 ? 'Loss (kurang)' : 'Tidak ada selisih'
  return (
    <span className="flex flex-col gap-space-sm text-left">
      <span className={cn('flex flex-col items-center rounded-md px-space-sm py-space-sm', lewat ? 'bg-error-container text-on-error-container' : 'bg-primary-fixed/60 text-on-surface')}>
        <span className="text-body-sm">{nama}</span>
        <b className="tabular text-headline-lg leading-tight">
          {nilai > 0 ? '+' : nilai < 0 ? '−' : ''}
          {Math.abs(nilai).toLocaleString('id-ID', { maximumFractionDigits: 1 })} L
        </b>
        <span className="text-body-sm font-semibold">{tanda}</span>
      </span>
      <span className="text-body-sm text-on-surface-variant">{rumus}.</span>
      <span className={cn('text-body-sm', lewat ? 'font-semibold text-error' : 'text-on-surface-variant')}>
        {lewat ? `Di luar rentang −${BATAS_CEK_LOSS} s.d. +${BATAS_CEK_LOSS} L. Periksa lagi angka yang diisi sebelum lanjut.` : `Dalam rentang −${BATAS_CEK_LOSS} s.d. +${BATAS_CEK_LOSS} L.`}
      </span>
      <span className="text-body-sm text-on-surface-variant">Pastikan tanda minus/plus dan angkanya sesuai dokumen.</span>
    </span>
  )
}
