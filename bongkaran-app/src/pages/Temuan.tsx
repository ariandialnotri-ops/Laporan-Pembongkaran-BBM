import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, CircleCheck, LoaderCircle, Plus, Send, Trash2, Undo2, UserRound } from 'lucide-react'
import { ChipFilter } from '@/components/bongkaran/chip-filter'
import { Field } from '@/components/bongkaran/form-bits'
import { FotoList } from '@/components/bongkaran/foto-list'
import { FotoWajib } from '@/components/bongkaran/foto-lokal'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Loading } from '@/components/bongkaran/load-state'
import { BilahAksi } from '@/components/bongkaran/form-ringkas'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import type { Member } from '@/lib/backend/types'
import { addDays, formatTanggalIso, todayIso } from '@/lib/date'
import { ROLES } from '@/lib/roles'
import type { Photo } from '@/lib/sop'
import { bolehKirimTemuan, KATEGORI_TEMUAN, LABEL_RIWAYAT, lewatTenggat, menungguSaya, picSelesai, STATUS_TEMUAN, type IsiTemuan, type JenisAksiTemuan, type TemuanData, type TemuanRecord } from '@/lib/temuan'
import { MAKS_FOTO_PETTY, useFotoList } from '@/lib/use-foto-list'
import { useCatatan } from '@/lib/use-catatan'
import { idSaya } from '@/lib/use-temuan'
import { cn } from '@/lib/utils'
import { cekPenjelasan } from '@/lib/verifikasi'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const peran = (r: string) => ROLES.find((x) => x.key === r)?.label ?? r
const waktu = (iso: string) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const idBaru = () => `tm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`
const stempel = () => Date.now()
const besok = (n: number) => todayIso(addDays(new Date(), n))
const useSemuaTemuan = () => useCatatan<TemuanData>('temuan', '2020-01-01', '2999-12-31')

type Saring = 'saya' | 'verifikasi' | 'terbuka' | 'ditutup'

/** Temuan & PIC: PIC melihat tugasnya; ABH/pengawas melihat semua temuan, memverifikasi, dan membuat baru. */
export function DaftarTemuan() {
  const app = useApp()
  const { recs, error } = useSemuaTemuan()
  const [pilih, setPilih] = useState<Saring | null>(null)
  if (!app.loaded || !recs) return <Loading />
  const uid = idSaya(app)
  const atas = bolehKirimTemuan(app.role)
  const isi: Record<Saring, TemuanRecord[]> = {
    saya: recs.filter((r) => menungguSaya(r.data, uid)),
    verifikasi: recs.filter((r) => r.data.status === 'menunggu'),
    terbuka: recs.filter((r) => r.data.status !== 'ditutup'),
    ditutup: recs.filter((r) => r.data.status === 'ditutup'),
  }
  const opsi: { value: Saring; label: string }[] = [
    { value: 'saya', label: `Tugas saya ${isi.saya.length}` },
    ...(atas ? [{ value: 'verifikasi' as const, label: `Perlu verifikasi ${isi.verifikasi.length}` }] : []),
    { value: 'terbuka', label: `Belum ditutup ${isi.terbuka.length}` },
    { value: 'ditutup', label: `Ditutup ${isi.ditutup.length}` },
  ]
  const aktif = pilih ?? (atas ? (isi.verifikasi.length ? 'verifikasi' : 'terbuka') : isi.saya.length ? 'saya' : 'terbuka')
  const daftar = [...isi[aktif]].sort((a, b) => (aktif === 'ditutup' ? b.updatedAt - a.updatedAt : a.data.tenggat.localeCompare(b.data.tenggat)))
  return (
    <div className="flex flex-col gap-space-md">
      {atas && (
        <Link to="/temuan/baru" className={buttonVariants({ size: 'lg' })}>
          <Plus aria-hidden="true" />
          Kirim temuan ke PIC
        </Link>
      )}
      <ChipFilter label="Saring temuan" value={aktif} onChange={setPilih} options={opsi} />
      <ErrorBox text={error} />
      {daftar.length ? (
        <ul className="flex flex-col gap-space-xs">
          {daftar.map((r) => (
            <li key={r.id}>
              <Kartu r={r} />
            </li>
          ))}
        </ul>
      ) : (
        <GlassCard level={1} className="flex flex-col items-center gap-space-xs p-space-lg text-center">
          <CircleCheck aria-hidden="true" className="size-8 text-emerald-800" />
          <span className="text-body-md font-semibold text-on-surface">{aktif === 'saya' ? 'Tidak ada temuan yang menunggu Anda' : 'Tidak ada temuan di sini'}</span>
        </GlassCard>
      )}
    </div>
  )
}

