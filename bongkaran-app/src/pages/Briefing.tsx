import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, FileDown, LoaderCircle, Megaphone, Plus, Save, Send, Trash2, X } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { FotoWajib, type FotoLokal } from '@/components/bongkaran/foto-lokal'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { ketepatanMasuk, type AbsenData } from '@/lib/absen'
import { useApp } from '@/lib/app-state'
import {
  cekKosong,
  idBriefing,
  JAM_SHIFT,
  jamBriefing,
  kurangBriefing,
  LABEL_PANJANG,
  nomorBriefing,
  PENAMPILAN,
  POMPA,
  PULAU,
  SERAGAM,
  statusBriefing,
  teksWaBriefing,
  type BriefingData,
  type Cek,
  type OperatorBriefing,
  type PesertaBriefing,
  type StatusBriefing,
} from '@/lib/briefing'
import type { Catatan } from '@/lib/catatan'
import { formatTanggalPanjang, todayIso } from '@/lib/date'
import { ekspor } from '@/lib/ekspor'
import { compressImage, genId } from '@/lib/image'
import { JABATAN, pesertaBriefing, shiftSekarang } from '@/lib/personil'
import { SHIFTS, type Shift } from '@/lib/shift'
import type { Photo } from '@/lib/sop'
import { useCatatan } from '@/lib/use-catatan'
import { useJadwal } from '@/lib/use-jadwal'
import { usePhotoSrc } from '@/lib/use-photo-src'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const MAKS_FOTO = 4
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const akhirBulan = (b: string) => todayIso(new Date(Number(b.slice(0, 4)), Number(b.slice(5, 7)), 0))
const geserBulan = (b: string, n: number) => todayIso(new Date(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1 + n, 1)).slice(0, 7)
const tglPanjang = (t: string) => formatTanggalPanjang(new Date(`${t}T00:00:00`))
const urutJabatan = (j: string) => (JABATAN.indexOf(j) < 0 ? JABATAN.length : JABATAN.indexOf(j))
/** Isi briefing: kepala shift; ABH boleh mengisi & menghapus. */
const bolehIsi = (role: string) => role === 'kashift' || role === 'abh'

const GAYA: Record<StatusBriefing, string> = {
  terkirim: 'bg-emerald-600 text-white',
  tersimpan: 'bg-amber-400 text-amber-950',
  belum: 'bg-surface-container-high text-on-surface-variant',
}

