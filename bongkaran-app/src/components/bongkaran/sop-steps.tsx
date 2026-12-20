import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleCheck, Plus, Repeat, Trash2, TriangleAlert } from 'lucide-react'
import { CheckRow, Choice, Ladder, TagInput } from '@/components/bongkaran/form-bits'
import { Tanya as Field } from '@/components/insiden/form-ui'
import { SupplySelect } from '@/components/bongkaran/lo-fields'
import { DensityBagikan } from '@/components/bongkaran/density-bagikan'
import { PhotoSlot } from '@/components/bongkaran/photo-slot'
import { SignaturePad } from '@/components/bongkaran/signature-pad'
import { StatusBanner, type BannerTone } from '@/components/bongkaran/status-banner'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import { METHOD_LABEL } from '@/lib/density'
import { formatTanggalIso } from '@/lib/date'
import { formatDensity, formatDensitySigned, formatLiter, formatNumber, formatSigned, parseAngka } from '@/lib/format'
import { genId } from '@/lib/image'
import { loPickable, loStatus, loStatusMeta, planSupply } from '@/lib/plan'
import { shiftLabel } from '@/lib/shift'
import {
  PRODUK_OPTIONS,
  SIGNERS,
  newCompartment,
  KEPEKAAN_MAKS,
  newDensityTest,
  parseKepekaan,
  type AtgReading,
  type Evaluation,
  type Photo,
  type Plan,
  type PlanLo,
  type Report,
  type ReportData,
  type ReportSummary,
  type Rules,
  type Settings,
  type SignerKey,
  type StepDef,
  type Totalisator,
} from '@/lib/sop'
import { TANKS, tankForProduk, type VolumeResult } from '@/lib/tank'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

export interface StepProps {
  step: StepDef
  report: Report
  evaluation: Evaluation
  settings: Settings
  rules: Rules
  plans: Plan[]
  usedLoIds: Map<string, ReportSummary>
  readOnly: boolean
  setData: (patch: Partial<ReportData>) => void
  addPhotos: (slot: string, files: File[]) => void
  removePhoto: (slot: string, index: number) => void
  photoBusy: string | null
  srcOf: (p: Photo) => string | undefined
  beforePick: () => void
}

const IDLE = { tone: 'idle' as BannerTone, title: 'Lengkapi angka untuk melihat hasil' }

/** Satu kartu kaca per kelompok isian, seperti bagian-bagian form PANTAS. */
function Section({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <GlassCard level={2} className={cn('flex flex-col gap-space-md p-space-md', className)}>
      {children}
    </GlassCard>
  )
}