function Tenggat({ d }: { d: TemuanData }) {
  const lewat = lewatTenggat(d, todayIso())
  return <span className={cn('tabular', lewat && 'font-bold text-error')}>Tenggat {formatTanggalIso(d.tenggat)}{lewat ? ' (lewat)' : ''}</span>
}

function Kartu({ r }: { r: TemuanRecord }) {
  const d = r.data
  const st = STATUS_TEMUAN[d.status]
  const nama = d.pic.map((p) => d.picNama[p]?.nama ?? '-')
  return (
    <Link to={`/temuan/${encodeURIComponent(r.id)}`} className="block">
      <GlassCard level={2} className="flex flex-col gap-1 p-space-md active:scale-[0.99]">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-body-md font-bold text-on-surface">{d.judul}</span>
          <Pill tone={st.tone} className="shrink-0">
            {st.label}
          </Pill>
        </span>
        <span className="text-body-sm text-on-surface">
          PIC: <b>{nama.slice(0, 2).join(', ')}</b>
          {nama.length > 2 ? ` +${nama.length - 2} orang` : ''}
        </span>
        <span className="text-body-sm text-on-surface-variant">
          {d.kategori} · <Tenggat d={d} /> · {picSelesai(d).size} dari {d.pic.length} PIC selesai
        </span>
      </GlassCard>
    </Link>
  )
}

