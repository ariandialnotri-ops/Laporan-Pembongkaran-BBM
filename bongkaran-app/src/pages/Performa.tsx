import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, TrendingUp } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { jamDari, KATEGORI_MASUK, labelMenit, URUT_KATEGORI, type AbsenData } from '@/lib/absen'
import { useApp } from '@/lib/app-state'
import { todayIso } from '@/lib/date'
import { hitungPerforma, type HariAbsen, type Performa, type SumberPerforma } from '@/lib/performa'
import { JABATAN } from '@/lib/personil'
import { useJadwal } from '@/lib/use-jadwal'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const labelBulan = (b: string) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const akhirBulan = (b: string) => todayIso(new Date(Number(b.slice(0, 4)), Number(b.slice(5, 7)), 0))
const inisial = (n: string) =>
  n
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'
const urutJabatan = (j: string) => (JABATAN.indexOf(j) < 0 ? JABATAN.length : JABATAN.indexOf(j))

type Data = Omit<SumberPerforma, 'bulan' | 'sampai' | 'jadwal'>

/** Muat semua data bulan terpilih yang dipakai perhitungan performance. */
function useDataBulan(bulan: string) {
  const app = useApp()
  const kunci = `${app.spbuId}|${bulan}`
  const [hasil, setHasil] = useState<{ kunci: string; data: Data | null; error: string | null } | null>(null)
  useEffect(() => {
    let batal = false
    const b = app.backend
    const dari = `${bulan}-01`
    const sampai = akhirBulan(bulan)
    Promise.all([
      b.listCatatan<AbsenData>('absen', dari, sampai),
      b.listDaily(dari),
      b.listGts(dari, sampai),
      b.listAir(dari, sampai),
      b.listOps(dari, sampai),
      b.listPetty(dari, sampai),
      b.listCatatan<unknown>('totalizer', dari, sampai),
      b.listCatatan<unknown>('closing', dari, sampai),
      b.listCatatan<unknown>('grounding', dari, sampai),
    ]).then(
      ([absen, daily, gts, air, ops, petty, totalizer, closing, grounding]) =>
        !batal && setHasil({ kunci, error: null, data: { absen, daily, gts, air, ops, petty, totalizer, closing, grounding, reports: app.reports } }),
      (e) => !batal && setHasil({ kunci, data: null, error: pesan(e) }),
    )
    return () => {
      batal = true
    }
  }, [app.backend, app.reports, bulan, kunci])
  return hasil?.kunci === kunci ? hasil : null
}

/**
 * Dashboard performance personil. ABH melihat semua personil SPBU; peran lain hanya performance dirinya
 * sendiri (personil yang ditautkan ke akunnya).
 */
