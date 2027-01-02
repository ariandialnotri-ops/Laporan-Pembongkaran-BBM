import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Copy, ExternalLink, FileSpreadsheet, FileText, FolderOpen, LoaderCircle, RefreshCw, Unplug } from 'lucide-react'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { CheckRow, Field } from '@/components/bongkaran/form-bits'
import { salinTeks } from '@/components/bongkaran/kirim-wa'
import { Loading } from '@/components/bongkaran/load-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { InfoHalaman } from '@/components/ui/info-pop'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { driveStore, jalankanDrive, muatDrive, NAMA_JENIS, tugasDrive, type ArsipDrive } from '@/lib/drive'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const aman = (url: string) => (/^https:\/\/(drive|docs)\.google\.com\//.test(url) ? url : undefined)

/** Pengaturan > Google Drive: sambungkan Drive ABH, lalu pantau laporan yang tersimpan. */
export function PengaturanDrive() {
  const app = useApp()
  const k = useSyncExternalStore(driveStore.subscribe, driveStore.get)
  const [error, setError] = useState<string | null>(null)
  const server = app.backend.mode === 'supabase'
  useEffect(() => {
    if (app.loaded && server) muatDrive(app).catch((e) => setError(pesan(e)))
    // Dimuat sekali per SPBU; perubahan lain dari halaman ini memuat ulang sendiri.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.loaded, app.spbuId, server])
  if (!app.loaded) return <Loading />
  const bantuan = (
    <InfoHalaman judul="Google Drive">
      <p>BA pembongkaran (setelah disetujui ABH), closing shift, dan BA Stock Opname tersimpan otomatis sebagai PDF dan Excel di folder HERMES.</p>
      <p>Susunan folder: HERMES / nama SPBU / bulan / jenis laporan. Laporan yang berubah diganti versi terbarunya; versi lama ada di Sampah Drive selama 30 hari.</p>
      <p>Bila sinyal putus, laporan dikirim lagi saat aplikasi dibuka.</p>
    </InfoHalaman>
  )
  if (!server) return <GlassCard className="p-space-md text-body-md text-on-surface-variant">Google Drive tersedia saat aplikasi terhubung ke server.</GlassCard>
  if (error) return <ErrorBox text={error} />
  if (k.spbuId !== app.spbuId) return <Loading />
  return (
    <div className="flex flex-col gap-space-md">
      {bantuan}
      {k.status?.aktif ? <Tersambung /> : app.isAdmin ? <Sambungkan /> : <GlassCard className="p-space-md text-body-md text-on-surface-variant">Google Drive belum disambungkan. Hanya ABH yang dapat menyambungkannya.</GlassCard>}
    </div>
  )
}

function Langkah({ no, judul, selesai, children }: { no: number; judul: string; selesai?: boolean; children: ReactNode }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
      <span className="flex items-center gap-space-sm">
        <span aria-hidden="true" className={cn('tabular flex size-8 shrink-0 items-center justify-center rounded-full text-body-sm font-bold', selesai ? 'bg-emerald-100 text-emerald-900' : 'bg-primary/10 text-primary')}>
          {no}
        </span>
        <h2 className="text-body-lg font-bold text-on-surface">{judul}</h2>
      </span>
      {children}
    </GlassCard>
  )
}

function Sambungkan() {
  const app = useApp()
  const toast = useToast()
  const [skrip, setSkrip] = useState('')
  const [url, setUrl] = useState('')
  const [sejak, setSejak] = useState(`${todayIso().slice(0, 8)}01`)
  const [foto, setFoto] = useState(true)
  const [semua, setSemua] = useState(true)
  const [busy, setBusy] = useState<'skrip' | 'sambung' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const banyak = app.spbuList.length > 1

  const siapkan = async () => {
    setBusy('skrip')
    setError(null)
    try {
      setSkrip((await app.backend.driveAtur({ aksi: 'siapkan' })).skrip ?? '')
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }
  const sambung = async () => {
    setBusy('sambung')
    setError(null)
    try {
      const { jumlah } = await app.backend.driveAtur({ aksi: 'sambung', url: url.trim(), sejak, foto, semua: banyak && semua })
      toast(jumlah && jumlah > 1 ? `Google Drive tersambung untuk ${jumlah} SPBU` : 'Google Drive tersambung')
      await muatDrive(app)
      void jalankanDrive(() => app).catch(() => {})
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }
  const langkah = 'flex list-decimal flex-col gap-1.5 pl-5 text-body-md text-on-surface'
  return (
    <>
      <p className="px-space-xs text-body-md text-on-surface-variant">Cukup sekali, sekitar 10 menit. Lebih mudah dari laptop.</p>
      <Langkah no={1} judul="Salin skrip" selesai={!!skrip}>
        {skrip ? (
          <>
            <textarea readOnly aria-label="Skrip Google Apps Script" value={skrip} className="inset-field h-28 w-full resize-none rounded-md p-3 font-mono text-xs text-on-surface-variant" onFocus={(e) => e.target.select()} />
            <Button size="lg" onClick={() => void salinTeks(skrip).then((ok) => toast(ok ? 'Skrip disalin' : 'Gagal menyalin, pilih teksnya lalu salin'))}>
              <Copy aria-hidden="true" />
              Salin skrip
            </Button>
            <span className="text-body-sm text-on-surface-variant">Skrip memuat kunci rahasia. Jangan dibagikan.</span>
          </>
        ) : (
          <Button size="lg" disabled={busy !== null} onClick={() => void siapkan()}>
            {busy === 'skrip' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileText aria-hidden="true" />}
            Siapkan skrip
          </Button>
        )}
      </Langkah>
      <Langkah no={2} judul="Tempel di Google">
        <ol className={langkah}>
          <li>
            Buka <b>script.google.com</b> dengan akun Google tujuan, lalu pilih <b>Project baru</b>.
          </li>
          <li>Hapus semua isi, tempel skrip, lalu simpan.</li>
          <li>
            Klik <b>Terapkan</b> (Deploy), <b>Deployment baru</b>, ikon roda gigi, <b>Aplikasi web</b>.
          </li>
          <li>
            Jalankan sebagai: <b>Saya</b>. Yang memiliki akses: <b>Siapa saja</b>. Klik <b>Terapkan</b>.
          </li>
          <li>
            Klik <b>Izinkan akses</b>. Bila muncul &ldquo;Google belum memverifikasi aplikasi ini&rdquo;, pilih <b>Lanjutan</b>, <b>Buka project</b>, <b>Izinkan</b>. Peringatan ini wajar karena skripnya milik Anda sendiri.
          </li>
          <li>
            Salin <b>URL aplikasi web</b>.
          </li>
        </ol>
        <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'glass', size: 'lg' })}>
          <ExternalLink aria-hidden="true" />
          Buka Google Apps Script
        </a>
      </Langkah>
      <Langkah no={3} judul="Sambungkan">
        <Field label="URL aplikasi web" htmlFor="drive-url">
          <Input id="drive-url" type="url" inputMode="url" autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={(e) => (setError(null), setUrl(e.target.value))} />
        </Field>
        <Field label="Kirim laporan sejak" htmlFor="drive-sejak">
          <Input id="drive-sejak" type="date" max={todayIso()} value={sejak} onChange={(e) => e.target.value && setSejak(e.target.value)} />
        </Field>
        <CheckRow checked={foto} onChange={setFoto}>
          Lampirkan foto bukti di PDF BA
        </CheckRow>
        {banyak && (
          <CheckRow checked={semua} onChange={setSemua}>
            Pakai untuk semua SPBU saya ({app.spbuList.length})
          </CheckRow>
        )}
        <ErrorBox text={error} />
        <Button size="lg" disabled={busy !== null || !url.trim()} onClick={() => void sambung()}>
          {busy === 'sambung' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <CircleCheck aria-hidden="true" />}
          {busy === 'sambung' ? 'Menguji sambungan…' : 'Sambungkan'}
        </Button>
      </Langkah>
    </>
  )
}