/** Form temuan baru; dari Executive Summary judul, detail, kategori, dan PIC input terisi otomatis. */
export function TemuanBaru() {
  const app = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const konfirmasi = useKonfirmasi()
  const [q] = useSearchParams()
  const [id] = useState(idBaru)
  const [anggota, setAnggota] = useState<Member[] | null>(null)
  const [isi, setIsi] = useState<IsiTemuan>(() => ({
    judul: q.get('judul') ?? '',
    detail: q.get('detail') ?? '',
    instruksi: '',
    kategori: KATEGORI_TEMUAN.includes(q.get('kategori') ?? '') ? q.get('kategori')! : 'Lainnya',
    tingkat: q.get('tingkat') === 'tinggi' ? 'tinggi' : 'sedang',
    tenggat: besok(q.get('tingkat') === 'tinggi' ? 1 : 3),
    sumber: q.get('sumber') ?? '',
    ke: q.get('ke') ?? '',
    pic: q.get('pic') ? [q.get('pic')!] : [],
  }))
  const [cari, setCari] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guard = useLeaveGuard({ active: true, title: 'Keluar dari temuan ini?', detail: 'Temuan belum dikirim ke PIC.' })
  const { loaded, backend, spbuId } = app
  useEffect(() => {
    if (!loaded) return
    backend.listMembers().then(
      (m) => setAnggota(m.filter((x) => x.role !== 'abh').sort((a, b) => a.role.localeCompare(b.role) || (a.nama ?? '').localeCompare(b.nama ?? '', 'id'))),
      (e) => (setAnggota([]), setError(pesan(e))),
    )
  }, [loaded, backend, spbuId])
  if (!loaded || !anggota) return <Loading />
  if (!bolehKirimTemuan(app.role)) return <GlassCard className="p-space-md">Temuan dikirim oleh pengawas atau ABH.</GlassCard>

  const set = (p: Partial<IsiTemuan>) => (setError(null), setIsi((x) => ({ ...x, ...p })))
  const sah = isi.pic.filter((p) => anggota.some((m) => m.user_id === p))
  const semua = anggota.length > 0 && sah.length === anggota.length
  const tampil = anggota.filter((m) => `${m.nama ?? ''} ${peran(m.role)}`.toLowerCase().includes(cari.trim().toLowerCase()))
  const kirim = async () => {
    if (isi.judul.trim().length < 5) return setError('Isi judul temuan (minimal 5 huruf).')
    const e = cekPenjelasan(isi.instruksi)
    if (e) return setError(`Tindak lanjut yang diminta: ${e}`)
    if (!isi.tenggat || isi.tenggat < todayIso()) return setError('Tenggat tidak boleh sebelum hari ini.')
    if (!sah.length) return setError('Pilih minimal satu PIC.')
    if (sah.length > 3 && !(await konfirmasi({ jenis: 'kirim', judul: `Kirim ke ${sah.length} personil?`, pesan: 'Setiap PIC mendapat email dan wajib mengisi tindak lanjut.', ya: 'Ya, kirim' }))) return
    setBusy(true)
    try {
      await backend.kirimTemuan(id, { ...isi, pic: sah, judul: isi.judul.trim(), instruksi: isi.instruksi.trim() })
      guard.bypass()
      toast(`Temuan dikirim ke ${sah.length} PIC`)
      navigate(`/temuan/${id}`, { replace: true })
    } catch (err) {
      setError(pesan(err))
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
        <Field label="Temuan" htmlFor="tm-judul">
          <Input id="tm-judul" maxLength={200} value={isi.judul} onChange={(e) => set({ judul: e.target.value })} placeholder="Mis. density Biosolar di luar toleransi" />
        </Field>
        <Field label="Rincian (opsional)" htmlFor="tm-detail">
          <Textarea id="tm-detail" rows={2} maxLength={1000} value={isi.detail} onChange={(e) => set({ detail: e.target.value })} />
        </Field>
        <Field label="Tindak lanjut yang diminta" htmlFor="tm-instruksi">
          <Textarea id="tm-instruksi" rows={3} maxLength={1000} value={isi.instruksi} onChange={(e) => set({ instruksi: e.target.value })} placeholder="Mis. ukur ulang density tangki Biosolar dan kirim foto hydrometer" />
        </Field>
        <div className="grid grid-cols-2 gap-space-sm">
          <Field label="Kategori" htmlFor="tm-kat">
            <Select value={isi.kategori} onValueChange={(v) => set({ kategori: v })}>
              <SelectTrigger id="tm-kat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KATEGORI_TEMUAN.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Tenggat" htmlFor="tm-tenggat">
            <Input id="tm-tenggat" type="date" min={todayIso()} max={besok(90)} value={isi.tenggat} onChange={(e) => set({ tenggat: e.target.value })} />
          </Field>
        </div>
      </GlassCard>

      <GlassCard level={2} className="animate-entrance-2 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-body-lg font-bold text-on-surface">PIC tindak lanjut · {sah.length}</h2>
          <button type="button" className="min-h-11 text-body-sm font-semibold text-primary" onClick={() => set({ pic: semua ? [] : anggota.map((m) => m.user_id) })}>
            {semua ? 'Kosongkan' : `Pilih seluruh personil (${anggota.length})`}
          </button>
        </div>
        {anggota.length > 8 && <Input aria-label="Cari personil" placeholder="Cari nama atau jabatan" value={cari} onChange={(e) => setCari(e.target.value)} />}
        <div className="flex flex-col divide-y divide-outline-variant/40">
          {tampil.map((m) => {
            const on = sah.includes(m.user_id)
            return (
              <button key={m.user_id} type="button" role="checkbox" aria-checked={on} onClick={() => set({ pic: on ? sah.filter((x) => x !== m.user_id) : [...sah, m.user_id] })} className="flex min-h-12 items-center gap-space-sm py-1.5 text-left">
                <span aria-hidden="true" className={cn('flex size-6 shrink-0 items-center justify-center rounded-md border-2', on ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant')}>
                  {on && <Check className="size-4" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate text-body-md font-semibold text-on-surface">{m.nama || m.email}</span>
                  <span className="text-body-sm text-on-surface-variant">{peran(m.role)}</span>
                </span>
              </button>
            )
          })}
          {!tampil.length && <span className="py-space-sm text-body-sm text-on-surface-variant">Tidak ada personil yang cocok.</span>}
        </div>
        <span className="text-body-sm text-on-surface-variant">Hanya personil yang punya akun HERMES di SPBU ini.</span>
      </GlassCard>
      <ErrorBox text={error} />
      <BilahAksi>
        <Button size="lg" disabled={busy} onClick={() => void kirim()}>
          {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
          Kirim ke {sah.length || ''} PIC
        </Button>
      </BilahAksi>
      {guard.dialog}
    </div>
  )
}

/** Satu temuan: status tiap PIC, riwayat, form tindak lanjut (PIC) atau verifikasi (ABH/pengawas). */
export function DetailTemuan() {
  const app = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const konfirmasi = useKonfirmasi()
  const { id = '' } = useParams()
  const { recs, error: errMuat, muat } = useSemuaTemuan()
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState<string | null>(null)
  const foto = useFotoList(setError)
  const [busy, setBusy] = useState<JenisAksiTemuan | null>(null)
  if (!app.loaded || !recs) return <Loading />
  const r = recs.find((x) => x.id === id)
  if (!r) return <GlassCard className="p-space-md">{errMuat ?? 'Temuan tidak ditemukan atau bukan untuk Anda.'}</GlassCard>
  const d = r.data
  const uid = idSaya(app)
  const atas = bolehKirimTemuan(app.role)
  const giliran = menungguSaya(d, uid)
  const selesai = picSelesai(d)
  const st = STATUS_TEMUAN[d.status]

  const aksi = async (jenis: JenisAksiTemuan) => {
    const e = cekPenjelasan(catatan, jenis === 'tindak' ? 10 : 5)
    if (e) return setError(e)
    if (jenis === 'tutup' && selesai.size < d.pic.length && !(await konfirmasi({ jenis: 'ubah', judul: 'Tutup sebelum semua PIC selesai?', pesan: `${d.pic.length - selesai.size} PIC belum mengisi tindak lanjut.`, ya: 'Ya, tutup' }))) return
    setBusy(jenis)
    setError(null)
    try {
      const naik: Photo[] = []
      for (const [i, f] of foto.fotos.entries()) naik.push(await app.backend.uploadPhoto(`temuan-${r.id}`, f.blob, `${jenis}-${stempel()}-${i + 1}.jpg`))
      await app.backend.aksiTemuan(r.id, jenis, catatan.trim(), naik)
      for (const f of foto.fotos) foto.hapus(f.id)
      setCatatan('')
      await muat()
      toast(jenis === 'tindak' ? 'Tindak lanjut terkirim' : jenis === 'tutup' ? 'Temuan ditutup' : 'Dikembalikan ke PIC')
    } catch (err) {
      setError(pesan(err))
    } finally {
      setBusy(null)
    }
  }
  const hapus = async () => {
    if (!(await konfirmasi({ jenis: 'hapus', judul: 'Hapus temuan?', pesan: <>Temuan <b>{d.judul}</b> beserta riwayat tindak lanjutnya dihapus.</> }))) return
    try {
      await app.backend.deleteCatatan('temuan', r.id)
      navigate('/temuan', { replace: true })
    } catch (err) {
      setError(pesan(err))
    }
  }
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <Pill tone={st.tone} className="self-start">
          {st.label}
        </Pill>
        <h2 className="text-headline-md font-bold text-on-surface">{d.judul}</h2>
        {d.detail && <p className="text-body-md text-on-surface">{d.detail}</p>}
        <div className="flex flex-col gap-0.5 rounded-md bg-surface-container-low p-space-sm">
          <span className="text-body-sm font-semibold text-on-surface-variant">Tindak lanjut yang diminta</span>
          <span className="whitespace-pre-line text-body-md text-on-surface">{d.instruksi}</span>
        </div>
        <span className="text-body-sm text-on-surface-variant">
          {d.kategori} · <Tenggat d={d} /> · dari {d.riwayat[0]?.nama || '-'} ({peran(d.riwayat[0]?.peran ?? '')})
        </span>
        {d.ke && app.can(d.ke.split('?')[0]) && (
          <Link to={d.ke} className="flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-primary">
            Buka data terkait
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </GlassCard>

      <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
        <h3 className="text-body-lg font-bold text-on-surface">
          PIC · {selesai.size} dari {d.pic.length} selesai
        </h3>
        <ul className="flex flex-col divide-y divide-outline-variant/40">
          {d.pic.map((p) => (
            <li key={p} className="flex min-h-12 items-center gap-space-sm py-1.5">
              <UserRound aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-body-md font-semibold text-on-surface">{d.picNama[p]?.nama ?? '-'}{p === uid ? ' (Anda)' : ''}</span>
                <span className="text-body-sm text-on-surface-variant">{peran(d.picNama[p]?.peran ?? '')}</span>
              </span>
              <Pill tone={selesai.has(p) ? 'success' : 'neutral'}>{selesai.has(p) ? 'Selesai' : 'Belum'}</Pill>
            </li>
          ))}
        </ul>
      </GlassCard>

      {(giliran || (atas && d.status !== 'ditutup')) && (
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          <Field label={giliran ? 'Tindak lanjut yang Anda lakukan' : 'Catatan verifikasi'} htmlFor="tm-catatan">
            <Textarea id="tm-catatan" rows={3} maxLength={1000} value={catatan} onChange={(e) => (setCatatan(e.target.value), setError(null))} />
          </Field>
          <FotoWajib label="Foto bukti" hint="Kondisi setelah ditindaklanjuti." wajib={false} kamera={false} maks={MAKS_FOTO_PETTY} fotos={foto.fotos} busy={foto.busy} disabled={busy !== null} onAdd={(f) => void foto.tambah(f)} onRemove={foto.hapus} />
          <ErrorBox text={error} />
          {giliran && (
            <Button size="lg" disabled={busy !== null || foto.busy} onClick={() => void aksi('tindak')}>
              {busy === 'tindak' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
              Kirim tindak lanjut
            </Button>
          )}
          {atas && (
            <div className="grid grid-cols-2 gap-space-sm">
              <Button variant="glass" size="lg" disabled={busy !== null || foto.busy} onClick={() => void aksi('kembali')}>
                <Undo2 aria-hidden="true" />
                Kembalikan
              </Button>
              <Button size="lg" variant={giliran ? 'glass' : 'primary'} disabled={busy !== null || foto.busy} onClick={() => void aksi('tutup')}>
                <CircleCheck aria-hidden="true" />
                Tutup temuan
              </Button>
            </div>
          )}
        </GlassCard>
      )}

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <h3 className="text-body-lg font-bold text-on-surface">Riwayat</h3>
        <ol className="flex flex-col divide-y divide-outline-variant/40">
          {[...d.riwayat].reverse().map((x, i) => (
            <li key={i} className="flex flex-col gap-1 py-space-sm">
              <span className="text-body-md font-semibold text-on-surface">
                {LABEL_RIWAYAT[x.jenis]} · {x.nama || '-'}
              </span>
              <span className="tabular text-body-sm text-on-surface-variant">
                {peran(x.peran)} · {waktu(x.at)}
              </span>
              <span className="whitespace-pre-line text-body-md text-on-surface">{x.catatan}</span>
              <FotoList fotos={x.foto} alt="Foto bukti tindak lanjut" />
            </li>
          ))}
        </ol>
        {app.role === 'abh' && (
          <Button variant="glass" onClick={() => void hapus()}>
            <Trash2 aria-hidden="true" />
            Hapus temuan
          </Button>
        )}
      </GlassCard>
    </div>
  )
}
