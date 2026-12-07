import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, RotateCcw, X } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { acak, JUMLAH_SOAL, NILAI_LULUS, nilaiAsesmen, soalById, soalUntuk, type AsesmenData, type JawabanAsesmen } from '@/lib/asesmen'
import { useApp } from '@/lib/app-state'
import type { Member } from '@/lib/backend/types'
import type { Catatan } from '@/lib/catatan'
import { todayIso } from '@/lib/date'
import { roleLabel } from '@/lib/roles'
import { useCatatan } from '@/lib/use-catatan'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const labelBulan = (b: string) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const HURUF = ['A', 'B', 'C', 'D']

/**
 * Asesmen SOP SPBU: 25 soal sesuai jabatan (kecuali ABH), sekali per bulan, lulus ≥ 80.
 * Personil melihat nilainya sendiri; ABH & pengawas melihat rekap semua personil.
 */
export default function AsesmenPage() {
  const app = useApp()
  const bulanIni = todayIso().slice(0, 7)
  const [bulan, setBulan] = useState(bulanIni)
  const { recs, error, muat } = useCatatan<AsesmenData>('asesmen', `${bulan}-01`, `${bulan}-01`)
  const uid = app.session.user?.id ?? 'lokal'
  const perekap = app.role === 'abh' || app.role === 'pengawas'
  const peserta = app.role !== 'abh'
  const milikSaya = recs?.find((r) => r.createdBy === uid || (!r.createdBy && r.id.endsWith(`_${uid}`))) ?? null
  const [ujian, setUjian] = useState(false)
  const [lihat, setLihat] = useState<Catatan<AsesmenData> | null>(null)

  if (!app.loaded) return <Loading />
  if (ujian) return <Ujian onSelesai={() => (setUjian(false), void muat())} onBatal={() => setUjian(false)} />

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-start gap-space-sm">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
            <ClipboardCheck className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-tag uppercase text-primary">Operation · Personil</span>
            <span className="text-headline-md font-bold text-on-surface">Asesmen SOP SPBU</span>
            <span className="text-body-sm text-on-surface-variant">
              {JUMLAH_SOAL} soal sesuai jabatan · sebulan sekali · lulus ≥ {NILAI_LULUS}
            </span>
          </span>
        </div>
        <Field label="Bulan" htmlFor="asesmen-bulan">
          <Input id="asesmen-bulan" type="month" max={bulanIni} value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
        </Field>
        <ErrorBox text={error} />
      </GlassCard>

      {!recs ? (
        error ? null : <Loading />
      ) : (
        <>
          {peserta && (
            <section aria-labelledby="asesmen-saya" className="animate-entrance-2 flex flex-col gap-space-sm">
              <SectionHeader id="asesmen-saya" title="Asesmen saya" />
              {milikSaya ? (
                <KartuNilai r={milikSaya} onClick={() => setLihat(milikSaya)} />
              ) : bulan === bulanIni ? (
                <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
                  <span className="text-body-md text-on-surface">
                    Anda belum mengerjakan asesmen {labelBulan(bulan)}. Soal untuk jabatan <b>{roleLabel(app.role)}</b>, {JUMLAH_SOAL} soal pilihan ganda.
                  </span>
                  <span className="text-body-sm text-on-surface-variant">Hanya bisa dikerjakan sekali bulan ini. Nilai yang pertama dikirim yang berlaku. Kerjakan sendiri tanpa bantuan.</span>
                  <Button size="lg" onClick={() => setUjian(true)}>
                    Mulai asesmen
                  </Button>
                </GlassCard>
              ) : (
                <GlassCard level={2} className="p-space-md text-body-sm text-on-surface-variant">
                  Tidak mengerjakan asesmen pada {labelBulan(bulan)}.
                </GlassCard>
              )}
            </section>
          )}
          {perekap && <Rekap bulan={bulan} recs={recs} onLihat={setLihat} onReset={() => void muat()} />}
        </>
      )}

      <Sheet open={!!lihat} onOpenChange={(o) => !o && setLihat(null)} title={lihat?.data.nama ?? ''} description={lihat ? `${lihat.data.jabatan} · ${labelBulan(lihat.tanggal.slice(0, 7))}` : undefined}>
        {lihat && <Pembahasan d={lihat.data} />}
      </Sheet>
    </div>
  )
}

