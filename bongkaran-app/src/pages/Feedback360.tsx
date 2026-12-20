import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ChevronRight, MessagesSquare } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { hubungan, KOMPETENSI, LABEL_HUBUNGAN, MIN_PENILAI, type KunciKompetensi, type RekapFeedback } from '@/lib/asesmen'
import { useApp } from '@/lib/app-state'
import type { Member } from '@/lib/backend/types'
import { todayIso } from '@/lib/date'
import { roleLabel } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const labelBulan = (b: string) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const SKALA = ['Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik']
const nada = (v: number | null | undefined) => (v == null ? 'bg-slate-300' : v >= 4 ? 'bg-emerald-500' : v >= 3 ? 'bg-amber-500' : 'bg-red-500')
const angka = (v: number | null | undefined) => (v == null ? '-' : v.toFixed(1).replace('.', ','))

/**
 * 360 feedback bulanan, anonim. Setiap personil (kecuali ABH) menilai rekan, atasan, dan bawahan di SPBU yang sama
 * sekali per bulan. Nama penilai tidak pernah ditampilkan. ABH melihat rekap semua personil; personil lain
 * melihat rata-rata dirinya bila sudah dinilai minimal 2 orang.
 */
export default function Feedback360Page() {
  const app = useApp()
  const bulanIni = todayIso().slice(0, 7)
  const [bulan, setBulan] = useState(bulanIni)
  const abh = app.role === 'abh'
  const uid = app.session.user?.id ?? 'lokal'
  const [members, setMembers] = useState<Member[] | null>(null)
  const [sudah, setSudah] = useState<string[] | null>(null)
  const [rekap, setRekap] = useState<{ bulan: string; data: RekapFeedback[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [nilai, setNilai] = useState<Member | null>(null)
  const [detail, setDetail] = useState<string | null>(null)

  useEffect(() => {
    app.backend.listMembers().then(setMembers, (e) => setErr(pesan(e)))
  }, [app.backend, app.spbuId])
  const muatSudah = useCallback(() => {
    if (!abh) app.backend.listFeedbackSaya(`${bulanIni}-01`).then(setSudah, (e) => setErr(pesan(e)))
  }, [app.backend, abh, bulanIni])
  useEffect(muatSudah, [muatSudah, app.spbuId])
  useEffect(() => {
    let batal = false
    app.backend.rekapFeedback(`${bulan}-01`).then(
      (data) => !batal && setRekap({ bulan, data }),
      (e) => !batal && setErr(pesan(e)),
    )
    return () => {
      batal = true
    }
  }, [app.backend, app.spbuId, bulan, sudah])

  const anggota = useMemo(() => (members ?? []).filter((m) => m.role !== 'abh' && (!m.spbu_id || m.spbu_id === app.spbuId)), [members, app.spbuId])
  const dinilai = anggota.filter((m) => m.user_id !== uid)
  const nama = (id: string) => {
    const m = anggota.find((x) => x.user_id === id)
    return m ? m.nama || m.email : 'Personil'
  }
  const rk = rekap?.bulan === bulan ? rekap.data : null
  const milikSaya = rk?.find((r) => r.dinilai === uid) ?? null
  const terpilih = rk?.find((r) => r.dinilai === detail) ?? null

  if (!app.loaded) return <Loading />
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-start gap-space-sm">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
            <MessagesSquare className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-tag uppercase text-primary">Operation · Personil</span>
            <span className="text-headline-md font-bold text-on-surface">360 Feedback</span>
          </span>
          <InfoPop judul="360 Feedback">
            <p>Saling menilai rekan, atasan, dan bawahan tiap bulan.</p>
            <p>Nama penilai dirahasiakan.</p>
          </InfoPop>
        </div>
        <ErrorBox text={err} />
      </GlassCard>

      {!members ? (
        err ? null : <Loading />
      ) : (
        <>
          {!abh && (
            <section aria-labelledby="fb-nilai" className="animate-entrance-2 flex flex-col gap-space-sm">
              <SectionHeader id="fb-nilai" title={`Beri penilaian · ${labelBulan(bulanIni)}`} />
              <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
                {!sudah ? (
                  <Loading />
                ) : (
                  dinilai.map((m) => {
                    const done = sudah.includes(m.user_id)
                    return (
                      <button
                        key={m.user_id}
                        type="button"
                        disabled={done}
                        onClick={() => setNilai(m)}
                        className="flex min-h-14 items-center gap-space-sm px-space-md py-space-sm text-left active:bg-surface-container-low disabled:opacity-70"
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-body-md font-semibold text-on-surface">{m.nama || m.email}</span>
                          <span className="text-body-sm text-on-surface-variant">
                            {roleLabel(m.role)} · {LABEL_HUBUNGAN[hubungan(app.role, m.role)]}
                          </span>
                        </span>
                        {done ? (
                          <span className="flex items-center gap-1 text-body-sm font-semibold text-emerald-700">
                            <CheckCircle2 aria-hidden="true" className="size-4" />
                            Sudah
                          </span>
                        ) : (
                          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />
                        )}
                      </button>
                    )
                  })
                )}
                {sudah && !dinilai.length && <span className="p-space-md text-body-sm text-on-surface-variant">Belum ada rekan lain yang terdaftar.</span>}
              </GlassCard>
              {sudah && dinilai.length > 0 && (
                <span className="text-body-sm text-on-surface-variant">
                  {sudah.length} dari {dinilai.length} sudah dinilai. Penilaian tidak bisa diubah setelah dikirim.
                </span>
              )}
            </section>
          )}

          <section aria-labelledby="fb-hasil" className="animate-entrance-2 flex flex-col gap-space-sm">
            <SectionHeader id="fb-hasil" title={abh ? 'Rekap personil' : 'Hasil saya'} />
            <Field label="Bulan" htmlFor="fb-bulan">
              <Input id="fb-bulan" type="month" max={bulanIni} value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
            </Field>
            {!rk ? (
              <Loading />
            ) : abh ? (
              <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 overflow-hidden">
                {anggota
                  .map((m) => ({ m, r: rk.find((x) => x.dinilai === m.user_id) }))
                  .sort((a, b) => (b.r?.rataTotal ?? -1) - (a.r?.rataTotal ?? -1))
                  .map(({ m, r }) => (
                    <button key={m.user_id} type="button" disabled={!r} onClick={() => setDetail(m.user_id)} className="flex items-center gap-space-sm px-space-md py-space-sm text-left active:bg-surface-container-low">
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-body-md font-semibold text-on-surface">{m.nama || m.email}</span>
                          <span className="tabular shrink-0 text-body-md font-bold text-on-surface">{angka(r?.rataTotal)}</span>
                        </span>
                        <Batang v={r?.rataTotal ?? null} />
                        <span className="text-body-sm text-on-surface-variant">
                          {roleLabel(m.role)} · {r ? `${r.n} penilai` : 'belum dinilai'}
                        </span>
                      </span>
                      {r && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />}
                    </button>
                  ))}
                {!anggota.length && <span className="p-space-md text-body-sm text-on-surface-variant">Belum ada personil.</span>}
              </GlassCard>
            ) : milikSaya ? (
              <GlassCard level={2} className="p-space-md">
                <DetailRekap r={milikSaya} />
              </GlassCard>
            ) : (
              <GlassCard level={2} className="p-space-md text-body-sm text-on-surface-variant">
                Hasil tampil setelah Anda dinilai minimal {MIN_PENILAI} orang pada {labelBulan(bulan)}, agar penilai tetap anonim.
              </GlassCard>
            )}
          </section>
        </>
      )}

      {nilai && <FormNilai m={nilai} bulan={bulanIni} onTutup={() => setNilai(null)} onTerkirim={muatSudah} />}
      <Sheet open={!!terpilih} onOpenChange={(o) => !o && setDetail(null)} title={detail ? nama(detail) : ''} description={labelBulan(bulan)}>
        {terpilih && <DetailRekap r={terpilih} />}
      </Sheet>
    </div>
  )
}

function Batang({ v }: { v: number | null }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
      <span className={cn('block h-full rounded-full', nada(v))} style={{ width: `${((v ?? 0) / 5) * 100}%` }} />
    </span>
  )
}