export default function PerformaPage() {
  const app = useApp()
  const [bulan, setBulan] = useState(() => todayIso().slice(0, 7))
  const { jadwal } = useJadwal(bulan)
  const muat = useDataBulan(bulan)
  const [pilih, setPilih] = useState<string | null>(null)
  const abh = app.role === 'abh'
  const uid = app.session.user?.id ?? null

  const semua = useMemo(() => {
    if (!muat?.data || jadwal === undefined) return null
    const hariIni = todayIso()
    const sampai = bulan === hariIni.slice(0, 7) ? hariIni : akhirBulan(bulan)
    const sumber: SumberPerforma = { ...muat.data, bulan, sampai, jadwal: jadwal?.data }
    const daftar = (app.settings.personil ?? []).filter((p) => p.aktif && (abh || (!!uid && p.akunId === uid)))
    return daftar.map((p) => hitungPerforma(p, sumber)).sort((a, b) => urutJabatan(a.p.jabatan) - urutJabatan(b.p.jabatan) || a.p.nama.localeCompare(b.p.nama, 'id'))
  }, [muat, jadwal, bulan, app.settings.personil, abh, uid])

  if (!app.loaded) return <Loading />
  const dipilih = semua?.find((x) => x.p.id === pilih) ?? null
  const masaDepan = bulan > todayIso().slice(0, 7)

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-start gap-space-sm">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
            <TrendingUp className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-tag uppercase text-primary">Operation · Personil</span>
            <span className="text-headline-md font-bold text-on-surface">{abh ? 'Performance Personil' : 'Performance Saya'}</span>
            <span className="text-body-sm text-on-surface-variant">{abh ? `Semua personil ${app.spbu?.nama ?? 'SPBU'}` : 'Hanya Anda dan ABH yang dapat melihat halaman ini'}</span>
          </span>
        </div>
        <Field label="Bulan" htmlFor="performa-bulan">
          <Input id="performa-bulan" type="month" value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
        </Field>
        <ErrorBox text={muat?.error ?? null} />
      </GlassCard>

      {masaDepan ? (
        <GlassCard level={2} className="p-space-md text-body-sm text-on-surface-variant">
          {labelBulan(bulan)} belum berjalan.
        </GlassCard>
      ) : !semua ? (
        muat?.error ? null : <Loading />
      ) : !semua.length ? (
        <GlassCard level={2} className="p-space-md text-body-sm text-on-surface-variant">
          {abh ? 'Belum ada personil aktif.' : 'Akun Anda belum ditautkan ke data personil. Minta pengawas menautkan akun Anda di menu Personil & Jadwal Shift.'}
        </GlassCard>
      ) : abh ? (
        <section aria-labelledby="performa-daftar" className="animate-entrance-2 flex flex-col gap-space-sm">
          <SectionHeader
            id="performa-daftar"
            title={`${labelBulan(bulan)} · ${semua.length} personil`}
            action={
              <InfoPop judul="Performa personil">
                <p><b>Kehadiran</b> = hari terjadwal yang ada absen masuk.</p>
                <p><b>Input</b> = data yang dibuat dari akun personil.</p>
                <p><b>Kategori masuk</b>: Excellent ≥ 15 mnt sebelum shift (ikut briefing) · Good 5–14 · Cukup 0–4 · Late lewat jam shift. Security: 06:00 / 18:00.</p>
              </InfoPop>
            }
          />
          <RingkasTim data={semua} />
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
            {semua.map((x) => (
              <BarisPersonil key={x.p.id} x={x} onClick={() => setPilih(x.p.id)} />
            ))}
          </GlassCard>
        </section>
      ) : (
        <div className="animate-entrance-2 flex flex-col gap-space-md">
          {semua.map((x) => (
            <Detail key={x.p.id} x={x} bulan={bulan} />
          ))}
        </div>
      )}

      <Sheet open={!!dipilih} onOpenChange={(o) => !o && setPilih(null)} title={dipilih?.p.nama ?? ''} description={dipilih ? `${dipilih.p.jabatan} · ${labelBulan(bulan)}` : undefined}>
        {dipilih && <Detail x={dipilih} bulan={bulan} ringkas />}
      </Sheet>
    </div>
  )
}

const nadaPersen = (v: number | null) => (v === null ? 'bg-slate-300' : v >= 95 ? 'bg-emerald-500' : v >= 80 ? 'bg-amber-500' : 'bg-red-500')
const teksPersen = (v: number | null) => (v === null ? '-' : `${v}%`)

function Avatar({ nama, className }: { nama: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-body-sm font-bold text-primary', className)}>
      {inisial(nama)}
    </span>
  )
}

function Batang({ v }: { v: number | null }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
      <span className={cn('block h-full rounded-full', nadaPersen(v))} style={{ width: `${Math.min(100, v ?? 0)}%` }} />
    </span>
  )
}

function RingkasTim({ data }: { data: Performa[] }) {
  const terjadwal = data.reduce((n, x) => n + x.terjadwal, 0)
  const hadir = data.reduce((n, x) => n + x.hadirTerjadwal, 0)
  const absen = data.reduce((n, x) => n + x.hadir, 0)
  const telat = data.reduce((n, x) => n + x.terlambat, 0)
  const excellent = data.reduce((n, x) => n + x.kategori.excellent, 0)
  const input = data.reduce((n, x) => n + x.totalInput, 0)
  const ditautkan = data.filter((x) => x.aktivitas).length
  const istirahat = data.reduce((n, x) => n + x.istirahatTotal, 0)
  return (
    <div className="grid grid-cols-2 gap-space-sm sm:grid-cols-3">
      <Ubin label="Kehadiran tim" nilai={teksPersen(terjadwal ? Math.round((hadir / terjadwal) * 100) : null)} sub={`${hadir} dari ${terjadwal} hari terjadwal`} />
      <Ubin label="Tepat waktu" nilai={teksPersen(absen ? Math.round(((absen - telat) / absen) * 100) : null)} sub={`${excellent} Excellent · ${telat} Late`} />
      <Ubin label="Total input" nilai={String(input)} sub="data dibuat personil" />
      <Ubin label="Akun ditautkan" nilai={`${ditautkan}/${data.length}`} sub="personil punya akun" />
      <Ubin label="Rata istirahat" nilai={absen ? labelMenit(Math.round(istirahat / absen)) : '-'} sub="per personil per hari hadir" />
      <Ubin label="Total istirahat tim" nilai={labelMenit(istirahat)} sub={`${data.reduce((n, x) => n + x.istirahatKali, 0)} kali istirahat`} />
    </div>
  )
}