function KartuNilai({ r, onClick }: { r: Catatan<AsesmenData>; onClick: () => void }) {
  const d = r.data
  return (
    <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
      <div className="flex items-center gap-space-md">
        <span className={cn('flex size-20 shrink-0 flex-col items-center justify-center rounded-full', d.lulus ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
          <b className="tabular text-[28px] leading-none">{d.skor}</b>
          <span className="text-[11px] font-semibold uppercase">{d.lulus ? 'Lulus' : 'Belum lulus'}</span>
        </span>
        <span className="flex flex-col text-body-sm text-on-surface-variant">
          <span className="text-body-md text-on-surface">
            Benar {d.benar} dari {d.total} soal
          </span>
          <span>Selesai {new Date(d.selesai).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span>
          {!d.lulus && <span>Pelajari pembahasan lalu ulangi bulan depan.</span>}
        </span>
      </div>
      <Button variant="glass" onClick={onClick}>
        Lihat pembahasan
      </Button>
    </GlassCard>
  )
}

function Rekap({ bulan, recs, onLihat, onReset }: { bulan: string; recs: Catatan<AsesmenData>[]; onLihat: (r: Catatan<AsesmenData>) => void; onReset: () => void }) {
  const app = useApp()
  const konfirmasi = useKonfirmasi()
  const toast = useToast()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    app.backend.listMembers().then(setMembers, (e) => setErr(pesan(e)))
  }, [app.backend, app.spbuId])

  const peserta = useMemo(() => (members ?? []).filter((m) => m.role !== 'abh' && (!m.spbu_id || m.spbu_id === app.spbuId)), [members, app.spbuId])
  const per = new Map(recs.map((r) => [r.createdBy ?? '', r]))
  const sudah = peserta.filter((m) => per.has(m.user_id))
  const lulus = sudah.filter((m) => per.get(m.user_id)!.data.lulus).length
  const rata = sudah.length ? Math.round(sudah.reduce((n, m) => n + per.get(m.user_id)!.data.skor, 0) / sudah.length) : null
  const urut = [...peserta].sort((a, b) => (per.get(b.user_id)?.data.skor ?? -1) - (per.get(a.user_id)?.data.skor ?? -1) || (a.nama ?? a.email).localeCompare(b.nama ?? b.email, 'id'))

  const reset = async (r: Catatan<AsesmenData>) => {
    if (!(await konfirmasi({ jenis: 'hapus', judul: 'Reset asesmen?', pesan: <>Nilai <b>{r.data.nama}</b> bulan ini dihapus dan personil bisa mengerjakan ulang.</>, ya: 'Ya, reset' }))) return
    try {
      await app.backend.deleteCatatan('asesmen', r.id)
      toast('Asesmen direset')
      onReset()
    } catch (e) {
      setErr(pesan(e))
    }
  }

  return (
    <section aria-labelledby="asesmen-rekap" className="animate-entrance-2 flex flex-col gap-space-sm">
      <SectionHeader id="asesmen-rekap" title={`Rekap ${labelBulan(bulan)}`} />
      <ErrorBox text={err} />
      {!members ? (
        err ? null : <Loading />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-space-sm">
            <Ubin label="Sudah" nilai={`${sudah.length}/${peserta.length}`} />
            <Ubin label="Lulus" nilai={String(lulus)} />
            <Ubin label="Rata-rata" nilai={rata === null ? '-' : String(rata)} />
          </div>
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
            {urut.map((m) => {
              const r = per.get(m.user_id)
              return (
                <div key={m.user_id} className="flex items-center gap-space-sm px-space-md py-space-sm">
                  <button type="button" disabled={!r} onClick={() => r && onLihat(r)} className="flex min-w-0 flex-1 flex-col text-left">
                    <span className="truncate text-body-md font-semibold text-on-surface">{m.nama || m.email}</span>
                    <span className="text-body-sm text-on-surface-variant">{roleLabel(m.role)}{r ? ` · benar ${r.data.benar}/${r.data.total}` : ' · belum mengerjakan'}</span>
                  </button>
                  {r && (
                    <span className={cn('tabular rounded-full px-2.5 py-1 text-body-md font-bold', r.data.lulus ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>{r.data.skor}</span>
                  )}
                  {r && app.role === 'abh' && (
                    <Button variant="ghost" size="icon" aria-label={`Reset asesmen ${m.nama ?? ''}`} onClick={() => void reset(r)}>
                      <RotateCcw />
                    </Button>
                  )}
                </div>
              )
            })}
            {!urut.length && <span className="p-space-md text-body-sm text-on-surface-variant">Belum ada anggota selain ABH.</span>}
          </GlassCard>
        </>
      )}
    </section>
  )
}

function Ubin({ label, nilai }: { label: string; nilai: string }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-0.5 p-space-sm">
      <span className="text-body-sm text-on-surface-variant">{label}</span>
      <span className="tabular text-headline-md font-bold text-on-surface">{nilai}</span>
    </GlassCard>
  )
}

function Pembahasan({ d }: { d: AsesmenData }) {
  return (
    <div className="flex flex-col gap-space-sm">
      <span className="text-body-md text-on-surface">
        Nilai <b>{d.skor}</b> · benar {d.benar}/{d.total} · {d.lulus ? 'Lulus' : 'Belum lulus'}
      </span>
      {d.jawaban.map((j, i) => {
        const s = soalById(j.id)
        if (!s) return null
        const benar = j.pilih === s.a
        return (
          <div key={j.id} className={cn('flex flex-col gap-1 rounded-md border p-space-sm', benar ? 'border-emerald-200 bg-emerald-50/60' : 'border-red-200 bg-red-50/60')}>
            <span className="flex gap-2 text-body-sm font-semibold text-on-surface">
              {benar ? <Check className="size-4 shrink-0 text-emerald-700" aria-label="Benar" /> : <X className="size-4 shrink-0 text-red-700" aria-label="Salah" />}
              {i + 1}. {s.q}
            </span>
            {!benar && <span className="text-body-sm text-red-800">Jawaban Anda: {j.pilih === null ? 'tidak dijawab' : s.o[j.pilih]}</span>}
            <span className="text-body-sm text-emerald-800">Jawaban benar: {s.o[s.a]}</span>
            <span className="text-body-sm text-on-surface-variant">{s.p}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Layar mengerjakan: satu soal per layar, urutan soal & pilihan diacak. */
function Ujian({ onSelesai, onBatal }: { onSelesai: () => void; onBatal: () => void }) {
  const app = useApp()
  const konfirmasi = useKonfirmasi()
  const toast = useToast()
  const [mulai] = useState(() => new Date().toISOString())
  const [jawaban, setJawaban] = useState<JawabanAsesmen[]>(() => acak(soalUntuk(app.role) ?? []).map((s) => ({ id: s.id, urut: acak([0, 1, 2, 3]), pilih: null })))
  const [i, setI] = useState(0)
  const [kirim, setKirim] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const j = jawaban[i]
  const s = j ? soalById(j.id) : null
  const terjawab = jawaban.filter((x) => x.pilih !== null).length

  const pilih = (o: number) => setJawaban((xs) => xs.map((x, k) => (k === i ? { ...x, pilih: o } : x)))

  const selesai = async () => {
    const kosong = jawaban.length - terjawab
    if (!(await konfirmasi({ jenis: 'kirim', judul: 'Kirim jawaban?', pesan: kosong ? <><b>{kosong} soal</b> belum dijawab dan dihitung salah. Jawaban tidak bisa diubah setelah dikirim.</> : 'Jawaban tidak bisa diubah setelah dikirim.', ya: 'Ya, kirim' }))) return
    setKirim(true)
    setErr(null)
    try {
      const n = nilaiAsesmen(jawaban)
      const uid = app.session.user?.id ?? 'lokal'
      const nama = (app.settings.personil ?? []).find((p) => p.akunId === uid)?.nama || app.session.nama || app.session.user?.email || 'Personil'
      const bulan = todayIso().slice(0, 7)
      const data: AsesmenData = { nama, role: app.role, jabatan: roleLabel(app.role), jawaban, ...n, mulai, selesai: new Date().toISOString() }
      await app.backend.saveCatatan('asesmen', { id: `${bulan}_${uid}`, tanggal: `${bulan}-01`, shift: 0, data, createdAt: Date.now(), updatedAt: Date.now(), createdBy: uid })
      toast(`Nilai Anda ${n.skor}${n.lulus ? ' · Lulus' : ''}`)
      onSelesai()
    } catch (e) {
      setErr(pesan(e))
      setKirim(false)
    }
  }

  const keluar = async () => {
    if (await konfirmasi({ jenis: 'ubah', judul: 'Keluar dari asesmen?', pesan: 'Jawaban belum dikirim dan akan hilang. Soal akan diacak ulang saat mulai lagi.', ya: 'Ya, keluar', tidak: 'Lanjut mengerjakan' })) onBatal()
  }

  if (!s) return <ErrorBox text="Soal untuk jabatan ini tidak tersedia." />
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <div className="flex items-center justify-between gap-2">
          <span className="tabular text-body-md font-semibold text-on-surface">
            Soal {i + 1} / {jawaban.length}
          </span>
          <span className="tabular text-body-sm text-on-surface-variant">{terjawab} terjawab</span>
        </div>
        <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${((i + 1) / jawaban.length) * 100}%` }} />
        </span>
      </GlassCard>

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <span className="text-body-lg font-semibold text-on-surface">{s.q}</span>
        <div role="radiogroup" aria-label={`Pilihan soal ${i + 1}`} className="flex flex-col gap-space-xs">
          {j.urut.map((o, k) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={j.pilih === o}
              onClick={() => pilih(o)}
              className={cn(
                'flex min-h-12 items-center gap-space-sm rounded-md border px-space-sm py-space-xs text-left text-body-md active:scale-[0.99]',
                j.pilih === o ? 'border-primary bg-primary/10 text-on-surface' : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface',
              )}
            >
              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-body-sm font-bold', j.pilih === o ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant')}>{HURUF[k]}</span>
              {s.o[o]}
            </button>
          ))}
        </div>
      </GlassCard>

      <div className="flex flex-wrap gap-1.5" aria-label="Lompat ke soal">
        {jawaban.map((x, k) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setI(k)}
            aria-label={`Soal ${k + 1}${x.pilih !== null ? ', terjawab' : ''}`}
            className={cn('tabular size-9 rounded-md text-body-sm font-semibold', k === i ? 'bg-primary text-on-primary' : x.pilih !== null ? 'bg-primary/15 text-primary' : 'bg-surface-container-high text-on-surface-variant')}
          >
            {k + 1}
          </button>
        ))}
      </div>

      <ErrorBox text={err} />
      <div className="flex gap-space-sm">
        <Button variant="glass" size="lg" className="flex-1" disabled={i === 0} onClick={() => setI(i - 1)}>
          <ChevronLeft aria-hidden="true" />
          Sebelumnya
        </Button>
        {i < jawaban.length - 1 ? (
          <Button size="lg" className="flex-1" onClick={() => setI(i + 1)}>
            Berikutnya
            <ChevronRight aria-hidden="true" />
          </Button>
        ) : (
          <Button size="lg" className="flex-1" disabled={kirim} onClick={() => void selesai()}>
            {kirim ? 'Mengirim…' : 'Kirim jawaban'}
          </Button>
        )}
      </div>
      <Button variant="ghost" onClick={() => void keluar()}>
        Keluar tanpa mengirim
      </Button>
    </div>
  )
}
