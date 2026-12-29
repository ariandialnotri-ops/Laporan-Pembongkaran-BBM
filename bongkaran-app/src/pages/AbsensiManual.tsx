import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LoaderCircle, Save } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { bolehAbsenkanLain, idAbsen, isoJam, jamDari, ketepatanMasuk, labelKetepatan, type AbsenData } from '@/lib/absen'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { defKode, kodeInfo, personilAktif } from '@/lib/personil'
import { useCatatan } from '@/lib/use-catatan'
import { useJadwal } from '@/lib/use-jadwal'
import { cn } from '@/lib/utils'

const JADWAL = [
  ['I', 'Shift 1'],
  ['II', 'Shift 2'],
  ['III', 'Shift 3'],
  ['MS2', 'Middle'],
  ['N1', 'Normal'],
]
const ALASAN = ['HP rusak / habis baterai', 'GPS tidak terbaca', 'Lupa absen']

/** Operation > Absensi > Isi manual (ABH/pengawas): absen tanpa GPS dengan alasan, atau melengkapi jam keluar. */
export function AbsensiManual() {
  const app = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const [tanggal, setTanggal] = useState(() => todayIso())
  const [pid, setPid] = useState('')
  const [kodePilih, setKodePilih] = useState<string | null>(null)
  const [masuk, setMasuk] = useState('')
  const [keluar, setKeluar] = useState('')
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { recs, error: errMuat } = useCatatan<AbsenData>('absen', tanggal, tanggal)
  const { jadwal } = useJadwal(tanggal.slice(0, 7))
  if (!app.loaded) return <Loading />
  if (!bolehAbsenkanLain(app.role)) return <ErrorBox text="Hanya ABH atau pengawas yang dapat mengisi absen manual." />

  const defs = jadwal?.data.kode
  const personil = personilAktif(app.settings)
  const p = personil.find((x) => x.id === pid)
  const lama = p ? recs?.find((r) => r.id === idAbsen(tanggal, p.id)) : undefined
  const lengkap = !!lama?.data.keluar
  const terjadwal = p ? jadwal?.data.roster[p.id]?.[String(Number(tanggal.slice(8)))] : undefined
  const kode = kodePilih ?? (kodeInfo(terjadwal, defs)?.kerja ? terjadwal! : '')
  // Kode jadwal di luar pilihan umum (mis. LS1 security) tetap ditawarkan bila itu jadwalnya.
  const pilihan = terjadwal && kodeInfo(terjadwal, defs)?.kerja && !JADWAL.some(([k]) => k === terjadwal) ? [[terjadwal, terjadwal], ...JADWAL] : JADWAL
  const masukIso = lama ? lama.data.masuk.at : masuk ? isoJam(tanggal, masuk) : null
  const keluarIso = keluar && masukIso ? isoJam(tanggal, keluar, masukIso) : null
  const tepat = p && masukIso && !lama ? ketepatanMasuk({ personilId: p.id, nama: p.nama, jabatan: p.jabatan, masuk: { at: masukIso, oleh: null, olehNama: '' }, istirahat: [], kode: kode || undefined }, undefined, tanggal, defs) : null

  const ganti = (f: () => void) => {
    f()
    setError(null)
    setKodePilih(null)
    setMasuk('')
    setKeluar('')
  }
  const simpan = async () => {
    if (!p) return setError('Pilih nama personil.')
    if (!lama && !kode) return setError('Pilih jadwal shift.')
    if (!lama && !masuk) return setError('Isi jam masuk.')
    if (lama && !keluar) return setError('Isi jam keluar.')
    if (alasan.trim().length < 5) return setError('Isi alasan absen manual (minimal 5 huruf).')
    setBusy(true)
    setError(null)
    try {
      await app.backend.absenManual({ personilId: p.id, tanggal, masuk: lama ? null : masukIso, keluar: keluarIso, kode: lama ? undefined : kode, alasan: alasan.trim() })
      toast(`Absen manual ${p.nama} tersimpan`)
      navigate('/absen')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
      <span className="text-body-sm text-on-surface-variant">Untuk personil yang tidak bisa absen lewat GPS. Catatan ditandai manual beserta alasan dan nama pengisi.</span>
      <Field label="Tanggal" htmlFor="am-tgl">
        <Input id="am-tgl" type="date" max={todayIso()} value={tanggal} onChange={(e) => e.target.value && ganti(() => setTanggal(e.target.value))} />
      </Field>
      <Field label="Nama personil" htmlFor="am-nama">
        <Select value={pid} onValueChange={(v) => ganti(() => setPid(v))}>
          <SelectTrigger id="am-nama">
            <SelectValue placeholder="Pilih personil" />
          </SelectTrigger>
          <SelectContent>
            {personil.map((x) => (
              <SelectItem key={x.id} value={x.id}>
                {x.nama} · {x.jabatan}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {lama && (
        <div className={cn('rounded-md p-space-sm text-body-sm', lengkap ? 'bg-surface-container-low text-on-surface' : 'bg-amber-50 text-amber-900')}>
          {lengkap
            ? `Absensi ${formatTanggalIso(tanggal)} sudah lengkap: masuk ${jamDari(lama.data.masuk.at)}, keluar ${jamDari(lama.data.keluar?.at)}. Bila salah, hapus dulu di Rekap absensi.`
            : `Sudah absen masuk ${jamDari(lama.data.masuk.at)}. Jam masuk tidak diubah, cukup isi jam keluar.`}
        </div>
      )}

      {!lengkap && (
        <>
          {!lama && (
            <div role="group" aria-label="Jadwal shift" className="flex flex-col gap-space-xs">
              <span className="text-tag uppercase text-on-surface-variant">Jadwal shift</span>
              <div className="grid grid-cols-3 gap-space-xs">
                {pilihan.map(([k, nama]) => {
                  const d = defKode(k, defs)
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={kode === k}
                      onClick={() => setKodePilih(k)}
                      className={cn('flex min-h-14 flex-col items-center justify-center rounded-md border-2 p-1 text-center', kode === k ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant/60 text-on-surface')}
                    >
                      <b className="text-body-md">{nama}</b>
                      <span className="tabular text-xs text-on-surface-variant">
                        {d?.mulai}–{d?.selesai}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-space-sm">
            {!lama && (
              <Field label="Jam masuk" htmlFor="am-masuk">
                <Input id="am-masuk" type="time" value={masuk} onChange={(e) => setMasuk(e.target.value)} />
              </Field>
            )}
            <Field label={lama ? 'Jam keluar' : 'Jam keluar'} htmlFor="am-keluar">
              <Input id="am-keluar" type="time" value={keluar} onChange={(e) => setKeluar(e.target.value)} />
            </Field>
          </div>
          {(tepat || (keluarIso && todayIso(new Date(keluarIso)) !== tanggal)) && (
            <span className="text-body-sm text-on-surface-variant">
              {[tepat && `Ketepatan: ${labelKetepatan(tepat)}`, keluarIso && todayIso(new Date(keluarIso)) !== tanggal && `keluar ${formatTanggalIso(todayIso(new Date(keluarIso)))}`].filter(Boolean).join(' · ')}
            </span>
          )}
          {!lama && <span className="text-body-sm text-on-surface-variant">Jam keluar boleh dikosongkan bila personil masih bekerja.</span>}
          <Field label="Alasan" htmlFor="am-alasan">
            <Textarea id="am-alasan" rows={2} maxLength={300} value={alasan} onChange={(e) => (setAlasan(e.target.value), setError(null))} placeholder="Mis. HP rusak, masuk disaksikan kepala shift" />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {ALASAN.map((x) => (
              <button key={x} type="button" onClick={() => (setAlasan(x), setError(null))} className={cn('min-h-10 rounded-full border px-3 text-body-sm font-semibold', alasan === x ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant text-on-surface-variant')}>
                {x}
              </button>
            ))}
          </div>
          <ErrorBox text={error ?? errMuat} />
          <Button size="lg" disabled={busy || !recs} onClick={() => void simpan()}>
            {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
            Simpan absen manual
          </Button>
        </>
      )}
    </GlassCard>
  )
}