function DetailRekap({ r }: { r: RekapFeedback }) {
  return (
    <div className="flex flex-col gap-space-sm">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-body-md text-on-surface">Rata-rata dari {r.n} penilai</span>
        <b className="tabular text-headline-md text-on-surface">{angka(r.rataTotal)} / 5</b>
      </span>
      {KOMPETENSI.map(([k, label]) => (
        <div key={k} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2 text-body-sm">
            <span className="text-on-surface">{label}</span>
            <b className="tabular text-on-surface">{angka(r.rata[k])}</b>
          </span>
          <Batang v={r.rata[k] ?? null} />
        </div>
      ))}
      {r.komentar.length > 0 && (
        <div className="flex flex-col gap-space-xs">
          <span className="text-body-sm font-semibold text-on-surface-variant uppercase">Komentar (anonim)</span>
          {r.komentar.map((c, i) => (
            <span key={i} className="rounded-md bg-surface-container-low px-space-sm py-space-xs text-body-sm text-on-surface">
              “{c}”
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function FormNilai({ m, bulan, onTutup, onTerkirim }: { m: Member; bulan: string; onTutup: () => void; onTerkirim: () => void }) {
  const app = useApp()
  const toast = useToast()
  const [skor, setSkor] = useState<Partial<Record<KunciKompetensi, number>>>({})
  const [komentar, setKomentar] = useState('')
  const [kirim, setKirim] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const lengkap = KOMPETENSI.every(([k]) => skor[k])

  const simpan = async () => {
    if (!lengkap) return setErr('Beri nilai untuk semua aspek.')
    setKirim(true)
    setErr(null)
    try {
      await app.backend.saveFeedback({ bulan: `${bulan}-01`, dinilai: m.user_id, hubungan: hubungan(app.role, m.role), skor: skor as Record<KunciKompetensi, number>, komentar: komentar.trim() })
      toast('Penilaian terkirim')
      onTerkirim()
      onTutup()
    } catch (e) {
      setErr(pesan(e))
      setKirim(false)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title={m.nama || m.email}
      description={`${roleLabel(m.role)} · ${LABEL_HUBUNGAN[hubungan(app.role, m.role)]} · nama Anda tidak ditampilkan`}
      footer={
        <Button size="lg" className="flex-1" disabled={kirim} onClick={() => void simpan()}>
          {kirim ? 'Mengirim…' : 'Kirim penilaian'}
        </Button>
      }
    >
      <div className="flex flex-col gap-space-md">
        <span className="text-body-sm text-on-surface-variant">1 = sangat kurang · 3 = cukup · 5 = sangat baik. Nilai secara jujur berdasarkan kerja sebulan ini.</span>
        {KOMPETENSI.map(([k, label]) => (
          <div key={k} className="flex flex-col gap-1.5">
            <span className="text-body-md font-semibold text-on-surface">{label}</span>
            <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={skor[k] === n}
                  aria-label={`${n}, ${SKALA[n - 1]}`}
                  onClick={() => setSkor((s) => ({ ...s, [k]: n }))}
                  className={cn('tabular h-11 rounded-md text-body-md font-bold', skor[k] === n ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant')}
                >
                  {n}
                </button>
              ))}
            </div>
            {skor[k] && <span className="text-body-sm text-on-surface-variant">{SKALA[skor[k]! - 1]}</span>}
          </div>
        ))}
        <Field label="Komentar / saran (opsional)" htmlFor="fb-komentar">
          <Textarea id="fb-komentar" rows={3} maxLength={500} value={komentar} onChange={(e) => setKomentar(e.target.value)} placeholder="Hal yang sudah baik dan yang perlu ditingkatkan" />
        </Field>
        <ErrorBox text={err} />
      </div>
    </Sheet>
  )
}