function Tersambung() {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const k = useSyncExternalStore(driveStore.subscribe, driveStore.get)
  const [menunggu, setMenunggu] = useState<number | null>(null)
  const [busy, setBusy] = useState<'foto' | 'putus' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const s = k.status!
  const arsip = k.arsip ?? []
  useEffect(() => {
    let hidup = true
    tugasDrive(app, k, true).then(
      (t) => hidup && setMenunggu(t.length),
      () => hidup && setMenunggu(null),
    )
    return () => {
      hidup = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k.arsip, app.reports])
  const mengirim = k.sisa > 0 || !!k.sedang
  const gagal = arsip.filter((a) => a.status === 'gagal').length

  const atur = async (x: Parameters<typeof app.backend.driveAtur>[0], jenis: 'foto' | 'putus', ok: string) => {
    setBusy(jenis)
    setError(null)
    try {
      await app.backend.driveAtur(x)
      await muatDrive(app)
      toast(ok)
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }
  const putus = async () => {
    if (!(await konfirmasi({ judul: 'Putuskan Google Drive?', pesan: 'Laporan baru dari SPBU ini tidak lagi dikirim. File yang sudah ada di Drive tetap aman.', ya: 'Ya, putuskan' }))) return
    await atur({ aksi: 'putus' }, 'putus', 'Google Drive diputuskan')
  }
  return (
    <>
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-body-lg font-bold text-on-surface">Folder HERMES</h2>
          <Pill tone="success">
            <CircleCheck aria-hidden="true" />
            Tersambung
          </Pill>
        </div>
        <dl className="grid grid-cols-3 gap-space-xs">
          {(
            [
              ['Tersimpan', String(arsip.filter((a) => a.status === 'terkirim').length), ''],
              ['Menunggu', menunggu === null ? '-' : String(menunggu), menunggu ? 'text-amber-900' : ''],
              ['Gagal', String(gagal), gagal ? 'text-error' : ''],
            ] as const
          ).map(([l, n, c]) => (
            <div key={l} className="cekung flex flex-col rounded-md bg-surface-container px-3 py-2">
              <dt className="text-xs text-on-surface-variant">{l}</dt>
              <dd className={cn('tabular text-headline-md font-bold text-on-surface', c)}>{n}</dd>
            </div>
          ))}
        </dl>
        <div className="grid grid-cols-2 gap-space-sm">
          {aman(s.folderUrl) && (
            <a href={aman(s.folderUrl)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'glass' })}>
              <FolderOpen aria-hidden="true" />
              Buka folder
            </a>
          )}
          <Button disabled={mengirim || !menunggu} onClick={() => void jalankanDrive(() => app, true).catch((e) => setError(pesan(e)))}>
            {mengirim ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RefreshCw aria-hidden="true" />}
            {mengirim ? `Mengirim, sisa ${k.sisa}` : 'Kirim sekarang'}
          </Button>
        </div>
        <ErrorBox text={error} />
        {app.isAdmin && (
          <div className="flex flex-col gap-space-sm border-t border-outline-variant/60 pt-space-sm">
            <CheckRow checked={s.foto} onChange={(v) => void (busy === null && atur({ aksi: 'ubah', foto: v }, 'foto', 'Pengaturan tersimpan'))}>
              Lampirkan foto bukti di PDF BA
            </CheckRow>
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-sm text-on-surface-variant">Laporan sejak {formatTanggalIso(s.sejak)}</span>
              <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void putus()}>
                <Unplug aria-hidden="true" />
                Putuskan
              </Button>
            </div>
          </div>
        )}
      </GlassCard>
      <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
        <h2 className="px-space-md py-space-sm text-body-lg font-bold text-on-surface">Terakhir dikirim</h2>
        {arsip.length ? arsip.slice(0, 30).map((a) => <BarisArsip key={a.kunci} a={a} sedang={k.sedang === a.kunci} />) : <span className="p-space-md text-body-md text-on-surface-variant">Belum ada laporan yang dikirim.</span>}
      </GlassCard>
    </>
  )
}