function Ubin({ label, nilai, sub }: { label: string; nilai: string; sub?: string }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-0.5 p-space-sm">
      <span className="text-body-sm text-on-surface-variant">{label}</span>
      <span className="tabular text-headline-md font-bold text-on-surface">{nilai}</span>
      {sub && <span className="text-body-sm text-on-surface-variant">{sub}</span>}
    </GlassCard>
  )
}

function BarisPersonil({ x, onClick }: { x: Performa; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-space-sm px-space-md py-space-sm text-left active:bg-surface-container-low">
      <Avatar nama={x.p.nama} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-body-md font-semibold text-on-surface">{x.p.nama}</span>
          <span className="tabular shrink-0 text-body-md font-bold text-on-surface">{teksPersen(x.kehadiran)}</span>
        </span>
        <Batang v={x.kehadiran} />
        <span className="tabular truncate text-body-sm text-on-surface-variant">
          {x.p.jabatan} · hadir {x.hadirTerjadwal}/{x.terjadwal} · late {x.terlambat} · input {x.aktivitas ? x.totalInput : '-'}
        </span>
        <span className="tabular truncate text-body-sm text-on-surface-variant">
          Istirahat {x.rataIstirahat === null ? '-' : `rata ${labelMenit(x.rataIstirahat)}/hari`} · total {labelMenit(x.istirahatTotal)} · {x.istirahatKali} kali
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />
    </button>
  )
}

