import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarRange, ChevronRight, Copy, FileSpreadsheet, Pencil, Plus, Save, ScanLine, Upload, Users } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Pill } from '@/components/ui/pill'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import type { Member } from '@/lib/backend'
import { roleLabel } from '@/lib/roles'
import { formatBulanTahun, todayIso } from '@/lib/date'
import { bacaTimeshift, cocokkanPersonil, gridXlsx, type Pencocokan } from '@/lib/jadwal-xlsx'
import { bertugas, JABATAN, KODE_MANUAL, kodeInfo, masukShift, personilAktif, personilId, shiftSekarang, type JadwalData, type KodeJadwal } from '@/lib/personil'
import { SHIFTS, type Shift } from '@/lib/shift'
import type { Personil } from '@/lib/sop'
import { useJadwal } from '@/lib/use-jadwal'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
/** Daftar personil & jadwal diatur ABH / pengawas (sama dengan RLS bbm_jadwal). */
const bolehAtur = (role: string) => role === 'abh' || role === 'pengawas'
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const URUTAN: (KodeJadwal | '')[] = ['', ...KODE_MANUAL]

/** Kartu personil yang sedang bertugas pada shift berjalan (dashboard & menu personil). */
export function KartuBertugas({ className }: { className?: string }) {
  const app = useApp()
  const k = shiftSekarang()
  const { jadwal } = useJadwal(k.bulan)
  const orang = bertugas(app.settings, jadwal?.data, k.tanggal, k.shift)
  const s = SHIFTS.find((x) => x.no === k.shift)!
  const urut = [...orang].sort((a, b) => urutJabatan(a.jabatan) - urutJabatan(b.jabatan) || a.nama.localeCompare(b.nama, 'id'))
  return (
    <GlassCard level={2} className={cn('flex flex-col gap-space-sm p-space-md', className)}>
      <div className="flex items-center justify-between gap-space-sm">
        <span className="flex min-w-0 items-center gap-space-xs">
          <span aria-hidden="true" className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-body-md font-bold text-on-surface">Sedang bertugas</span>
            <span className="tabular text-body-sm text-on-surface-variant">
              {s.label} · {s.jam}
              {urut.length ? ` · ${urut.length} orang` : ''}
            </span>
          </span>
        </span>
        <Link to="/personil" className="shrink-0 text-body-sm font-semibold text-primary">
          Jadwal
        </Link>
      </div>
      {jadwal === undefined ? (
        <span className="text-body-sm text-on-surface-variant">Memuat jadwal…</span>
      ) : !urut.length ? (
        <span className="text-body-sm text-on-surface-variant">{jadwal ? 'Tidak ada personil terjadwal pada shift ini.' : 'Jadwal shift bulan ini belum dibuat.'}</span>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {urut.map((p) => (
            <li key={p.id} className="flex min-w-0 items-center gap-2 rounded-md bg-emerald-50 px-2 py-1.5">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                {inisialNama(p.nama)}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-body-sm font-semibold text-emerald-950">{p.nama}</span>
                <span className="truncate text-[12px] text-emerald-800">{p.jabatan}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  )
}

const urutJabatan = (j: string) => (JABATAN.indexOf(j) < 0 ? JABATAN.length : JABATAN.indexOf(j))
const inisialNama = (n: string) =>
  n
    .replace(/[^A-Za-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

/** Operation > Personil & Jadwal Shift: siapa bertugas hari ini per shift, daftar personil. */
export function PersonilMenu() {
  const app = useApp()
  const toast = useToast()
  const hariIni = shiftSekarang()
  const { jadwal } = useJadwal(hariIni.bulan)
  const [ubah, setUbah] = useState<Personil | null>(null)
  // Akun anggota SPBU untuk ditautkan ke personil (absensi hanya untuk diri sendiri).
  const [akun, setAkun] = useState<Member[]>([])
  const atur = bolehAtur(app.role)
  const bukaUbah = !!ubah
  useEffect(() => {
    if (!atur || !bukaUbah || app.backend.mode !== 'supabase') return
    let hidup = true
    app.backend.listMembers().then(
      (m) => hidup && setAkun(m),
      () => undefined,
    )
    return () => {
      hidup = false
    }
  }, [atur, bukaUbah, app.backend])
  if (!app.loaded) return <Loading />
  const semua = app.settings.personil ?? []
  const namaAkun = (id?: string) => {
    const m = akun.find((x) => x.user_id === id)
    return m ? m.nama || m.email : id ? 'akun tertaut' : ''
  }

  const simpan = (p: Personil) => {
    if (!p.nama.trim()) return toast('Isi nama personil.')
    if (p.akunId && semua.some((x) => x.id !== p.id && x.akunId === p.akunId)) return toast('Akun ini sudah ditautkan ke personil lain.')
    const ada = semua.some((x) => x.id === p.id)
    app.updateSettings({ personil: ada ? semua.map((x) => (x.id === p.id ? { ...p, nama: p.nama.trim() } : x)) : [...semua, { ...p, nama: p.nama.trim() }] })
    setUbah(null)
  }

  return (
    <div className="flex flex-col gap-space-md">
      <KartuBertugas className="animate-entrance-1" />

      <section aria-labelledby="ps-hari" className="animate-entrance-2 flex flex-col gap-space-sm">
        <SectionHeader id="ps-hari" title="Jadwal hari ini" />
        <div className="grid gap-space-sm md:grid-cols-3">
          {SHIFTS.map((s) => {
            const orang = bertugas(app.settings, jadwal?.data, hariIni.tanggal, s.no)
            const kini = s.no === hariIni.shift
            return (
              <GlassCard key={s.no} level={2} className={cn('flex flex-col gap-space-xs p-space-md', kini && 'ring-2 ring-emerald-500')}>
                <div className="flex items-center justify-between">
                  <span className="text-body-md font-bold text-on-surface">{s.label}</span>
                  {kini ? <Pill tone="success">Sedang bertugas</Pill> : <span className="tabular text-body-sm text-on-surface-variant">{s.jam}</span>}
                </div>
                {orang.length ? (
                  orang.map((p) => (
                    <span key={p.id} className="text-body-sm text-on-surface">
                      {p.nama} <span className="text-on-surface-variant">· {p.jabatan}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-body-sm text-on-surface-variant">Belum dijadwalkan</span>
                )}
              </GlassCard>
            )
          })}
        </div>
      </section>

      <Link to="/personil/jadwal" className={cn(buttonVariants({ variant: 'glass', size: 'lg' }), 'justify-between')}>
        <span className="flex items-center gap-space-xs">
          <CalendarRange aria-hidden="true" />
          Jadwal shift bulanan
        </span>
        <ChevronRight aria-hidden="true" />
      </Link>
      <Link to="/absen" className={cn(buttonVariants({ variant: 'glass', size: 'lg' }), 'justify-between')}>
        <span className="flex items-center gap-space-xs">
          <ScanLine aria-hidden="true" />
          Absensi personil (QR & GPS)
        </span>
        <ChevronRight aria-hidden="true" />
      </Link>

      <section aria-labelledby="ps-daftar" className="flex flex-col gap-space-sm">
        <SectionHeader id="ps-daftar" title={`Daftar personil (${personilAktif(app.settings).length} aktif)`} />
        {atur && (
          <Button variant="soft" className="self-start" onClick={() => setUbah({ id: personilId(), nama: '', jabatan: 'Operator', hp: '', aktif: true })}>
            <Plus aria-hidden="true" />
            Tambah personil
          </Button>
        )}
        {!semua.length ? (
          <GlassCard level={1} className="p-space-md text-center text-body-sm text-on-surface-variant">
            Belum ada personil. {atur ? 'Tambahkan operator, kasir, kepala shift, security, dan cleaning service SPBU.' : 'Diisi oleh pengawas / ABH.'}
          </GlassCard>
        ) : (
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
            {[...semua]
              .sort((a, b) => Number(b.aktif) - Number(a.aktif) || JABATAN.indexOf(a.jabatan) - JABATAN.indexOf(b.jabatan) || a.nama.localeCompare(b.nama))
              .map((p) => (
                <div key={p.id} className={cn('flex items-center gap-space-sm px-space-md py-space-sm', !p.aktif && 'opacity-60')}>
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Users className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-md font-semibold text-on-surface">{p.nama}</span>
                    <span className="truncate text-body-sm text-on-surface-variant">
                      {p.jabatan}
                      {p.hp ? ` · ${p.hp}` : ''}
                      {p.akunId ? ` · ${namaAkun(p.akunId)}` : ''}
                      {!p.aktif ? ' · tidak aktif' : ''}
                    </span>
                  </span>
                  {atur && (
                    <Button variant="ghost" size="icon" aria-label={`Ubah ${p.nama}`} onClick={() => setUbah(p)}>
                      <Pencil aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
          </GlassCard>
        )}
      </section>

      <Sheet open={!!ubah} onOpenChange={(o) => !o && setUbah(null)} title={ubah && semua.some((x) => x.id === ubah.id) ? 'Ubah personil' : 'Tambah personil'}>
        {ubah && (
          <div className="flex flex-col gap-space-md">
            <Field label="Nama" htmlFor="ps-nama">
              <Input id="ps-nama" autoComplete="off" value={ubah.nama} onChange={(e) => setUbah({ ...ubah, nama: e.target.value })} />
            </Field>
            <Field label="Jabatan" htmlFor="ps-jabatan">
              <Select value={ubah.jabatan} onValueChange={(v) => setUbah({ ...ubah, jabatan: v })}>
                <SelectTrigger id="ps-jabatan">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {JABATAN.map((j) => (
                    <SelectItem key={j} value={j}>
                      {j}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="No. HP (opsional)" htmlFor="ps-hp">
              <Input id="ps-hp" inputMode="tel" autoComplete="off" value={ubah.hp} onChange={(e) => setUbah({ ...ubah, hp: e.target.value })} />
            </Field>
            {app.backend.mode === 'supabase' && (
              <Field label="Akun HERMES (untuk absensi)" htmlFor="ps-akun" hint="Personil hanya dapat absen dari akunnya sendiri. Tanpa akun, absen dilakukan pengawas.">
                <Select value={ubah.akunId ?? 'tanpa'} onValueChange={(v) => setUbah({ ...ubah, akunId: v === 'tanpa' ? undefined : v })}>
                  <SelectTrigger id="ps-akun">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tanpa">Tanpa akun</SelectItem>
                    {akun.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.nama || m.email} · {roleLabel(m.role)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <label className="flex items-center gap-space-sm text-body-md text-on-surface">
              <input type="checkbox" className="size-5 accent-primary" checked={ubah.aktif} onChange={(e) => setUbah({ ...ubah, aktif: e.target.checked })} />
              Masih bertugas di SPBU ini
            </label>
            <Button size="lg" onClick={() => simpan(ubah)}>
              <Save aria-hidden="true" />
              Simpan personil
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}

/** Pratinjau unggahan file Timeshift sebelum disimpan. */
interface Unggahan {
  file: string
  bulan: string
  hasil: Pencocokan[]
  personil: Personil[]
  data: JadwalData
  tidakDikenal: string[]
}

/** Personil > Jadwal shift bulanan: unggah file Timeshift (.xlsx) per bulan; grid personil × tanggal, sel dapat diubah manual. */
export function JadwalShift() {
  const app = useApp()
  const toast = useToast()
  const [bulan, setBulan] = useState(todayIso().slice(0, 7))
  const { jadwal, error, muat } = useJadwal(bulan)
  const [edit, setEdit] = useState<{ bulan: string; roster: JadwalData['roster'] } | null>(null)
  const [unggah, setUnggah] = useState<Unggahan | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const nHari = new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0).getDate()
  const hari = useMemo(() => Array.from({ length: nHari }, (_, i) => i + 1), [nHari])
  if (!app.loaded || jadwal === undefined) return <Loading />
  const atur = bolehAtur(app.role)
  const roster = edit?.bulan === bulan ? edit.roster : (jadwal?.data.roster ?? {})
  const defs = jadwal?.data.kode
  const orang = (app.settings.personil ?? []).filter((p) => p.aktif || Object.keys(roster[p.id] ?? {}).length)
  const dipakai = [...new Set(Object.values(roster).flatMap((r) => Object.values(r)))].sort((a, b) => (kodeInfo(a, defs)?.kerja === kodeInfo(b, defs)?.kerja ? a.localeCompare(b) : kodeInfo(a, defs)?.kerja ? -1 : 1))
  const bacaFile = async (f: File) => {
    setErr(null)
    try {
      const h = bacaTimeshift(await gridXlsx(await f.arrayBuffer()))
      const c = cocokkanPersonil(h, app.settings.personil ?? [])
      setUnggah({ file: f.name, bulan: h.bulan, hasil: c.hasil, personil: c.personil, data: c.data, tidakDikenal: h.tidakDikenal })
    } catch (e) {
      setErr(`File tidak dapat dibaca: ${pesan(e)}`)
    }
  }
  const simpanUnggahan = async (u: Unggahan) => {
    setBusy(true)
    setErr(null)
    try {
      const lama = (await app.backend.listCatatan<JadwalData>('jadwal', `${u.bulan}-01`, `${u.bulan}-01`)).find((r) => r.id === u.bulan)
      await app.updateSettings({ personil: u.personil })
      await app.backend.saveCatatan<JadwalData>('jadwal', {
        id: u.bulan,
        tanggal: `${u.bulan}-01`,
        shift: 0,
        data: { ...u.data, sumber: { file: u.file, diunggah: Date.now() } },
        createdAt: lama?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        createdBy: lama?.createdBy ?? app.session.user?.id ?? null,
      })
      setUnggah(null)
      setEdit(null)
      if (u.bulan === bulan) await muat()
      else setBulan(u.bulan)
      toast(`Jadwal ${formatBulanTahun(new Date(`${u.bulan}-01T00:00:00`))} tersimpan`)
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }
  const hariIni = todayIso()
  const setSel = (pid: string, d: number) => {
    if (!atur) return
    const kini = roster[pid]?.[d] ?? ''
    const i = URUTAN.indexOf(kini)
    const next = URUTAN[i < 0 ? 1 : (i + 1) % URUTAN.length]
    const baris = { ...(roster[pid] ?? {}) }
    if (next) baris[d] = next
    else delete baris[d]
    setEdit({ bulan, roster: { ...roster, [pid]: baris } })
  }
  // Salin pola 7 hari pertama ke seluruh bulan (rotasi mingguan).
  const ulangPola = () => {
    const r: JadwalData['roster'] = {}
    for (const p of orang) {
      const pola = roster[p.id] ?? {}
      r[p.id] = {}
      for (const d of hari) {
        const k = pola[((d - 1) % 7) + 1]
        if (k) r[p.id][d] = k
      }
    }
    setEdit({ bulan, roster: r })
  }
  const simpan = async () => {
    setBusy(true)
    setErr(null)
    try {
      await app.backend.saveCatatan<JadwalData>('jadwal', {
        id: bulan,
        tanggal: `${bulan}-01`,
        shift: 0,
        data: { ...jadwal?.data, roster },
        createdAt: jadwal?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        createdBy: jadwal?.createdBy ?? app.session.user?.id ?? null,
      })
      setEdit(null)
      await muat()
      toast('Jadwal shift tersimpan')
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }
  const jumlah = (d: number, s: Shift) => orang.filter((p) => masukShift(roster[p.id]?.[d], s, defs)).length

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <Field label="Bulan" htmlFor="js-bulan">
          <Input id="js-bulan" type="month" value={bulan} onChange={(e) => e.target.value && (setBulan(e.target.value), setEdit(null))} />
        </Field>
        {atur && (
          <label className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'cursor-pointer')}>
            <Upload aria-hidden="true" />
            Unggah jadwal (Excel Timeshift)
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void bacaFile(f)
              }}
            />
          </label>
        )}
        {jadwal?.data.sumber && (
          <span className="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
            <FileSpreadsheet aria-hidden="true" className="size-4" />
            Dari file {jadwal.data.sumber.file} · diunggah {new Date(jadwal.data.sumber.diunggah).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
        )}
        {dipakai.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {dipakai.map((k) => {
              const info = kodeInfo(k, defs)!
              return (
                <span key={k} className={cn('rounded-full px-2.5 py-1 text-[12px] font-semibold', info.kelas)}>
                  {info.label}
                </span>
              )
            })}
          </div>
        )}
        <span className="text-body-sm text-on-surface-variant">
          {atur ? 'Unggah file jadwal bulanan format Timeshift. Sel dapat diubah dengan diketuk: I → II → III → N1 → O (libur) → C (cuti) → S (sakit/izin) → kosong, lalu simpan.' : 'Jadwal diatur pengawas / ABH.'} {formatBulanTahun(new Date(`${bulan}-01T00:00:00`))}.
        </span>
        <ErrorBox text={error ?? err} />
      </GlassCard>

      {!orang.length ? (
        <GlassCard level={1} className="p-space-md text-center text-body-sm text-on-surface-variant">
          Belum ada personil aktif. Unggah file jadwal atau tambahkan di <Link to="/personil" className="font-semibold text-primary">Daftar personil</Link>.
        </GlassCard>
      ) : (
        <GlassCard level={2} className="overflow-x-auto p-0">
          <table className="border-separate border-spacing-0 text-body-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-36 bg-surface-container-lowest px-space-sm py-space-xs text-left text-tag uppercase text-on-surface-variant">Personil</th>
                {hari.map((d) => {
                  const iso = `${bulan}-${String(d).padStart(2, '0')}`
                  const w = new Date(`${iso}T00:00:00`).getDay()
                  return (
                    <th key={d} className={cn('min-w-9 px-0.5 py-space-xs text-center font-semibold', w === 0 ? 'text-error' : 'text-on-surface-variant', iso === hariIni && 'bg-primary/10')}>
                      <span className="block text-xs font-normal">{HARI[w]}</span>
                      {d}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {orang.map((p) => (
                <tr key={p.id}>
                  <td className="sticky left-0 z-10 border-t border-outline-variant/40 bg-surface-container-lowest px-space-sm py-1">
                    <span className="block max-w-40 truncate font-semibold text-on-surface">{p.nama}</span>
                    <span className="block text-xs text-on-surface-variant">{p.jabatan}</span>
                  </td>
                  {hari.map((d) => {
                    const k = roster[p.id]?.[d]
                    const info = kodeInfo(k, defs)
                    return (
                      <td key={d} className="border-t border-outline-variant/40 p-0.5 text-center">
                        <button
                          type="button"
                          disabled={!atur}
                          aria-label={`${p.nama} tanggal ${d}: ${info?.label ?? 'kosong'}`}
                          onClick={() => setSel(p.id, d)}
                          className={cn('tabular h-8 w-9 rounded text-[11px] font-bold', info?.kelas ?? 'bg-surface-container-low text-on-surface-variant/40')}
                        >
                          {k ?? '·'}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
              {SHIFTS.map((s) => (
                <tr key={s.no}>
                  <td className="sticky left-0 z-10 border-t border-outline-variant/40 bg-surface-container-lowest px-space-sm py-1 text-xs font-semibold uppercase text-on-surface-variant">Jumlah {s.label}</td>
                  {hari.map((d) => (
                    <td key={d} className={cn('tabular border-t border-outline-variant/40 text-center text-[12px]', jumlah(d, s.no) ? 'text-on-surface' : 'text-error')}>
                      {jumlah(d, s.no)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      {atur && orang.length > 0 && (
        <div className="flex flex-wrap gap-space-sm">
          <Button variant="glass" onClick={ulangPola}>
            <Copy aria-hidden="true" />
            Ulangi pola 7 hari pertama
          </Button>
          <Button disabled={busy || !edit} onClick={() => void simpan()}>
            <Save aria-hidden="true" />
            Simpan jadwal
          </Button>
        </div>
      )}
      <Sheet open={!!unggah} onOpenChange={(o) => !o && setUnggah(null)} title="Pratinjau jadwal dari Excel">
        {unggah && (
          <div className="flex flex-col gap-space-md">
            <div className="flex flex-col gap-0.5 text-body-sm text-on-surface-variant">
              <span className="text-body-md font-bold text-on-surface">{formatBulanTahun(new Date(`${unggah.bulan}-01T00:00:00`))}</span>
              <span>{unggah.file}</span>
              <span>
                {unggah.hasil.length} personil · {unggah.hasil.filter((x) => !x.baru).length} cocok dengan daftar personil · {unggah.hasil.filter((x) => x.baru).length} personil baru akan ditambahkan
              </span>
            </div>
            {unggah.tidakDikenal.length > 0 && (
              <ErrorBox text={`Kode tanpa keterangan jam: ${unggah.tidakDikenal.join(', ')}. Sel dengan kode ini tidak dihitung bertugas dan tidak dipakai untuk keterlambatan.`} />
            )}
            {unggah.bulan === bulan && jadwal && <ErrorBox text="Jadwal bulan ini sudah ada dan akan diganti dengan isi file." />}
            <GlassCard level={1} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
              {unggah.hasil.map((x) => {
                const n = Object.values(x.baris.kode).filter((k) => kodeInfo(k, unggah.data.kode)?.kerja).length
                return (
                  <div key={x.personil.id} className="flex items-center gap-space-sm px-space-sm py-1.5 text-body-sm">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold text-on-surface">{x.baris.nama}</span>
                      <span className="truncate text-xs text-on-surface-variant">
                        {x.baris.nik || 'tanpa ID'} · {x.baru ? `ditambahkan sebagai ${x.personil.jabatan}` : x.personil.jabatan} · {n} hari kerja
                      </span>
                    </span>
                    {x.baru ? <Pill tone="info">Baru</Pill> : <Pill tone="success">Cocok</Pill>}
                  </div>
                )
              })}
            </GlassCard>
            <Button size="lg" disabled={busy} onClick={() => void simpanUnggahan(unggah)}>
              <Save aria-hidden="true" />
              Simpan jadwal {formatBulanTahun(new Date(`${unggah.bulan}-01T00:00:00`))}
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