function BarisArsip({ a, sedang }: { a: ArsipDrive; sedang: boolean }) {
  const nama = (a.file.pdf ?? a.file.xlsx)?.nama.replace(/\.(pdf|xlsx)$/, '')
  const tautan = (ext: 'pdf' | 'xlsx', Ikon: typeof FileText, label: string) => {
    const url = aman(a.file[ext]?.url ?? '')
    return (
      url && (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Buka ${label} ${nama ?? ''}`} className="glass-1 flex size-11 items-center justify-center rounded-full text-primary">
          <Ikon aria-hidden="true" className="size-5" />
        </a>
      )
    )
  }
  return (
    <div className="flex min-h-16 items-center gap-space-sm px-space-md py-space-sm">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-md font-semibold text-on-surface">{nama ?? NAMA_JENIS[a.jenis]}</span>
        {a.status === 'gagal' ? (
          <span className="flex items-start gap-1 text-body-sm text-error">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {a.galat || 'Gagal dikirim'}
          </span>
        ) : (
          <span className="text-body-sm text-on-surface-variant">
            {sedang || a.status === 'proses' ? 'Sedang dikirim' : new Date(a.updatedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </span>
      {tautan('pdf', FileText, 'PDF')}
      {tautan('xlsx', FileSpreadsheet, 'Excel')}
    </div>
  )
}