function Detail({ x, bulan, ringkas }: { x: Performa; bulan: string; ringkas?: boolean }) {
  const aktif = (x.aktivitas ?? []).filter((a) => a.n > 0).sort((a, b) => b.n - a.n)
  const maks = Math.max(1, ...aktif.map((a) => a.n))
  return (
    <div className="flex flex-col gap-space-md">
      {!ringkas && (
        <GlassCard level={2} className="flex items-center gap-space-sm p-space-md">
          <Avatar nama={x.p.nama} className="size-12" />
          <span className="flex min-w-0 flex-col">
            <b className="truncate text-body-lg text-on-surface">{x.p.nama}</b>
            <span className="text-body-sm text-on-surface-variant">
              {x.p.jabatan} · {labelBulan(bulan)}
            </span>
          </span>
        </GlassCard>
      )}
      <div className="grid grid-cols-2 gap-space-sm">
        <Ubin label="Kehadiran" nilai={teksPersen(x.kehadiran)} sub={`${x.hadirTerjadwal} dari ${x.terjadwal} hari terjadwal`} />
        <Ubin label="Tepat waktu" nilai={teksPersen(x.tepatWaktu)} sub={x.terlambat ? `${x.terlambat} kali late, total ${labelMenit(x.menitTelat)}` : 'tidak pernah late'} />
        <Ubin label="Rata-rata jam kerja" nilai={x.rataKerja === null ? '-' : labelMenit(x.rataKerja)} sub="per hari, di luar istirahat" />
        <Ubin label="Input data" nilai={x.aktivitas ? String(x.totalInput) : '-'} sub={x.aktivitas ? 'dibuat dari akun ini' : 'akun belum ditautkan'} />
      </div>
      <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
        <span className="text-body-sm font-semibold text-on-surface-variant uppercase">Ketepatan absen masuk</span>
        <div className="grid grid-cols-4 gap-1.5">
          {URUT_KATEGORI.map((k) => (
            <span key={k} className={cn('flex flex-col items-center rounded-md px-1 py-1.5', KATEGORI_MASUK[k].kelas)}>
              <b className="tabular text-headline-md">{x.kategori[k]}</b>
              <span className="text-[11px] font-semibold">{KATEGORI_MASUK[k].label}</span>
            </span>
          ))}
        </div>
      </GlassCard>
      <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
        <span className="text-body-sm font-semibold text-on-surface-variant uppercase">Istirahat</span>
        <div className="grid grid-cols-2 gap-space-sm">
          <Mini label="Total sebulan" nilai={labelMenit(x.istirahatTotal)} />
          <Mini label="Rata-rata per hari hadir" nilai={x.rataIstirahat === null ? '-' : labelMenit(x.rataIstirahat)} />
          <Mini label="Jumlah istirahat" nilai={`${x.istirahatKali} kali`} sub={`di ${x.hariIstirahat} dari ${x.hadir} hari`} />
          <Mini label="Terlama dalam sehari" nilai={x.istirahatTerlama ? labelMenit(x.istirahatTerlama.menit) : '-'} sub={x.istirahatTerlama ? tglPendek(x.istirahatTerlama.tanggal) : undefined} />
        </div>
      </GlassCard>
      {(x.tanpaKeluar > 0 || x.qqTerlambat > 0 || x.hadir > x.hadirTerjadwal) && (
        <GlassCard level={2} className="flex flex-col gap-1 p-space-md text-body-sm text-on-surface">
          {x.tanpaKeluar > 0 && <span>Lupa absen keluar: {x.tanpaKeluar} hari</span>}
          {x.hadir > x.hadirTerjadwal && <span>Masuk di luar jadwal: {x.hadir - x.hadirTerjadwal} hari</span>}
          {x.qqTerlambat > 0 && <span>Uji Q&Q selesai lewat 10:00: {x.qqTerlambat} kali</span>}
        </GlassCard>
      )}
      <section aria-labelledby={`harian-${x.p.id}`} className="flex flex-col gap-space-sm">
        <SectionHeader id={`harian-${x.p.id}`} title="Rincian absen harian" />
        <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
          {!x.harian.length ? (
            <span className="p-space-md text-body-sm text-on-surface-variant">Belum ada absen pada {labelBulan(bulan)}.</span>
          ) : (
            x.harian.map((h) => <BarisHari key={`${h.tanggal}-${h.masuk}`} h={h} />)
          )}
        </GlassCard>
      </section>
      <section aria-labelledby={`aktivitas-${x.p.id}`} className="flex flex-col gap-space-sm">
        <SectionHeader id={`aktivitas-${x.p.id}`} title="Aktivitas input" />
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          {!x.aktivitas ? (
            <span className="text-body-sm text-on-surface-variant">Personil ini belum punya akun HERMES yang ditautkan, jadi input datanya tidak bisa dihitung.</span>
          ) : !aktif.length ? (
            <span className="text-body-sm text-on-surface-variant">Belum ada data yang dibuat dari akun ini pada {labelBulan(bulan)}.</span>
          ) : (
            aktif.map((a) => (
              <div key={a.key} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-2 text-body-sm">
                  <span className="text-on-surface">{a.label}</span>
                  <b className="tabular text-on-surface">{a.n}</b>
                </span>
                <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(a.n / maks) * 100}%` }} />
                </span>
              </div>
            ))
          )}
        </GlassCard>
      </section>
    </div>
  )
}

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const tglPendek = (t: string) => `${HARI[new Date(`${t}T00:00:00`).getDay()]}, ${Number(t.slice(8))} ${BULAN[Number(t.slice(5, 7)) - 1].slice(0, 3)}`

function Mini({ label, nilai, sub }: { label: string; nilai: string; sub?: string }) {
  return (
    <span className="flex flex-col rounded-md bg-surface-container-low px-space-sm py-space-xs">
      <span className="text-[12px] text-on-surface-variant">{label}</span>
      <b className="tabular text-body-lg text-on-surface">{nilai}</b>
      {sub && <span className="text-[12px] text-on-surface-variant">{sub}</span>}
    </span>
  )
}

function BarisHari({ h }: { h: HariAbsen }) {
  return (
    <div className="flex flex-col gap-1 px-space-md py-space-sm">
      <span className="flex items-center justify-between gap-2">
        <b className="text-body-md text-on-surface">{tglPendek(h.tanggal)}</b>
        {h.kategori && <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', KATEGORI_MASUK[h.kategori].kelas)}>{KATEGORI_MASUK[h.kategori].label}</span>}
      </span>
      <span className="tabular text-body-sm text-on-surface">
        Masuk {jamDari(h.masuk)} · Keluar {h.keluar ? jamDari(h.keluar) : <span className="text-amber-700">belum absen keluar</span>}
      </span>
      {h.istirahat.length ? (
        <span className="flex flex-col gap-0.5">
          {h.istirahat.map((i, k) => (
            <span key={k} className="tabular text-body-sm text-on-surface-variant">
              Istirahat {h.istirahat.length > 1 ? `${k + 1} ` : ''}· {jamDari(i.mulai)}–{i.selesai ? jamDari(i.selesai) : <span className="text-amber-700">tidak diakhiri</span>} · <b className="text-on-surface">{labelMenit(i.menit)}</b>
            </span>
          ))}
        </span>
      ) : (
        <span className="text-body-sm text-on-surface-variant">Tidak absen istirahat</span>
      )}
      <span className="tabular text-body-sm text-on-surface-variant">
        Total istirahat <b className="text-on-surface">{labelMenit(h.menitIstirahat)}</b> · kerja bersih <b className="text-on-surface">{labelMenit(h.menitKerja)}</b>
        {!h.keluar && ' (s.d. sekarang)'}
      </span>
    </div>
  )
}