/** Operation > Briefing Pergantian Shift: kalender bukti briefing per shift + tombol isi shift berjalan. */
export function BriefingMenu() {
  const app = useApp()
  const kini = shiftSekarang()
  const [bulan, setBulan] = useState(kini.bulan)
  const [tglPilih, setTglPilih] = useState(kini.tanggal)
  const { recs, error } = useCatatan<BriefingData>('briefing', `${bulan}-01`, akhirBulan(bulan))
  if (!app.loaded) return <Loading />
  const peta = new Map((recs ?? []).map((r) => [r.id, r]))
  const awal = new Date(`${bulan}-01T00:00:00`)
  const jumlahHari = Number(akhirBulan(bulan).slice(8))
  const hariIni = todayIso()
  const jumlah = { terkirim: 0, tersimpan: 0 }
  for (const r of recs ?? []) jumlah[statusBriefing(r.data) === 'terkirim' ? 'terkirim' : 'tersimpan']++

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-start gap-space-sm">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
            <Megaphone className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-tag uppercase text-primary">Operation · Kepala Shift</span>
            <span className="text-headline-md font-bold text-on-surface">Briefing Pergantian Shift</span>
            <span className="text-body-sm text-on-surface-variant">Mulai 15 menit sebelum pergantian shift: 05:45 · 13:45 · 21:45</span>
          </span>
        </div>
        {bolehIsi(app.role) && (
          <div className="flex flex-col gap-space-sm">
            <Field label="Tanggal briefing" htmlFor="br-tgl">
              <Input
                id="br-tgl"
                type="date"
                max={hariIni}
                value={tglPilih}
                onChange={(e) => {
                  if (!e.target.value) return
                  setTglPilih(e.target.value)
                  setBulan(e.target.value.slice(0, 7))
                }}
              />
            </Field>
            <span className="text-body-sm font-semibold text-on-surface-variant">Pilih shift briefing</span>
            <div className="grid grid-cols-3 gap-space-xs">
              {SHIFTS.map((x) => {
                const r = peta.get(idBriefing(tglPilih, x.no))
                const st = statusBriefing(r?.data)
                const sekarang = tglPilih === kini.tanggal && x.no === kini.shift
                return (
                  <Link
                    key={x.no}
                    to={`/briefing/${idBriefing(tglPilih, x.no)}`}
                    className={cn(
                      'flex min-h-20 flex-col items-center justify-center gap-0.5 rounded-md border-2 p-space-xs text-center',
                      sekarang ? 'border-primary bg-primary/5' : 'border-outline-variant/60',
                    )}
                  >
                    <b className="text-body-md text-on-surface">Shift {x.no}</b>
                    <span className="tabular text-body-sm text-on-surface-variant">Briefing {jamBriefing(x.no)}</span>
                    <span className={cn('rounded-full px-2 text-[11px] font-semibold', GAYA[st])}>{st === 'terkirim' ? 'Terkirim' : st === 'tersimpan' ? 'Tersimpan' : sekarang ? 'Sekarang' : 'Belum'}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
        <ErrorBox text={error} />
      </GlassCard>

      <GlassCard level={2} className="animate-entrance-2 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-center justify-between gap-2">
          <Button variant="glass" size="icon" aria-label="Bulan sebelumnya" onClick={() => setBulan(geserBulan(bulan, -1))}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="flex flex-col items-center">
            <b className="text-body-lg text-on-surface">
              {BULAN[awal.getMonth()]} {awal.getFullYear()}
            </b>
            <span className="text-body-sm text-on-surface-variant">
              {jumlah.terkirim} terkirim · {jumlah.tersimpan} belum dikirim
            </span>
          </span>
          <Button variant="glass" size="icon" aria-label="Bulan berikutnya" onClick={() => setBulan(geserBulan(bulan, 1))}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        {recs === null ? (
          <Loading />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {HARI.map((h) => (
              <span key={h} className="pb-1 text-center text-[11px] font-semibold text-on-surface-variant">
                {h}
              </span>
            ))}
            {Array.from({ length: awal.getDay() }, (_, i) => (
              <span key={`k${i}`} />
            ))}
            {Array.from({ length: jumlahHari }, (_, i) => {
              const t = `${bulan}-${String(i + 1).padStart(2, '0')}`
              return (
                <div key={t} className={cn('flex flex-col items-center gap-0.5 rounded-md border p-0.5', t === hariIni ? 'border-primary' : 'border-outline-variant/40')}>
                  <span className={cn('text-[11px] font-semibold', t === hariIni ? 'text-primary' : 'text-on-surface')}>{i + 1}</span>
                  {SHIFTS.map((s) => {
                    const r = peta.get(idBriefing(t, s.no))
                    const st = statusBriefing(r?.data)
                    const isi = !!r || (bolehIsi(app.role) && t <= hariIni)
                    const label = `Shift ${s.no}`
                    return isi ? (
                      <Link key={s.no} to={`/briefing/${idBriefing(t, s.no)}`} aria-label={`${t} ${label}: ${st}`} className={cn('w-full rounded-sm text-center text-[10px] leading-4 font-bold', GAYA[st])}>
                        {s.no}
                      </Link>
                    ) : (
                      <span key={s.no} aria-hidden="true" className={cn('w-full rounded-sm text-center text-[10px] leading-4 font-bold opacity-50', GAYA.belum)}>
                        {s.no}
                      </span>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-x-space-sm gap-y-1 text-body-sm text-on-surface-variant">
          <span className="flex items-center gap-1">
            <span className={cn('size-3 rounded-sm', GAYA.terkirim)} /> Terkirim ke WA
          </span>
          <span className="flex items-center gap-1">
            <span className={cn('size-3 rounded-sm', GAYA.tersimpan)} /> Tersimpan, belum dikirim
          </span>
          <span className="flex items-center gap-1">
            <span className={cn('size-3 rounded-sm', GAYA.belum)} /> Belum ada
          </span>
        </div>
      </GlassCard>
    </div>
  )
}

/** Peserta jabatan Operator otomatis masuk checklist operator & kebersihan. */
function sinkron(d: BriefingData): BriefingData {
  const op = d.peserta.filter((p) => p.jabatan === 'Operator')
  const operator: OperatorBriefing[] = op.map(
    (p) =>
      d.operator.find((o) => o.id === p.id) ?? { id: p.id, personilId: p.personilId, nama: p.nama, jabatan: p.jabatan, hadir: p.paraf ? true : null, tepat: null, cek: cekKosong(), ket: '', ketBersih: '' },
  )
  return { ...d, operator: operator.map((o) => ({ ...o, nama: op.find((p) => p.id === o.id)?.nama ?? o.nama })) }
}

/** Form briefing satu shift (id `${tanggal}_${shift}`). */
export function BriefingForm() {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const m = /^(\d{4}-\d{2}-\d{2})_([1-3])$/.exec(id)
  const tanggal = m?.[1] ?? todayIso()
  const shift = Number(m?.[2] ?? 1) as Shift
  const { recs, muat } = useCatatan<BriefingData>('briefing', tanggal, tanggal)
  const { recs: absen } = useCatatan<AbsenData>('absen', tanggal, tanggal)
  const { jadwal } = useJadwal(tanggal.slice(0, 7))
  const lama: Catatan<BriefingData> | undefined = recs?.find((r) => r.id === id)
  const [edit, setEdit] = useState<BriefingData | null>(null)
  const [foto, setFoto] = useState<FotoLokal[]>([])
  const [busy, setBusy] = useState<'foto' | 'simpan' | 'pdf' | 'wa' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pdf, setPdf] = useState<File | null>(null)
  const [tambahNama, setTambahNama] = useState('')
  const boleh = bolehIsi(app.role)
  const terkunci = !!lama?.data.terkirimAt
  const guard = useLeaveGuard({ active: boleh && !!edit && !terkunci, title: 'Keluar dari briefing?', detail: 'Isian yang belum disimpan akan hilang.' })
  const srcOf = usePhotoSrc(lama?.data.foto ?? [])

  const awal = useMemo<BriefingData | null>(() => {
    if (recs === null || absen === null || jadwal === undefined) return null
    if (lama) return sinkron({ ...lama.data, operator: lama.data.operator ?? [] })
    const orang = [...pesertaBriefing(app.settings, jadwal?.data, tanggal, shift)].sort((a, b) => urutJabatan(a.jabatan) - urutJabatan(b.jabatan) || a.nama.localeCompare(b.nama, 'id'))
    const absenOf = (pid: string) => absen.find((r) => r.data.personilId === pid)
    const peserta: PesertaBriefing[] = orang.map((p) => ({ id: p.id, personilId: p.id, nama: p.nama, jabatan: p.jabatan, paraf: !!absenOf(p.id) }))
    const d = sinkron({
      no: nomorBriefing(tanggal, shift, app.settings.kodeSpbu),
      dipimpin: app.displayName === 'Mode lokal' ? '' : app.displayName,
      dicatat: app.displayName === 'Mode lokal' ? '' : app.displayName,
      peserta,
      materi: '',
      pertaminaWay: '',
      operator: [],
      foto: [],
    })
    // Kehadiran & tepat waktu operator diisi dari absensi QR (bisa diubah).
    return {
      ...d,
      operator: d.operator.map((o) => {
        const r = o.personilId ? absenOf(o.personilId) : undefined
        if (!r) return o
        // Tepat waktu briefing = absen masuk ≥ 15 menit sebelum pergantian shift (Excellent).
        const k = ketepatanMasuk(r.data, jadwal?.data.roster[o.personilId!]?.[String(Number(tanggal.slice(8)))], tanggal, jadwal?.data.kode)
        return { ...o, hadir: true, tepat: k ? k.kategori === 'excellent' : null }
      }),
    }
  }, [recs, absen, jadwal, lama, app.settings, app.displayName, tanggal, shift])

  useEffect(() => () => foto.forEach((f) => URL.revokeObjectURL(f.url)), [foto])

  if (!m) return <ErrorBox text="Alamat briefing tidak dikenal." />
  if (!app.loaded || !awal) return <Loading />
  const d = edit ?? awal
  const ubah = (patch: Partial<BriefingData>) => {
    setError(null)
    setPdf(null)
    setEdit(sinkron({ ...d, ...patch }))
  }
  const ubahOp = (oid: string, patch: Partial<OperatorBriefing>) => ubah({ operator: d.operator.map((o) => (o.id === oid ? { ...o, ...patch } : o)) })
  const ubahCek = (oid: string, nilai: Record<string, Cek>) => ubahOp(oid, { cek: { ...d.operator.find((o) => o.id === oid)!.cek, ...nilai } })
  const jumlahFoto = d.foto.length + foto.length
  const nonAktif = !boleh || terkunci || busy !== null

  const simpanData = async (data: BriefingData) => {
    const baru: Photo[] = []
    for (const [i, f] of foto.entries()) baru.push(await app.backend.uploadPhoto(`briefing-${id}`, f.blob, `briefing-${i + 1}.jpg`))
    const isi: BriefingData = { ...data, foto: [...data.foto, ...baru] }
    const now = Date.now()
    await app.backend.saveCatatan<BriefingData>('briefing', { id, tanggal, shift, data: isi, createdAt: lama?.createdAt ?? now, updatedAt: now, createdBy: lama?.createdBy ?? app.session.user?.id ?? null })
    // Foto yang dihapus dari isian baru dihapus dari penyimpanan setelah tersimpan.
    for (const p of lama?.data.foto ?? []) if (!isi.foto.some((x) => x.id === p.id)) void app.backend.deletePhoto(p).catch(() => {})
    setFoto([])
    setEdit(null)
    await muat()
    return isi
  }

  const simpan = async () => {
    setBusy('simpan')
    try {
      await simpanData(d)
      guard.bypass()
      toast('Briefing tersimpan')
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }

  const buatPdf = async (data: BriefingData, lokal: FotoLokal[] = []) => {
    const fotoUrl = [...(await Promise.all(data.foto.map((p) => app.backend.photoDataUrl(p)))), ...(await Promise.all(lokal.map((f) => blobKeDataUrl(f.blob))))]
    const { briefingPdf } = await import('@/lib/report/briefing-pdf')
    const blob = await briefingPdf({ d: data, tanggal, tanggalPanjang: tglPanjang(tanggal).replace(/^\w+, /, ''), shift, namaSpbu: app.settings.namaSpbu || app.spbu?.nama || 'SPBU', kodeSpbu: app.settings.kodeSpbu, foto: fotoUrl })
    return new File([blob], `Briefing ${app.settings.namaSpbu || 'SPBU'} ${tanggal} Shift ${shift}.pdf`, { type: 'application/pdf' })
  }

  const selesai = async () => {
    const kurang = kurangBriefing(d, jumlahFoto > 0)
    if (kurang.length) return setError(`Lengkapi dulu: ${kurang.join('; ')}.`)
    setBusy('pdf')
    try {
      const isi = await simpanData(d)
      guard.bypass()
      setPdf(await ekspor('Membuat PDF briefing', async (lapor) => {
        lapor(40, 'Menyusun 3 lembar form briefing')
        return buatPdf(isi)
      }))
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }

  const kirimWa = async () => {
    if (!pdf || !lama) return
    setBusy('wa')
    const teks = teksWaBriefing(lama.data, { spbu: app.settings.namaSpbu || app.spbu?.nama || 'SPBU', tanggal: tglPanjang(tanggal), shift: `Shift ${shift} · briefing ${jamBriefing(shift)}` })
    try {
      const nav = navigator as Navigator & { canShare?: (x: ShareData) => boolean }
      if (nav.canShare?.({ files: [pdf], text: teks })) await navigator.share({ files: [pdf], text: teks })
      else {
        unduh(pdf)
        window.open(`https://wa.me/?text=${encodeURIComponent(teks)}`, '_blank', 'noopener')
      }
      // Terkirim: foto dihapus dari penyimpanan, catatan tetap sebagai bukti pelaporan di kalender.
      const fotoLama = lama.data.foto
      const data: BriefingData = { ...lama.data, foto: [], terkirimAt: new Date().toISOString(), fotoTerkirim: fotoLama.length }
      await app.backend.saveCatatan<BriefingData>('briefing', { ...lama, data, updatedAt: Date.now() })
      await Promise.allSettled(fotoLama.map((p) => app.backend.deletePhoto(p)))
      await muat()
      setPdf(null)
      toast('PDF dikirim. Foto briefing dihapus, bukti tetap tercatat di kalender.')
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(`Gagal membagikan: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  const unduhUlang = async () => {
    if (!lama) return
    setBusy('pdf')
    try {
      unduh(await buatPdf(lama.data))
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }

  const hapus = async () => {
    if (!lama || !(await konfirmasi({ judul: 'Hapus briefing?', pesan: <>Briefing <b>{tglPanjang(tanggal)} Shift {shift}</b> dihapus dari kalender.</> }))) return
    try {
      await app.backend.deleteCatatan('briefing', lama.id)
      for (const p of lama.data.foto) void app.backend.deletePhoto(p).catch(() => {})
      guard.bypass()
      toast('Briefing dihapus')
      navigate('/briefing', { replace: true })
    } catch (e) {
      setError(pesan(e))
    }
  }

  const tambahPeserta = (pid: string) => {
    const p = (app.settings.personil ?? []).find((x) => x.id === pid)
    if (p && !d.peserta.some((x) => x.personilId === p.id)) ubah({ peserta: [...d.peserta, { id: p.id, personilId: p.id, nama: p.nama, jabatan: p.jabatan, paraf: true }] })
  }
  const tambahManual = () => {
    const nama = tambahNama.trim()
    if (!nama) return
    ubah({ peserta: [...d.peserta, { id: genId('pb'), nama, jabatan: 'Operator', paraf: true }] })
    setTambahNama('')
  }
  const calon = (app.settings.personil ?? []).filter((p) => p.aktif && !d.peserta.some((x) => x.personilId === p.id))

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-xs p-space-md">
        <span className="text-tag uppercase text-primary">Briefing pergantian shift</span>
        <span className="text-headline-md font-bold text-on-surface">
          {tglPanjang(tanggal)} · Shift {shift}
        </span>
        <span className="tabular text-body-sm text-on-surface-variant">
          Briefing {jamBriefing(shift)} (15 menit sebelum pergantian shift {JAM_SHIFT[shift]}) · No. {d.no}
        </span>
        {terkunci ? (
          <Pill tone="success" className="self-start">
            Terkirim ke WA {new Date(lama!.data.terkirimAt!).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
          </Pill>
        ) : lama ? (
          <Pill tone="info" className="self-start">
            Tersimpan, belum dikirim
          </Pill>
        ) : null}
        {!boleh && <span className="text-body-sm text-on-surface-variant">Diisi kepala shift. Anda hanya dapat melihat.</span>}
      </GlassCard>

      <fieldset disabled={nonAktif} className="flex min-w-0 flex-col gap-space-md">
        <GlassCard level={2} className="grid grid-cols-2 gap-space-sm p-space-md">
          <Field label="Dipimpin oleh" htmlFor="br-pimpin">
            <Input id="br-pimpin" value={d.dipimpin} onChange={(e) => ubah({ dipimpin: e.target.value })} />
          </Field>
          <Field label="Dicatat oleh" htmlFor="br-catat">
            <Input id="br-catat" value={d.dicatat} onChange={(e) => ubah({ dicatat: e.target.value })} />
          </Field>
        </GlassCard>

        <section aria-labelledby="br-peserta" className="flex flex-col gap-space-sm">
          <SectionHeader id="br-peserta" title={`Peserta · ${d.peserta.filter((p) => p.paraf).length} paraf`} />
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
            {d.peserta.map((p) => (
              <div key={p.id} className="flex items-center gap-space-sm px-space-md py-space-xs">
                <button
                  type="button"
                  onClick={() => ubah({ peserta: d.peserta.map((x) => (x.id === p.id ? { ...x, paraf: !x.paraf } : x)) })}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-space-sm text-left"
                  aria-pressed={p.paraf}
                >
                  <span aria-hidden="true" className={cn('flex size-7 shrink-0 items-center justify-center rounded-md border-2', p.paraf ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-outline-variant')}>
                    {p.paraf && <Check className="size-4" />}
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-body-md font-semibold text-on-surface">{p.nama}</span>
                    <span className="text-body-sm text-on-surface-variant">{p.jabatan}</span>
                  </span>
                </button>
                <Button variant="glass" size="icon" aria-label={`Hapus ${p.nama}`} onClick={() => ubah({ peserta: d.peserta.filter((x) => x.id !== p.id) })}>
                  <X aria-hidden="true" />
                </Button>
              </div>
            ))}
            {!d.peserta.length && <span className="p-space-md text-body-sm text-on-surface-variant">Belum ada peserta. Jadwal shift ini kosong; tambahkan dari daftar personil.</span>}
          </GlassCard>
          <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            {calon.length > 0 && (
              <Select value="" onValueChange={tambahPeserta}>
                <SelectTrigger aria-label="Tambah peserta dari daftar personil">
                  <SelectValue placeholder="Tambah dari daftar personil" />
                </SelectTrigger>
                <SelectContent>
                  {calon.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nama} · {p.jabatan}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div className="flex gap-space-xs">
              <Input aria-label="Nama operator lain" placeholder="Operator lain (ketik nama)" value={tambahNama} onChange={(e) => setTambahNama(e.target.value)} />
              <Button variant="glass" size="icon" aria-label="Tambah operator" onClick={tambahManual}>
                <Plus aria-hidden="true" />
              </Button>
            </div>
          </div>
          <span className="text-body-sm text-on-surface-variant">Kepala shift, operator, CS, dan security terisi otomatis dari jadwal shift masing-masing; centang awal dari absensi QR. Ketuk nama untuk paraf.</span>
        </section>

        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          <Field label="Ringkasan materi briefing" htmlFor="br-materi">
            <Textarea id="br-materi" rows={5} value={d.materi} onChange={(e) => ubah({ materi: e.target.value })} placeholder="Mis. target penjualan, evaluasi shift sebelumnya, kendala dispenser, pesan keselamatan" />
          </Field>
          <Field label="Element Pertamina Way yang dibahas" htmlFor="br-way">
            <Input id="br-way" value={d.pertaminaWay} onChange={(e) => ubah({ pertaminaWay: e.target.value })} placeholder="Mis. 3S (Senyum, Salam, Sapa)" />
          </Field>
          {d.foto.length > 0 && (
            <div className="grid grid-cols-3 gap-space-xs">
              {d.foto.map((p) => (
                <div key={p.id} className="relative">
                  {srcOf(p) ? <img src={srcOf(p)} alt="Foto briefing" className="aspect-square w-full rounded-md object-cover" /> : <div className="aspect-square w-full rounded-md bg-surface-container-high" />}
                  {!nonAktif && (
                    <button
                      type="button"
                      aria-label="Hapus foto"
                      className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/60 text-white"
                      onClick={() => ubah({ foto: d.foto.filter((x) => x.id !== p.id) })}
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {terkunci ? (
            <span className="text-body-sm text-on-surface-variant">{lama!.data.fotoTerkirim ?? 0} foto briefing sudah dikirim ke grup WhatsApp dan dihapus dari aplikasi.</span>
          ) : (
            jumlahFoto < MAKS_FOTO && (
              <FotoWajib
                label="Foto briefing"
                hint={`Foto suasana briefing (maks. ${MAKS_FOTO}). Dihapus otomatis setelah PDF dikirim ke grup WhatsApp.`}
                kamera={false}
                fotos={foto}
                busy={busy === 'foto'}
                disabled={nonAktif}
                onAdd={(files) => {
                  setBusy('foto')
                  void (async () => {
                    try {
                      const baru: FotoLokal[] = []
                      for (const f of files.slice(0, MAKS_FOTO - jumlahFoto)) {
                        const blob = await compressImage(f)
                        baru.push({ id: genId('f'), blob, url: URL.createObjectURL(blob) })
                      }
                      setFoto((x) => [...x, ...baru])
                      setEdit((x) => x ?? d)
                      setPdf(null)
                    } catch (e) {
                      setError(`Gagal memproses foto: ${pesan(e)}`)
                    } finally {
                      setBusy(null)
                    }
                  })()
                }}
                onRemove={(fid) => setFoto((x) => x.filter((f) => f.id !== fid))}
              />
            )
          )}
        </GlassCard>

        <section aria-labelledby="br-operator" className="flex flex-col gap-space-sm">
          <SectionHeader id="br-operator" title="Checklist operator" />
          {!d.operator.length && (
            <GlassCard level={2} className="p-space-md text-body-sm text-on-surface-variant">
              Tidak ada peserta dengan jabatan Operator.
            </GlassCard>
          )}
          {d.operator.map((o) => (
            <KartuOperator key={o.id} o={o} ubahOp={ubahOp} ubahCek={ubahCek} />
          ))}
        </section>
      </fieldset>

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <ErrorBox text={error} />
        {terkunci ? (
          <Button variant="glass" size="lg" disabled={busy !== null} onClick={() => void unduhUlang()}>
            {busy === 'pdf' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileDown aria-hidden="true" />}
            Unduh PDF (tanpa foto)
          </Button>
        ) : pdf ? (
          <>
            <span className="text-body-sm text-on-surface">PDF siap: 3 lembar (form briefing, checklist operator, checklist kebersihan).</span>
            <Button size="lg" className="bg-[#1fa855] text-white hover:bg-[#1a9149]" disabled={busy !== null} onClick={() => void kirimWa()}>
              {busy === 'wa' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
              Kirim PDF ke grup WhatsApp
            </Button>
            <Button variant="glass" disabled={busy !== null} onClick={() => unduh(pdf)}>
              <FileDown aria-hidden="true" />
              Lihat / unduh PDF
            </Button>
          </>
        ) : (
          boleh && (
            <div className="grid grid-cols-2 gap-space-sm">
              <Button variant="glass" size="lg" disabled={busy !== null} onClick={() => void simpan()}>
                {busy === 'simpan' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
                Simpan
              </Button>
              <Button size="lg" disabled={busy !== null} onClick={() => void selesai()}>
                {busy === 'pdf' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <FileDown aria-hidden="true" />}
                Buat PDF
              </Button>
            </div>
          )
        )}
        {lama && app.role === 'abh' && (
          <Button variant="glass" disabled={busy !== null} onClick={() => void hapus()}>
            <Trash2 aria-hidden="true" />
            Hapus briefing
          </Button>
        )}
      </GlassCard>
    </div>
  )
}

function unduh(f: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(f)
  a.download = f.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const blobKeDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

function YaTidak({ v, onChange, label }: { v: Cek; onChange: (v: Cek) => void; label: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-body-md text-on-surface">{label}</span>
      <div className="flex gap-1">
        {([true, false] as const).map((x) => (
          <button
            key={String(x)}
            type="button"
            aria-pressed={v === x}
            aria-label={`${label}: ${x ? 'ya' : 'tidak'}`}
            onClick={() => onChange(v === x ? null : x)}
            className={cn(
              'flex h-10 w-12 items-center justify-center rounded-md border-2',
              v === x ? (x ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white') : 'border-outline-variant text-on-surface-variant',
            )}
          >
            {x ? <Check aria-hidden="true" className="size-5" /> : <X aria-hidden="true" className="size-5" />}
          </button>
        ))}
      </div>
    </div>
  )
}

function GrupCek({ judul, item, o, ubahCek }: { judul: string; item: readonly (readonly [string, string])[]; o: OperatorBriefing; ubahCek: (oid: string, nilai: Record<string, Cek>) => void }) {
  const semuaOk = item.every(([k]) => o.cek[k] === true)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm font-semibold text-on-surface-variant uppercase">{judul}</span>
        <button type="button" className="text-body-sm font-semibold text-primary" onClick={() => ubahCek(o.id, Object.fromEntries(item.map(([k]) => [k, semuaOk ? null : true])))}>
          {semuaOk ? 'Kosongkan' : 'Semua sesuai'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {item.map(([k, l]) => {
          const v = o.cek[k]
          return (
            <button
              key={k}
              type="button"
              aria-label={`${LABEL_PANJANG[k] ?? l}: ${v === true ? 'sesuai' : v === false ? 'tidak sesuai' : 'belum dicek'}`}
              onClick={() => ubahCek(o.id, { [k]: v === null || v === undefined ? true : v ? false : null })}
              className={cn(
                'flex min-h-10 items-center gap-1 rounded-full border px-3 text-body-sm font-semibold',
                v === true ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : v === false ? 'border-red-600 bg-red-50 text-red-900' : 'border-outline-variant text-on-surface-variant',
              )}
            >
              {v === true ? <Check aria-hidden="true" className="size-4" /> : v === false ? <X aria-hidden="true" className="size-4" /> : null}
              {LABEL_PANJANG[k] ?? l}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function KartuOperator({ o, ubahOp, ubahCek }: { o: OperatorBriefing; ubahOp: (id: string, p: Partial<OperatorBriefing>) => void; ubahCek: (oid: string, nilai: Record<string, Cek>) => void }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
      <b className="text-body-lg text-on-surface">{o.nama}</b>
      <YaTidak label="Hadir" v={o.hadir} onChange={(v) => ubahOp(o.id, { hadir: v })} />
      {o.hadir && (
        <>
          <YaTidak label="Tepat waktu" v={o.tepat} onChange={(v) => ubahOp(o.id, { tepat: v })} />
          <GrupCek judul="Seragam" item={SERAGAM} o={o} ubahCek={ubahCek} />
          <GrupCek judul="Penampilan" item={PENAMPILAN} o={o} ubahCek={ubahCek} />
          <Input aria-label={`Keterangan briefing ${o.nama}`} placeholder="Keterangan (opsional)" value={o.ket} onChange={(e) => ubahOp(o.id, { ket: e.target.value })} />
          <GrupCek judul="Kebersihan pompa dispenser" item={POMPA} o={o} ubahCek={ubahCek} />
          <GrupCek judul="Kebersihan pulau dispenser" item={PULAU} o={o} ubahCek={ubahCek} />
          <Input aria-label={`Keterangan kebersihan ${o.nama}`} placeholder="Keterangan kebersihan (opsional)" value={o.ketBersih} onChange={(e) => ubahOp(o.id, { ketBersih: e.target.value })} />
        </>
      )}
    </GlassCard>
  )
}