function Num({ id, value, onChange, placeholder, suffix, bahaya }: { id?: string; value: string; onChange: (v: string) => void; placeholder?: string; suffix?: string; bahaya?: boolean }) {
  return (
    <Input
      id={id}
      numeric
      inputMode="decimal"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      suffix={suffix}
      aria-invalid={bahaya || undefined}
      className={cn(bahaya && 'bg-error-container/40 ring-2 ring-error')}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

const lewat = (nilai: number | null, batas: number) => nilai !== null && Math.abs(nilai) > batas

/**
 * Pemeriksaan silang saat input (mis. deepstick vs ATG): hijau bila dalam batas, merah bila melewati batas.
 * Saat nilai baru melewati batas dan berhenti diketik ±1 detik, muncul notifikasi toast agar petugas
 * memeriksa ulang sebelum lanjut ke tahap berikutnya.
 */
function CekSilang({ nilai, batas, satuan, digit = 0, judulOk, judulLebih, saran, detail }: { nilai: number | null; batas: number; satuan: string; digit?: number; judulOk: string; judulLebih: string; saran: string; detail?: string }) {
  const toast = useToast()
  const lebih = lewat(nilai, batas)
  const tadi = useRef(lebih)
  useEffect(() => {
    if (!lebih) {
      tadi.current = false
      return
    }
    if (tadi.current) return
    const t = setTimeout(() => {
      tadi.current = true
      toast(`${judulLebih}. ${saran}`, TriangleAlert)
    }, 1200)
    return () => clearTimeout(t)
  }, [lebih, judulLebih, saran, toast])
  if (nilai === null) return null
  const angka = formatSigned(nilai, digit, satuan)
  return (
    <StatusBanner
      tone={lebih ? 'error' : 'success'}
      title={lebih ? judulLebih : judulOk}
      detail={`${detail ?? `Selisih ${angka}`} · batas ±${formatNumber(batas)}${satuan}${lebih ? `. ${saran}` : ''}`}
    />
  )
}

function Fixed({ id, value, placeholder }: { id?: string; value: string; placeholder?: string }) {
  return <Input id={id} value={value} placeholder={placeholder} readOnly tabIndex={-1} className="opacity-80" />
}

function StepPhotos({ step, report, addPhotos, removePhoto, photoBusy, srcOf, beforePick, readOnly, only }: StepProps & { only?: string[] }) {
  const slots = step.photos.filter((p) => (only ? only.includes(p.key) : !p.optional || step.id === 'density'))
  if (!slots.length) return null
  return (
    <Section>
      {slots.map((slot) => (
        <PhotoSlot
          key={slot.key}
          label={slot.label}
          required={!slot.optional}
          photos={report.photos[slot.key] ?? []}
          busy={photoBusy === slot.key}
          disabled={readOnly}
          srcOf={srcOf}
          onAdd={(files) => addPhotos(slot.key, files)}
          onRemove={(i) => removePhoto(slot.key, i)}
          onBeforePick={beforePick}
        />
      ))}
    </Section>
  )
}

function volumeBanner(result: VolumeResult | null, label: string, compareTo?: number | null, compareLabel?: string) {
  if (!result) return IDLE
  if (result.error !== undefined) return { tone: 'error' as BannerTone, title: result.error }
  const diff = compareTo !== null && compareTo !== undefined ? compareTo - result.volume : null
  return {
    tone: 'success' as BannerTone,
    title: `${label}: ${formatLiter(result.volume, 1)}`,
    detail: [diff !== null ? `Selisih ${compareLabel} ${formatSigned(diff, 0, ' L')}` : null, result.anomaly ? 'cek tabel asli di sekitar ketinggian ini' : null]
      .filter(Boolean)
      .join(', ') || undefined,
  }
}

/** Isi layar untuk satu langkah SOP. */
export function StepContent(props: StepProps) {
  const { step, report, evaluation, setData, rules } = props
  const d = report.data
  const x = evaluation.derived

  switch (step.id) {
    case 'mt':
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <Field label="No. polisi mobil tangki" htmlFor="nopol">
              <Input id="nopol" autoCapitalize="characters" autoComplete="off" placeholder="Contoh: AG 8123 UK" value={d.nopol} onChange={(e) => setData({ nopol: e.target.value.toUpperCase() })} />
            </Field>
          </Section>
        </>
      )

    case 'lo':
      return <LoStep {...props} />

    case 'tera': {
      const setComp = (id: string, patch: Partial<ReportData['compartments'][number]>) =>
        setData({ compartments: d.compartments.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-sm font-semibold text-on-surface-variant">Sesuai buku tera MT</span>
              <InfoPop judul="Tera kompartemen">
                <p>Salin tinggi T2, kapasitas, dan kepekaan sesuai buku tera MT.</p>
                <p>Selisih liter = kepekaan × selisih mm deepstick (contoh 0,3 L/mm × −5 mm = −1,5 L).</p>
              </InfoPop>
            </div>
            {d.compartments.map((c) => (
              <div key={c.id} className="flex flex-col gap-space-xs">
                <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Kompartemen {c.no || '-'}</span>
                <div className="flex flex-col gap-space-md">
                  <Field label="Tinggi T2 mobil tangki" htmlFor={`tera-${c.id}`} className="col-span-2">
                    <Num id={`tera-${c.id}`} suffix="mm" placeholder="dari buku tera" value={c.tinggiTera} onChange={(v) => setComp(c.id, { tinggiTera: v })} />
                  </Field>
                  <Field label="Kapasitas" htmlFor={`kap-${c.id}`}>
                    <Num id={`kap-${c.id}`} suffix="L" value={c.kapasitas} onChange={(v) => setComp(c.id, { kapasitas: v })} />
                  </Field>
                  <Field label="Kepekaan" htmlFor={`kpk-${c.id}`}>
                    <Num id={`kpk-${c.id}`} suffix="L/mm" placeholder="mis. 0,3" value={c.kepekaan} onChange={(v) => setComp(c.id, { kepekaan: v })} />
                  </Field>
                  {/* Angka kepekaan yang terbaca, agar salah ketik (mis. 0.846 terbaca 846) langsung terlihat. */}
                  {parseKepekaan(c.kepekaan) !== null && (
                    <span className={cn('col-span-2 tabular text-body-sm', parseKepekaan(c.kepekaan)! > KEPEKAAN_MAKS ? 'font-semibold text-error' : 'text-on-surface-variant')}>
                      Terbaca {parseKepekaan(c.kepekaan)!.toLocaleString('id-ID', { maximumFractionDigits: 4 })} L/mm · selisih 1 mm ≈ {parseKepekaan(c.kepekaan)!.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L
                      {parseKepekaan(c.kepekaan)! > KEPEKAAN_MAKS ? ' · tidak wajar, periksa buku tera' : ''}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </Section>
        </>
      )
    }

    case 'atg_before':
    case 'atg_after': {
      const key = step.id === 'atg_before' ? 'atgBefore' : 'atgAfter'
      const reading = d[key]
      const setReading = (patch: Partial<AtgReading>) => setData({ [key]: { ...reading, ...patch } })
      const pinAwal: AtgReading = d.pinsystAwal ?? { tinggi: '', volume: '', suhu: '' }
      const sumber = step.id === 'atg_before' ? 'ATG' : 'P-Insyst'
      const tableResult = step.id === 'atg_before' ? x.atgBeforeTable : x.atgAfterTable
      const selisihTabel = step.id === 'atg_before' ? x.cek.atgTabelBefore : x.cek.atgTabelAfter
      const atgLebih = lewat(selisihTabel, rules.batasAtgTabelL)
      const mismatch = x.tank && d.produk && x.tank.produk.toLowerCase() !== d.produk.toLowerCase()
      return (
        <>
          <StepPhotos {...props} />
          {step.id === 'atg_before' && TANKS.length === 0 && (
            <Section>
              <span className="rounded-md bg-amber-50 p-space-sm text-body-sm text-amber-900">
                Database tangki SPBU ini belum diisi: pilihan tangki dan hitung volume dari tinggi deepstick belum tersedia. Isi data ATG seperti biasa.
              </span>
            </Section>
          )}
          {step.id === 'atg_before' && TANKS.length > 0 && (
            <Section>
              <Field label="Tangki pendam" htmlFor="tangki">
                <Select value={d.tankId} onValueChange={(v) => setData({ tankId: v })}>
                  <SelectTrigger id="tangki">
                    <SelectValue placeholder="Pilih tangki" />
                  </SelectTrigger>
                  <SelectContent>
                    {TANKS.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </Section>
          )}
          {step.id === 'atg_after' && (
            <Section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-body-lg font-bold text-on-surface">Tank Delivery Report</h3>
                <InfoPop judul="Tank Delivery Report">
                  <p>Salin volume stok awal (start) dan stok akhir (end) dari Tank Delivery Report.</p>
                  <p>Angka ini jadi acuan discharge loss & Berita Acara.</p>
                </InfoPop>
              </div>
              <div className="flex flex-col gap-space-md">
                <Field label="Stok awal" htmlFor="pinsyst-awal-v">
                  <Num id="pinsyst-awal-v" suffix="L" value={d.pinsystAwal?.volume ?? ''} onChange={(v) => setData({ pinsystAwal: { ...pinAwal, volume: v } })} />
                </Field>
                <Field label="Stok akhir" htmlFor="atgAfter-v">
                  <Num id="atgAfter-v" suffix="L" value={reading.volume} onChange={(v) => setReading({ volume: v })} />
                </Field>
                {!d.totalisator.length && (
                  <Field label="Penjualan selama bongkar (opsional)" htmlFor="jual">
                    <Num id="jual" suffix="L" placeholder="0" value={d.penjualanSelamaBongkar} onChange={(v) => setData({ penjualanSelamaBongkar: v })} />
                  </Field>
                )}
              </div>
              {x.stokAwalAtg !== null && parseAngka(d.pinsystAwal?.volume ?? '') !== null && (
                <span className="text-body-sm text-on-surface-variant">
                  ATG sebelum bongkar (tahap 4): {formatLiter(x.stokAwalAtg)}, selisih stok awal {formatSigned((parseAngka(d.pinsystAwal?.volume ?? '') ?? 0) - x.stokAwalAtg, 0, ' L')}
                </span>
              )}
            </Section>
          )}
          {step.id === 'atg_before' && (
          <Section>
            <div className="flex flex-col">
              <h3 className="text-body-lg font-bold text-on-surface">{step.id === 'atg_before' ? 'Pembacaan berdasarkan ATG' : 'Stok akhir P-Insyst'}</h3>
              <span className="text-body-sm text-on-surface-variant">{step.id === 'atg_before' ? 'Sebelum bongkar, salin dari layar ATG.' : 'Setelah bongkar, salin stok akhir (end) dari Tank Delivery Report P-Insyst.'}</span>
            </div>
            <div className="flex flex-col gap-space-md">
              <Field label="Tinggi" htmlFor={`${key}-t`}>
                <Num id={`${key}-t`} suffix="mm" bahaya={atgLebih} value={reading.tinggi} onChange={(v) => setReading({ tinggi: v })} />
              </Field>
              <Field label="Volume" htmlFor={`${key}-v`}>
                <Num id={`${key}-v`} suffix="L" bahaya={atgLebih} value={reading.volume} onChange={(v) => setReading({ volume: v })} />
              </Field>
              <Field label="Suhu" htmlFor={`${key}-s`}>
                <Num id={`${key}-s`} suffix="°C" value={reading.suhu} onChange={(v) => setReading({ suhu: v })} />
              </Field>
            </div>
            {mismatch && step.id === 'atg_before' ? (
              <StatusBanner tone="error" title="Tangki tidak sesuai produk" detail={`${x.tank!.produk} ≠ ${d.produk}`} />
            ) : (
              <>
                <StatusBanner {...volumeBanner(tableResult, 'Volume dari tabel kalibrasi', null)} />
                <CekSilang
                  nilai={selisihTabel}
                  batas={rules.batasAtgTabelL}
                  satuan=" L"
                  digit={1}
                  judulOk={`Volume ${sumber} sesuai tabel kalibrasi`}
                  judulLebih={`Volume ${sumber} tidak sesuai tinggi ${sumber}`}
                  saran={`Periksa kembali tinggi & volume yang disalin dari ${step.id === 'atg_before' ? 'layar ATG' : 'Tank Delivery Report P-Insyst'}`}
                  detail={`${sumber} ${formatLiter(parseAngka(reading.volume) ?? 0, 1)} vs tabel, selisih ${formatSigned(selisihTabel ?? 0, 1, ' L')}`}
                />
              </>
            )}
          </Section>
          )}
          <TotalisatorSection {...props} fase={step.id === 'atg_before' ? 'awal' : 'akhir'} />
          {step.id === 'atg_after' && (
            <Section>
              <Ladder
                rows={[
                  [x.sumberStokAwal === 'pinsyst' ? 'Stok awal (Tank Delivery Report)' : 'Stok awal (ATG)', formatLiter(x.stokAwal ?? 0)],
                  ['Volume DO diterima', formatLiter(x.volumeDO ?? 0)],
                  ['Penjualan selama bongkar', formatLiter(x.penjualan)],
                  ['Stok akhir teoritis', formatLiter(x.stokTeoritis ?? 0)],
                  ['Stok akhir (Tank Delivery Report)', x.realStok !== null ? formatLiter(x.realStok) : '-'],
                ]}
                total={['Gain / loss', x.gainLoss !== null ? `${formatSigned(x.gainLoss, 0, ' L')} (${formatSigned(x.gainLossPct ?? 0, 2, '%')})` : '-']}
              />
            </Section>
          )}
          {step.id === 'atg_after' && (
            <Section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-body-lg font-bold text-on-surface">Penerimaan Tank Delivery Report</h3>
                <InfoPop judul="Penerimaan Tank Delivery Report">
                  <p>Salin angka penerimaan (delivery) dari Tank Delivery Report.</p>
                  <p>Angka ini dibandingkan dengan stok akhir − stok awal + penjualan.</p>
                </InfoPop>
              </div>
              <div className="flex flex-col gap-space-md">
                <Field label="Penerimaan" htmlFor="pinsyst">
                  <Num id="pinsyst" suffix="L" bahaya={lewat(x.cek.pinsyst, rules.batasPinsystL)} value={d.penerimaanPinsyst ?? ''} onChange={(v) => setData({ penerimaanPinsyst: v })} />
                </Field>
                <Field label="Penerimaan hitung" htmlFor="terima-atg">
                  <Fixed id="terima-atg" value={x.terimaAktual !== null ? formatLiter(x.terimaAktual, 0) : ''} placeholder="isi stok awal & akhir dulu" />
                </Field>
              </div>
              <CekSilang
                nilai={x.cek.pinsyst}
                batas={rules.batasPinsystL}
                satuan=" L"
                judulOk="Penerimaan sesuai stok awal & akhir"
                judulLebih="Penerimaan berbeda dengan stok akhir − awal"
                saran="Cocokkan kembali angka penerimaan, stok awal, dan stok akhir dari Tank Delivery Report"
              />
            </Section>
          )}
        </>
      )
    }

    case 'safety':
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <CheckRow checked={d.safetyApar} onChange={(v) => setData({ safetyApar: v })}>
              APAR DCP minimal 9 kg tersedia di area bongkar
            </CheckRow>
            <CheckRow checked={d.safetyArde} onChange={(v) => setData({ safetyArde: v })}>
              Kabel arde (grounding) terpasang
            </CheckRow>
            <CheckRow checked={d.safetyAtribut} onChange={(v) => setData({ safetyAtribut: v })}>
              Petugas menggunakan atribut safety
            </CheckRow>
          </Section>
        </>
      )

    case 'segel':
      return <SegelStep {...props} />

    case 'dip_before':
    case 'dip_after': {
      const key = step.id === 'dip_before' ? 'dipBeforeMm' : 'dipAfterMm'
      const result = step.id === 'dip_before' ? x.dipBefore : x.dipAfter
      const atgVol = step.id === 'dip_before' ? x.stokAwal : x.realStok
      const atgTinggi = parseAngka(step.id === 'dip_before' ? d.atgBefore.tinggi : d.atgAfter.tinggi)
      const selMm = step.id === 'dip_before' ? x.cek.dipAtgMmBefore : x.cek.dipAtgMmAfter
      const selL = step.id === 'dip_before' ? x.cek.dipAtgLBefore : x.cek.dipAtgLAfter
      const lebih = step.id === 'dip_before' ? lewat(selMm, rules.batasDipAtgMm) : lewat(selL, rules.batasDipAtgL)
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <div className="flex flex-col gap-space-md">
              <Field label={`Deepstick · ${x.tank ? x.tank.label : 'tangki belum dipilih'}`} htmlFor={key}>
                <Num id={key} suffix="mm" bahaya={lebih} value={d[key]} onChange={(v) => setData({ [key]: v })} />
              </Field>
              <Field label="Pembanding ATG" htmlFor={`${key}-atg`}>
                <Fixed id={`${key}-atg`} value={atgTinggi !== null ? `${formatNumber(atgTinggi)} mm · ${atgVol !== null ? formatLiter(atgVol, 0) : '-'}` : ''} placeholder="isi tahap ATG" />
              </Field>
            </div>
            <StatusBanner {...volumeBanner(result, 'Volume dari tabel kalibrasi', atgVol, 'dengan ATG')} />
            {step.id === 'dip_before' ? (
              <CekSilang
                nilai={selMm}
                batas={rules.batasDipAtgMm}
                satuan=" mm"
                judulOk="Deepstick sesuai tinggi ATG"
                judulLebih={`Deepstick selisih lebih dari ${rules.batasDipAtgMm} mm dengan ATG`}
                saran="Ulangi deepstick tangki pendam dan periksa tinggi ATG"
              />
            ) : (
              <CekSilang
                nilai={selL}
                batas={rules.batasDipAtgL}
                satuan=" L"
                digit={1}
                judulOk="Volume deepstick sesuai ATG"
                judulLebih={`Volume deepstick selisih lebih dari ${rules.batasDipAtgL} L dengan ATG`}
                saran="Ulangi deepstick tangki pendam dan periksa pembacaan ATG"
                detail={`Selisih ${formatSigned(selL ?? 0, 1, ' L')}${selMm !== null ? ` (${formatSigned(selMm, 0, ' mm')})` : ''}`}
              />
            )}
            {step.id === 'dip_after' && (
              <Ladder
                rows={[
                  ['Penerimaan menurut deepstick', x.diterimaDip !== null ? formatLiter(x.diterimaDip, 1) : '-'],
                  ['Volume DO', formatLiter(x.volumeDO ?? 0)],
                ]}
                total={['Gain / loss (deepstick)', x.gainLossDip !== null ? formatSigned(x.gainLossDip, 1, ' L') : '-']}
              />
            )}
          </Section>
          {step.id === 'dip_after' && <SignersSection report={report} setData={setData} readOnly={props.readOnly} keys={['penerima', 'security', 'supir']} />}
        </>
      )
    }

    case 'water':
      return (
        <>
          <StepPhotos {...props} only={['water']} />
          <Section>
            <span className="text-body-md font-semibold text-on-surface">Hasil pasta air</span>
            <div className="grid grid-cols-2 gap-space-sm">
              <Button size="lg" variant={d.airNihil === true ? 'primary' : 'glass'} onClick={() => setData({ airNihil: true })}>
                <CircleCheck aria-hidden="true" />
                Nihil
              </Button>
              <Button size="lg" variant={d.airNihil === false ? 'danger' : 'glass'} onClick={() => setData({ airNihil: false })}>
                <TriangleAlert aria-hidden="true" />
                Ada air
              </Button>
            </div>
            {d.airNihil === true && <StatusBanner tone="success" title="Water content nihil" detail="Pasta tidak berubah warna" />}
            {d.airNihil === false && (
              <>
                <StatusBanner tone="error" title="Terdapat air di kompartemen" detail="Lakukan draining dulu, lalu lampirkan fotonya" />
                <PhotoSlot
                  label="Foto proses draining"
                  photos={report.photos.draining ?? []}
                  busy={props.photoBusy === 'draining'}
                  disabled={props.readOnly}
                  srcOf={props.srcOf}
                  onAdd={(files) => props.addPhotos('draining', files)}
                  onRemove={(i) => props.removePhoto('draining', i)}
                  onBeforePick={props.beforePick}
                />
              </>
            )}
          </Section>
        </>
      )

    case 'dip_mt': {
      const setDip = (id: string, dipAktual: string) => setData({ compartments: d.compartments.map((c) => (c.id === id ? { ...c, dipAktual } : c)) })
      return (
        <>
          <StepPhotos {...props} />
          {x.compartments.map((c) => (
            <Section key={c.id}>
              <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Kompartemen {c.no}</span>
              <div className="flex flex-col gap-space-md">
                <Field label="Acuan T2 buku tera" htmlFor={`tera-fix-${c.id}`}>
                  <Input
                    id={`tera-fix-${c.id}`}
                    numeric
                    readOnly
                    tabIndex={-1}
                    suffix="mm"
                    value={c.tinggiTera}
                    placeholder="dari buku tera"
                    className="border border-dashed border-sky-300 bg-sky-50 shadow-none [&_input]:text-sky-900"
                  />
                </Field>
                <Field label="Hasil deepstick" htmlFor={`dip-${c.id}`}>
                  <Num id={`dip-${c.id}`} suffix="mm" bahaya={c.outOfLimit || lewat(c.estLiter, rules.batasLossL)} value={c.dipAktual} onChange={(v) => setDip(c.id, v)} />
                </Field>
              </div>
              <StatusBanner
                {...(c.selisihMm === null
                  ? IDLE
                  : {
                      tone: (c.outOfLimit || lewat(c.estLiter, rules.batasLossL) ? 'error' : 'success') as BannerTone,
                      title: c.outOfLimit
                        ? `Kurang lebih dari ${rules.teraToleranceMm} mm`
                        : lewat(c.estLiter, rules.batasLossL)
                          ? `Selisih di atas ${rules.batasLossL} L, periksa kembali deepstick & kepekaan`
                          : 'Sesuai tinggi T2 buku tera',
                      detail: `Selisih ${formatSigned(c.selisihMm, 0, ' mm')}${c.estLiter !== null ? ` ≈ ${formatSigned(c.estLiter, 1, ' L')}` : ''}`,
                    })}
              />
            </Section>
          ))}
          {x.transportLoss !== null && (
            <Section>
              <CekSilang
                nilai={x.transportLoss}
                batas={rules.batasLossL}
                satuan=" L"
                digit={1}
                judulOk="Total transport gain/loss wajar"
                judulLebih={`Transport gain/loss di atas ${rules.batasLossL} L`}
                saran="Periksa kembali deepstick kompartemen, tinggi T2, dan kepekaan buku tera"
                detail={`Total ${formatSigned(x.transportLoss, 1, ' L')}`}
              />
            </Section>
          )}
          {x.teraOutOfLimit && <ApprovalCard {...props} />}
        </>
      )
    }

    case 'sampel':
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <CheckRow checked={d.sampelSesuai} onChange={(v) => setData({ sampelSesuai: v })}>
              Sampel minyak kompartemen sesuai (warna & kejernihan sesuai produk)
            </CheckRow>
          </Section>
        </>
      )

    case 'density':
      return <DensityStep {...props} />

    case 'hose':
      return (
        <>
          <StepPhotos {...props} />
          <Section>
            <CheckRow checked={d.fillportSesuai} onChange={(v) => setData({ fillportSesuai: v })}>
              Hose MT terpasang baik pada fillport yang sesuai produk ({d.produk || '-'} ke {x.tank ? x.tank.label : 'tangki belum dipilih'})
            </CheckRow>
          </Section>
        </>
      )

    default:
      return <StepPhotos {...props} />
  }
}

/** Kompartemen diurutkan menurut nomornya (angka dulu, lalu teks). */
const urutKomp = <T extends { no: string }>(list: T[]) =>
  [...list].sort((a, b) => (Number(a.no) || Infinity) - (Number(b.no) || Infinity) || a.no.localeCompare(b.no))

function LoStep(props: StepProps) {
  const { report, evaluation, setData, plans, usedLoIds, settings } = props
  const d = report.data
  const x = evaluation.derived
  const plan = plans.find((p) => p.id === d.planId) ?? null
  // LO milik laporan ini tetap dapat dipilih walau statusnya sudah Delivered.
  const own = (lo: PlanLo) => usedLoIds.get(lo.id)?.id === report.id
  const selectable = plans
    .filter((p) => p.id === d.planId || (p.noSO.trim() && p.los.some((lo) => loPickable(lo, usedLoIds))))
    .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))

  const selectPlan = (planId: string) => {
    const p = plans.find((pl) => pl.id === planId)
    setData({ planId, noSO: p?.noSO ?? '', shipTo: p?.shipTo || d.shipTo, loIds: [], noLOs: [], produk: '', volumeDO: '', segelLO: [], tankId: '' })
  }
  const toggleLo = (lo: PlanLo, checked: boolean) => {
    const loIds = checked ? [...d.loIds, lo.id] : d.loIds.filter((id) => id !== lo.id)
    const picked = plan!.los.filter((l) => loIds.includes(l.id))
    const produk = picked[0]?.produk ?? ''
    const nozzles = settings.nozzles.filter((n) => n.produk === produk)
    // Ship To per produk dari Profil (bila ada), selain itu dari permintaan MS2.
    const shipTo = (produk && settings.shipTo?.[produk]) || plan!.shipTo || d.shipTo
    setData({
      loIds,
      noLOs: picked.map((l) => l.noLO),
      produk,
      shipTo,
      soldTo: d.soldTo || settings.soldTo || '',
      volumeDO: picked.length ? String(picked.reduce((s, l) => s + l.volume, 0)) : '',
      segelLO: [...new Set(picked.flatMap((l) => l.segel))],
      tankId: produk !== d.produk ? (tankForProduk(produk)?.id ?? '') : d.tankId,
      totalisator: produk !== d.produk ? nozzles.map((n) => ({ nozzleId: n.id, nozzle: n.nama, awal: '', akhir: '' })) : d.totalisator,
    })
  }
  // Nomor LO di laporan mengikuti Plan (mis. setelah nomor LO diubah karena pindah station).
  const noLOsPlan = plan ? plan.los.filter((l) => d.loIds.includes(l.id)).map((l) => l.noLO) : null
  const kunciPlan = noLOsPlan?.join('|')
  useEffect(() => {
    if (!props.readOnly && noLOsPlan && kunciPlan !== d.noLOs.join('|')) setData({ noLOs: noLOsPlan })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunciPlan])
  const navigate = useNavigate()
  const app = useApp()

  // Input manual: SO/LO belum ada di Plan Pengiriman. Nomor diketik, produk dipilih; tidak mengubah status LO di Plan.
  const manual = !!d.soManual
  const setMode = (m: 'plan' | 'manual') => {
    if ((m === 'manual') === manual) return
    setData(
      m === 'manual'
        ? { soManual: true, planId: '', loIds: [], noSO: '', noLOs: [], segelLO: [] }
        : { soManual: false, planId: '', loIds: [], noSO: '', noLOs: [], produk: '', volumeDO: '', segelLO: [], tankId: '' },
    )
  }
  const setProdukManual = (produk: string) => {
    if (produk === d.produk) return
    const nozzles = settings.nozzles.filter((n) => n.produk === produk)
    setData({
      produk,
      shipTo: settings.shipTo?.[produk] || d.shipTo,
      soldTo: d.soldTo || settings.soldTo || '',
      tankId: tankForProduk(produk)?.id ?? '',
      totalisator: nozzles.map((n) => ({ nozzleId: n.id, nozzle: n.nama, awal: '', akhir: '' })),
    })
  }
  const bersih = (v: string) => v.replace(/\s+/g, '').trim()
  // Nomor LO manual yang sudah dipakai laporan lain atau ada di Plan (sebaiknya dipilih dari Plan).
  const loDipakai = manual
    ? d.noLOs.filter((no) => app.reports.some((r) => r.id !== report.id && r.status !== 'draft' && (r.noLOs ?? []).includes(no)))
    : []
  const loDiPlan = manual ? d.noLOs.filter((no) => plans.some((p) => p.los.some((lo) => lo.status !== 'deleted' && lo.noLO.trim() === no))) : []

  const konfirmasi = useKonfirmasi()
  // Pilih kompartemen 1-6 dengan ketuk; nomor lain dari laporan lama tetap tampil agar bisa dilepas.
  const pilihanKomp = [...new Set(['1', '2', '3', '4', '5', '6', ...urutKomp(d.compartments).map((c) => c.no.trim()).filter(Boolean)])]
  const toggleComp = async (no: string) => {
    const ada = d.compartments.find((c) => c.no.trim() === no)
    if (!ada) {
      setData({ compartments: urutKomp([...d.compartments, newCompartment(no)]) })
      return
    }
    const terisi = [ada.tinggiTera, ada.kapasitas, ada.kepekaan, ada.dipAktual, ada.noSegel].some((v) => v?.trim()) || d.densityTests.some((t) => t.kompartemenId === ada.id && (t.densityObs || t.suhu))
    if (terisi && !(await konfirmasi({ jenis: 'hapus', judul: `Lepas kompartemen ${no}?`, pesan: <>Data <b>kompartemen {no}</b> (deepstick, segel, density) ikut terhapus.</>, ya: 'Ya, lepas' }))) return
    setData({ compartments: d.compartments.filter((c) => c.id !== ada.id), densityTests: d.densityTests.filter((t) => t.kompartemenId !== ada.id) })
  }

  const depotBanner = x.depotCalc
    ? x.d15Depot !== null && Math.abs(x.d15Depot - x.depotCalc.value) > 0.0005
      ? { tone: 'error' as BannerTone, title: 'Density std. 15 °C dokumen berbeda dari hitungan', detail: `Hitungan ${formatDensity(x.depotCalc.value)}, dokumen ${formatDensity(x.d15Depot)}` }
      : { tone: 'success' as BannerTone, title: `Hitungan Density std. 15 °C depot ${formatDensity(x.depotCalc.value)}`, detail: METHOD_LABEL[x.depotCalc.method] }
    : { tone: 'idle' as BannerTone, title: 'Isi density & suhu OBS depot untuk cek Density std. 15 °C' }

  return (
    <>
      <StepPhotos {...props} />
      <Section>
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Nomor SO & LO</span>
        {!props.readOnly && (
          <Choice
            label="Sumber nomor SO & LO"
            value={manual ? 'manual' : 'plan'}
            onChange={setMode}
            options={[
              { value: 'plan', label: 'Pilih dari Plan' },
              { value: 'manual', label: 'Input manual' },
            ]}
          />
        )}
        {manual ? (
          <>
            <Field label="Nomor SO" htmlFor="so-manual">
              <Input id="so-manual" autoComplete="off" inputMode="numeric" placeholder="Ketik nomor SO" value={d.noSO} onChange={(e) => setData({ noSO: bersih(e.target.value) })} />
            </Field>
            <Field label="Nomor LO" htmlFor="lo-manual" hint="Ketik lalu tekan Enter / Tambah. Bisa lebih dari satu LO.">
              <TagInput id="lo-manual" values={d.noLOs} onChange={(v) => setData({ noLOs: v.map(bersih).filter(Boolean) })} placeholder="Ketik nomor LO" />
            </Field>
            <Field label="Produk" htmlFor="produk-manual">
              <Select value={d.produk} onValueChange={setProdukManual}>
                <SelectTrigger id="produk-manual">
                  <SelectValue placeholder="Pilih produk" />
                </SelectTrigger>
                <SelectContent>
                  {PRODUK_OPTIONS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {loDipakai.length > 0 && (
              <StatusBanner tone="error" title={`LO ${loDipakai.join(', ')} sudah dipakai laporan bongkaran lain`} detail="Periksa kembali nomor LO pada dokumen MT." />
            )}
            {loDiPlan.length > 0 && (
              <StatusBanner tone="warn" title={`LO ${loDiPlan.join(', ')} ada di Plan Pengiriman`} detail="Sebaiknya pilih dari Plan agar status Tracking LO ikut diperbarui." />
            )}
            <span className="text-body-sm text-on-surface-variant">Input manual tidak mengubah Tracking LO.</span>
          </>
        ) : plans.length === 0 ? (
          <StatusBanner tone="warn" title="Belum ada SO siap dibongkar" detail="Pilih Input manual, atau isi dulu di menu Input, Plan Pengiriman." />
        ) : (
          <Field label="Nomor SO" htmlFor="so">
            <Select value={d.planId} onValueChange={selectPlan}>
              <SelectTrigger id="so">
                <SelectValue placeholder="Pilih SO yang datang" />
              </SelectTrigger>
              <SelectContent>
                {selectable.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    SO {p.noSO}, {p.supplyPoint || '-'}, kirim {formatTanggalIso(p.tanggal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {plan && !manual && (
          <div className="flex flex-col gap-space-xs">
            <span className="text-body-md font-semibold text-on-surface">Nomor LO yang datang</span>
            {/* LO yang sudah selesai dibongkar / dipakai laporan lain tidak ditampilkan lagi. */}
            {plan.los.filter((lo) => d.loIds.includes(lo.id) || own(lo) || loPickable(lo, usedLoIds)).length === 0 && (
              <span className="text-body-sm text-on-surface-variant">Semua LO di SO ini sudah dibongkar.</span>
            )}
            {plan.los.filter((lo) => d.loIds.includes(lo.id) || own(lo) || loPickable(lo, usedLoIds)).map((lo) => {
              const checked = d.loIds.includes(lo.id)
              const mine = own(lo)
              const st = loStatus(lo, usedLoIds)
              const blocked = !checked && !mine && !loPickable(lo, usedLoIds)
              const lainProduk = !checked && !!d.produk && d.loIds.length > 0 && lo.produk !== d.produk
              return (
                <div key={lo.id} className="flex flex-col gap-1">
                  <CheckRow checked={checked} disabled={blocked || lainProduk} onChange={(v) => toggleLo(lo, v)}>
                    <span className="tabular font-semibold">{lo.noLO ? `LO ${lo.noLO}` : 'LO belum terbit'}</span>, {lo.produk} {formatLiter(lo.volume)}
                    {lo.noLOLama && (
                      <span className="tabular text-on-surface-variant">
                        {' '}
                        (pindah station dari LO {lo.noLOLama}
                        {lo.supplyPointLama ? `, ${lo.supplyPointLama}` : ''})
                      </span>
                    )}
                    {blocked && <span className="text-on-surface-variant">. Status {loStatusMeta(st).label}</span>}
                    {lainProduk && <span className="text-on-surface-variant">. Produk berbeda, bongkar terpisah</span>}
                  </CheckRow>
                  {checked && !props.readOnly && (
                    <Button variant="soft" size="sm" className="self-start" onClick={() => plan && navigate(`/input/${encodeURIComponent(props.report.id)}/lo/${encodeURIComponent(plan.id)}/${encodeURIComponent(lo.id)}`)}>
                      <Repeat aria-hidden="true" />
                      Ubah nomor LO / pindah station
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <div className="flex flex-col gap-space-md">
          <Field label="Tanggal datang" htmlFor="tgl-datang">
            <Input id="tgl-datang" type="date" value={d.tanggalDatang} onChange={(e) => setData({ tanggalDatang: e.target.value })} />
          </Field>
          <Field label="Jam datang" htmlFor="jam-datang">
            <Input id="jam-datang" type="time" value={d.jamDatang} onChange={(e) => setData({ jamDatang: e.target.value })} />
          </Field>
        </div>
        <span className="text-body-sm text-on-surface-variant">
          Tercatat sebagai bongkaran <b className="text-on-surface">{shiftLabel(x.shift)}</b>
        </span>
      </Section>


      <Section>
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Data LO mobil tangki</span>
        <div className="inset-field tabular rounded-md px-3.5 py-3 text-body-md text-on-surface">MT {d.nopol || '-'}</div>
        <Field label="Nama lengkap driver" htmlFor="driver">
          <Input id="driver" autoComplete="off" value={d.namaDriver} onChange={(e) => setData({ namaDriver: e.target.value })} />
        </Field>
        <Field label="Perusahaan pengangkut" htmlFor="pengangkut">
          <Input id="pengangkut" autoComplete="off" value={d.perusahaanPengangkut} onChange={(e) => setData({ perusahaanPengangkut: e.target.value })} />
        </Field>
        <div className="flex flex-col gap-space-md">
          <Field label="No. Sold To" htmlFor="soldto">
            <Input id="soldto" autoComplete="off" inputMode="numeric" placeholder="dari Profil" value={d.soldTo} onChange={(e) => setData({ soldTo: e.target.value })} />
          </Field>
          <Field label="No. Ship To" htmlFor="shipto">
            <Input id="shipto" autoComplete="off" inputMode="numeric" placeholder="otomatis per produk" value={d.shipTo} onChange={(e) => setData({ shipTo: e.target.value })} />
          </Field>
          <Field label="Produk" htmlFor="lo-produk">
            <Fixed id="lo-produk" value={d.produk} placeholder={manual ? 'pilih di atas' : 'dari SO'} />
          </Field>
          <Field label="Nomor SO" htmlFor="lo-so">
            <Fixed id="lo-so" value={d.noSO} placeholder={manual ? 'input manual' : 'dari Plan'} />
          </Field>
          <Field label="Nomor LO" htmlFor="lo-lo">
            <Fixed id="lo-lo" value={d.noLOs.join(', ')} placeholder={manual ? 'input manual' : 'dari Plan'} />
          </Field>
        </div>
        <Field label="Volume DO" htmlFor="volumedo" hint={d.loIds.length ? 'Terisi dari volume LO di Plan.' : manual ? 'Isi sesuai dokumen DO/LO.' : undefined}>
          <Num id="volumedo" suffix="L" value={d.volumeDO} onChange={(v) => setData({ volumeDO: v })} />
        </Field>
      </Section>

      <Section>
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Density depot & keberangkatan</span>
        <div className="flex flex-col gap-space-md">
          <Field label="Density OBS depot" htmlFor="dobs-depot" hint="Contoh: 0,7450">
            <Num id="dobs-depot" value={d.densityObsDepot} onChange={(v) => setData({ densityObsDepot: v })} />
          </Field>
          <Field label="Suhu OBS depot" htmlFor="suhu-depot" hint="Contoh: 30,0">
            <Num id="suhu-depot" suffix="°C" value={d.suhuObsDepot} onChange={(v) => setData({ suhuObsDepot: v })} />
          </Field>
        </div>
        <Field label="Density std. 15 °C (dokumen DO)" htmlFor="d15-depot" hint="Contoh: 0,7567 (4 desimal)">
          <Num id="d15-depot" value={d.density15Depot} onChange={(v) => setData({ density15Depot: v })} />
        </Field>
        <StatusBanner {...depotBanner} />
        <div className="flex flex-col gap-space-md">
          <Field label="Tanggal keluar depot" htmlFor="tgl-keluar">
            <Input id="tgl-keluar" type="date" value={d.tanggalKeluar} onChange={(e) => setData({ tanggalKeluar: e.target.value })} />
          </Field>
          <Field label="Jam keluar depot" htmlFor="jam-keluar">
            <Input id="jam-keluar" type="time" value={d.jamKeluar} onChange={(e) => setData({ jamKeluar: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section>
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Kompartemen yang dibongkar</span>
        <span className="text-body-sm text-on-surface-variant">Ketuk nomor kompartemen sesuai dokumen LO. Bisa lebih dari satu.</span>
        <div role="group" aria-label="Pilih kompartemen" className="grid grid-cols-6 gap-space-xs">
          {pilihanKomp.map((no) => {
            const c = d.compartments.find((k) => k.no.trim() === no)
            return (
              <button
                key={no}
                type="button"
                aria-pressed={!!c}
                disabled={props.readOnly}
                onClick={() => void toggleComp(no)}
                className={cn(
                  'tabular flex min-h-11 items-center justify-center rounded-md text-body-lg font-bold transition-colors duration-200',
                  c ? 'bg-primary text-on-primary shadow-sm' : 'inset-field text-on-surface-variant',
                )}
              >
                {no}
              </button>
            )
          })}
        </div>
        <span className="text-body-sm text-on-surface-variant">
          {d.compartments.length ? `Terpilih: kompartemen ${urutKomp(d.compartments).map((c) => c.no || '-').join(', ')}` : 'Belum ada kompartemen dipilih'}
        </span>
      </Section>
    </>
  )
}

function DensityStep(props: StepProps) {
  const { report, evaluation, setData, rules } = props
  const d = report.data
  const x = evaluation.derived
  const setTest = (id: string, patch: Partial<ReportData['densityTests'][number]>) =>
    setData({ densityTests: d.densityTests.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
  const addTest = () => {
    const untested = d.compartments.find((c) => !d.densityTests.some((t) => t.kompartemenId === c.id))
    setData({ densityTests: [...d.densityTests, newDensityTest((untested ?? d.compartments[0])?.id ?? '')] })
  }
  return (
    <>
      <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
        <div className="flex items-center justify-between gap-2">
          <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Density std. 15 °C dokumen DO depot</span>
          <Pill tone="cyan">Toleransi ±{String(rules.densityTolerance).replace('.', ',')}</Pill>
        </div>
        <span className="tabular text-numeric-lg font-bold text-on-surface">{formatDensity(x.d15Depot)}</span>
        <span className="text-body-sm text-on-surface-variant">
          {d.produk || 'Produk'}. Selisih di atas toleransi menghentikan pembongkaran.
        </span>
      </GlassCard>
      <StepPhotos {...props} />
      {x.densityResults.map((r, i) => (
        <Section key={r.id}>
          <div className="flex items-center justify-between gap-2">
            <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Pengukuran {i + 1}</span>
            <Button variant="ghost" size="icon" aria-label="Hapus pengukuran" onClick={() => setData({ densityTests: d.densityTests.filter((t) => t.id !== r.id) })}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          <Field label="Kompartemen">
            <Select value={r.kompartemenId} onValueChange={(v) => setTest(r.id, { kompartemenId: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih kompartemen" />
              </SelectTrigger>
              <SelectContent>
                {d.compartments.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    Kompartemen {c.no || '-'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="flex flex-col gap-space-md">
            <Field label="Density observasi" htmlFor={`dobs-${r.id}`} hint="Contoh: 0,7452">
              <Num id={`dobs-${r.id}`} value={r.densityObs} onChange={(v) => setTest(r.id, { densityObs: v })} />
            </Field>
            <Field label="Suhu observasi" htmlFor={`dsuhu-${r.id}`} hint="Contoh: 30,5">
              <Num id={`dsuhu-${r.id}`} suffix="°C" value={r.suhu} onChange={(v) => setTest(r.id, { suhu: v })} />
            </Field>
          </div>
          <Ladder
            rows={[
              ['Density std. 15 °C (ASTM 53)', r.d15 ? formatDensity(r.d15.value) : '-'],
              ['Density std. 15 °C dokumen depot', formatDensity(x.d15Depot)],
            ]}
            total={['Selisih', r.selisih !== null ? formatDensitySigned(r.selisih) : '-']}
          />
          <StatusBanner
            {...(r.ok === null
              ? IDLE
              : {
                  tone: (r.ok ? 'success' : 'error') as BannerTone,
                  title: r.ok ? 'Density sesuai' : 'Anomali density, bongkar dihentikan',
                  detail: r.d15 ? METHOD_LABEL[r.d15.method] : undefined,
                })}
          />
        </Section>
      ))}
      <Button variant="glass" size="pill" className="self-center" onClick={addTest}>
        <Plus aria-hidden="true" />
        Tambah pengukuran
      </Button>
      <DensityBagikan report={report} x={x} rules={rules} />
    </>
  )
}

function ApprovalCard({ report, setData, settings, rules, evaluation }: StepProps) {
  const d = report.data
  const [form, setForm] = useState({ nama: '', jabatan: '', alasan: '', pin: '' })
  const [error, setError] = useState('')
  if (d.teraApproval) {
    return (
      <Section>
        <StatusBanner tone="success" title={`Diizinkan: ${d.teraApproval.nama}`} detail={`${d.teraApproval.jabatan}, ${new Date(d.teraApproval.waktu).toLocaleString('id-ID')}`} />
        <span className="text-body-sm text-on-surface-variant">Alasan: {d.teraApproval.alasan}</span>
        <Button variant="glass" size="pill" className="self-start" onClick={() => setData({ teraApproval: null })}>
          Batalkan izin
        </Button>
      </Section>
    )
  }
  const approve = () => {
    if (!form.nama.trim() || !form.jabatan.trim() || !form.alasan.trim()) return setError('Isi nama, jabatan, dan alasan.')
    if (settings.pinPenanggungJawab && form.pin !== settings.pinPenanggungJawab) return setError('PIN penanggung jawab salah.')
    setData({
      teraApproval: {
        nama: form.nama.trim(),
        jabatan: form.jabatan.trim(),
        alasan: form.alasan.trim(),
        waktu: new Date().toISOString(),
        snapshot: evaluation.derived.compartments.map((c) => ({ no: c.no, selisihMm: c.selisihMm })),
      },
    })
  }
  return (
    <GlassCard level={3} className="flex flex-col gap-space-md p-space-md">
      <div className="flex flex-col gap-0.5">
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-error">Butuh izin penanggung jawab</span>
        <span className="text-body-sm text-on-surface-variant">Kekurangan melebihi {formatNumber(rules.teraToleranceMm)} mm. Proses lanjut hanya atas izin atasan petugas.</span>
      </div>
      <Field label="Nama penanggung jawab" htmlFor="izin-nama">
        <Input id="izin-nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
      </Field>
      <Field label="Jabatan" htmlFor="izin-jabatan">
        <Input id="izin-jabatan" placeholder="Pengawas / Manager SPBU" value={form.jabatan} onChange={(e) => setForm({ ...form, jabatan: e.target.value })} />
      </Field>
      {settings.pinPenanggungJawab && (
        <Field label="PIN" htmlFor="izin-pin">
          <Input id="izin-pin" type="password" inputMode="numeric" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
        </Field>
      )}
      <Field label="Alasan" htmlFor="izin-alasan">
        <Textarea id="izin-alasan" rows={2} value={form.alasan} onChange={(e) => setForm({ ...form, alasan: e.target.value })} />
      </Field>
      {error && <span className="text-body-sm font-semibold text-error">{error}</span>}
      <Button size="pill" onClick={approve}>
        Beri izin lanjut
      </Button>
    </GlassCard>
  )
}

/** Totalisator nozzle produk ini: awal di tahap ATG sebelum, akhir di tahap ATG setelah. */
function TotalisatorSection({ report, setData, settings, evaluation, readOnly, fase }: StepProps & { fase: 'awal' | 'akhir' }) {
  const d = report.data
  const rows = d.totalisator
  const configured = settings.nozzles.filter((n) => n.produk === d.produk)
  const setRow = (i: number, patch: Partial<Totalisator>) => setData({ totalisator: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const results = evaluation.derived.totalisator
  return (
    <Section>
      <div className="flex flex-col">
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Penjualan selama pembongkaran</span>
        <span className="text-body-sm text-on-surface-variant">
          {fase === 'awal' ? 'Catat totalisator awal setiap nozzle ' : 'Catat totalisator akhir setiap nozzle '}
          {d.produk || 'produk ini'}.
        </span>
      </div>
      {rows.length === 0 && (
        <span className="text-body-sm text-on-surface-variant">
          {configured.length ? 'Nozzle belum dimuat untuk bongkaran ini.' : 'Belum ada nozzle untuk produk ini di Pengaturan. Tambahkan manual bila ada penjualan saat bongkar.'}
        </span>
      )}
      {rows.map((r, i) => (
        <div key={r.nozzleId} className="flex flex-col gap-space-xs rounded-md bg-surface-container-low p-space-sm">
          {r.nozzleId.startsWith('manual') && !readOnly ? (
            <Field label="Nozzle" htmlFor={`nz-${r.nozzleId}`}>
              <Input id={`nz-${r.nozzleId}`} value={r.nozzle} placeholder="Nozzle 1" onChange={(e) => setRow(i, { nozzle: e.target.value })} />
            </Field>
          ) : (
            <div className="flex min-h-12 flex-col justify-center">
              <span className="text-body-md font-semibold text-on-surface">{r.nozzle}</span>
              {fase === 'akhir' && results[i]?.jual !== null && (
                <span className="tabular text-body-sm text-on-surface-variant">Terjual {formatLiter(results[i].jual ?? 0, 2)}</span>
              )}
            </div>
          )}
          <Field label={fase === 'awal' ? 'Totalisator awal' : 'Totalisator akhir'} htmlFor={`tot-${fase}-${r.nozzleId}`}>
            <Num id={`tot-${fase}-${r.nozzleId}`} value={fase === 'awal' ? r.awal : r.akhir} onChange={(v) => setRow(i, fase === 'awal' ? { awal: v } : { akhir: v })} />
          </Field>
        </div>
      ))}
      {!readOnly && (
        <div className="flex flex-wrap gap-space-xs">
          {configured.length > 0 && rows.length === 0 && (
            <Button variant="soft" size="sm" onClick={() => setData({ totalisator: configured.map((n) => ({ nozzleId: n.id, nozzle: n.nama, awal: '', akhir: '' })) })}>
              Muat nozzle {d.produk}
            </Button>
          )}
          {fase === 'awal' && (
            <Button variant="soft" size="sm" onClick={() => setData({ totalisator: [...rows, { nozzleId: genId('manual'), nozzle: `Nozzle ${rows.length + 1}`, awal: '', akhir: '' }] })}>
              <Plus aria-hidden="true" />
              Nozzle
            </Button>
          )}
          {fase === 'awal' && rows.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setData({ totalisator: rows.slice(0, -1) })}>
              <Trash2 aria-hidden="true" />
              Hapus terakhir
            </Button>
          )}
        </div>
      )}
      {fase === 'akhir' && rows.length > 0 && (
        <Ladder rows={[]} total={['Total penjualan', formatLiter(evaluation.derived.penjualan, 2)]} />
      )}
    </Section>
  )
}

/** Tahap segel: satu foto atas & bawah, nomor segel tiap kompartemen dicocokkan dengan data LO. */
function SegelStep(props: StepProps) {
  const { report, setData } = props
  const d = report.data
  const daftar = d.segelLO
  const setSegel = (id: string, noSegel: string) => setData({ compartments: d.compartments.map((c) => (c.id === id ? { ...c, noSegel } : c)) })
  const asing = d.compartments.filter((c) => c.noSegel.trim() && daftar.length > 0 && !daftar.includes(c.noSegel.trim()))
  return (
    <>
      <div role="note" className="flex flex-col gap-space-xs rounded-lg border border-error/40 bg-error-container/60 p-space-md">
        <span className="flex items-center gap-space-xs text-body-md font-bold text-on-error-container">
          <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-error" />
          Cocokkan nomor segel dengan dokumen LO
        </span>
        {daftar.length ? (
          <span className="tabular text-body-md font-semibold text-on-error-container">{daftar.join(', ')}</span>
        ) : (
          <span className="text-body-sm text-on-error-container">Cocokkan nomor segel tiap kompartemen langsung dengan nomor segel di dokumen LO fisik.</span>
        )}
        <span className="text-body-sm text-on-error-container">Segel rusak atau nomor berbeda: hentikan bongkar dan hubungi pengawas.</span>
      </div>
      <StepPhotos {...props} />
      <Section>
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">Nomor segel per kompartemen</span>
        <datalist id="segel-lo">
          {daftar.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="flex flex-col gap-space-md">
          {d.compartments.map((c, i) => (
            <Field key={c.id} label={`Kompartemen ${c.no || '-'}`} htmlFor={`segel-${c.id}`}>
              <Input
                id={`segel-${c.id}`}
                list="segel-lo"
                autoComplete="off"
                inputMode="numeric"
                placeholder={daftar[i] ?? 'Nomor segel'}
                value={c.noSegel}
                onChange={(e) => setSegel(c.id, e.target.value)}
              />
            </Field>
          ))}
        </div>
        {daftar.length > 0 && d.compartments.some((c) => !c.noSegel) && (
          <Button
            variant="soft"
            size="sm"
            className="self-start"
            onClick={() => setData({ compartments: d.compartments.map((c, i) => ({ ...c, noSegel: c.noSegel || daftar[i] || '' })) })}
          >
            Isi sesuai urutan data LO
          </Button>
        )}
        {asing.length > 0 && (
          <StatusBanner tone="error" title="Nomor segel tidak ada di data LO" detail={asing.map((c) => `Kompartemen ${c.no}: ${c.noSegel}`).join(', ')} />
        )}
        <CheckRow checked={d.segelSesuai} onChange={(v) => setData({ segelSesuai: v })}>
          Segel kompartemen atas & bawah utuh dan nomornya sesuai dokumen LO
        </CheckRow>
      </Section>
    </>
  )
}

/** Nama dan tanda tangan digital kepala shift (penerima), security, supir tangki, pengawas, dan ABH. */
export function SignersSection({
  report,
  setData,
  readOnly,
  keys,
  title = 'Tanda tangan',
  bolehTtd = true,
}: {
  report: Report
  setData: (patch: Partial<ReportData>) => void
  readOnly: boolean
  keys: SignerKey[]
  title?: string
  /** false: slot hanya dapat dilihat (mis. TTD closing oleh selain pengawas/ABH). */
  bolehTtd?: boolean
}) {
  const d = report.data
  const ttd = d.ttd ?? {}
  const set = (k: SignerKey, patch: { nama?: string; img?: string }) => {
    const cur = ttd[k] ?? { nama: k === 'supir' ? d.namaDriver : '', img: '', at: '' }
    setData({ ttd: { ...ttd, [k]: { ...cur, ...patch, at: patch.img ? new Date().toISOString() : cur.at } } })
  }
  return (
    <Section>
      <div className="flex flex-col">
        <span role="heading" aria-level={2} className="text-body-lg font-bold text-on-surface">{title}</span>
        <span className="text-body-sm text-on-surface-variant">
          {bolehTtd ? 'Kepala shift, security, dan supir MT wajib. Pengawas dan ABH menandatangani di halaman Persetujuan BA setelah bongkaran selesai.' : 'Tanda tangan hanya dapat dilihat.'}
        </span>
      </div>
      {SIGNERS.filter((s) => keys.includes(s.key)).map((s) => {
        const t = ttd[s.key]
        const nama = t?.nama || (s.key === 'supir' ? d.namaDriver : '')
        return (
          <div key={s.key} className="flex flex-col gap-space-xs border-t border-outline-variant/50 pt-space-sm first:border-t-0 first:pt-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-md font-semibold text-on-surface">{s.label}</span>
              {t?.img ? <Pill tone="success">Sudah tanda tangan</Pill> : <Pill tone={s.wajib ? 'error' : 'neutral'}>{s.wajib ? 'Wajib' : 'Opsional'}</Pill>}
            </div>
            <Field label={`Nama ${s.label.toLowerCase()}`} htmlFor={`ttd-nama-${s.key}`}>
              <Input id={`ttd-nama-${s.key}`} autoComplete="off" disabled={!bolehTtd || (readOnly && !!t?.img)} value={nama} onChange={(e) => set(s.key, { nama: e.target.value })} />
            </Field>
            <SignaturePad label={s.label} value={t?.img ?? ''} disabled={!bolehTtd || (readOnly && !!t?.img)} onChange={(img) => set(s.key, { img, nama })} />
          </div>
        )
      })}
    </Section>
  )
}

/**
 * Ubah nomor LO saat bongkar, mis. MT dialihkan ke station (supply point) lain dan LO terbit ulang.
 * Disimpan ke Plan sehingga Tracking LO dan laporan ikut berubah; LO lama tetap tercatat.
 */
/** Isi halaman Ubah nomor LO (pages/UbahLo). `onClose(hasil)` dipanggil setelah tersimpan, tanpa hasil bila tidak ada perubahan. */
export function UbahLoIsi({ plan, lo, onClose }: { plan: Plan; lo: PlanLo; onClose: (hasil?: { baru: string; pindah: boolean; sp: string }) => void }) {
  const app = useApp()
  const asal = planSupply(plan, lo)
  const [no, setNo] = useState(lo.noLO)
  const [pindah, setPindah] = useState(false)
  const [sp, setSp] = useState(asal)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const simpan = async () => {
    const baru = no.trim()
    if (!baru) return setError('Isi nomor LO.')
    const lain = new Set(
      app.plans
        .flatMap((p) => p.los.filter((x) => x.id !== lo.id).flatMap((x) => [x.noLO, x.noLOLama ?? '']))
        .map((n) => n.trim().toUpperCase())
        .filter(Boolean),
    )
    if (lain.has(baru.toUpperCase())) return setError(`Nomor LO ${baru} sudah terdaftar.`)
    if (pindah && (!sp || sp === asal)) return setError('Pilih station (supply point) baru yang berbeda.')
    if (!pindah && baru === lo.noLO) return onClose()
    const next: PlanLo = pindah
      ? { ...lo, status: 'alih', noLOLama: lo.noLO, supplyPointLama: asal, noLO: baru, supplyPoint: sp }
      : { ...lo, noLO: baru }
    setSaving(true)
    try {
      await app.savePlan({ ...plan, los: plan.los.map((x) => (x.id === lo.id ? next : x)) })
      onClose({ baru, pindah, sp })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-0.5 rounded-md bg-surface-container-low px-space-sm py-space-xs text-body-sm">
        <span className="text-on-surface-variant">LO sekarang</span>
        <span className="tabular font-semibold text-on-surface">
          {lo.noLO || 'belum terbit'}, {asal || '-'}
        </span>
      </div>
      <Field label="Nomor LO baru" htmlFor="bongkar-lo-baru">
        <Input
          id="bongkar-lo-baru"
          autoComplete="off"
          inputMode="numeric"
          value={no}
          onChange={(e) => {
            setNo(e.target.value)
            setError(null)
          }}
        />
      </Field>
      <CheckRow
        checked={pindah}
        onChange={(v) => {
          setPindah(v)
          setError(null)
        }}
      >
        Pindah station pengiriman (alih supply); LO lama tetap tercatat
      </CheckRow>
      {pindah && (
        <Field label="Station / supply point baru" htmlFor="bongkar-lo-sp">
          <SupplySelect
            id="bongkar-lo-sp"
            value={sp}
            onChange={(v) => {
              setSp(v)
              setError(null)
            }}
          />
        </Field>
      )}
      {error && (
        <span role="alert" className="text-body-sm font-semibold text-error">
          {error}
        </span>
      )}
      <Button size="lg" disabled={saving} onClick={simpan}>
        Simpan nomor LO
      </Button>
    </>
  )
}

