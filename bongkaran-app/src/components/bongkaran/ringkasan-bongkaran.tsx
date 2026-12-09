import { useState, type ReactNode } from 'react'
import { CircleCheck, Clock, PenLine, RotateCcw, TriangleAlert } from 'lucide-react'
import type { ExportKind } from '@/lib/report/export'
import { UnduhBaKartu, WaKartu } from '@/components/bongkaran/finish-panel'
import { SignersSection } from '@/components/bongkaran/sop-steps'
import { TandaRevisi } from '@/components/ui/tanda-revisi'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso } from '@/lib/date'
import { formatDensity, formatLiter, formatNumber, formatSigned, parseAngka } from '@/lib/format'
import { shiftLabel } from '@/lib/shift'
import { formatDurasi } from '@/lib/sla'
import { durasiTahap, effectiveRules, labelDurasi, lamaProses, SIGNERS, STEPS, TTD_CLOSING, type Evaluation, type Photo, type Report, type ReportData, type Settings } from '@/lib/sop'
import { cn } from '@/lib/utils'

/**
 * Ringkasan bongkaran yang sudah selesai: semua data dan hasil hitung dalam satu halaman baca
 * (bukan tahapan form). Pengawas & ABH tetap dapat menandatangani dari sini (opsional).
 */
export function RingkasanBongkaran({
  report,
  evaluation,
  settings,
  setData,
  srcOf,
  onReopen,
  onExport,
  generating,
  waText,
}: {
  report: Report
  evaluation: Evaluation
  settings: Settings
  setData: (patch: Partial<ReportData>) => void
  srcOf: (p: Photo) => string | undefined
  onReopen?: () => void
  onExport: (kind: ExportKind) => void
  generating: ExportKind | null
  waText: string
}) {
  const app = useApp()
  const d = report.data
  const x = evaluation.derived
  const rules = effectiveRules(settings.rules)
  const [sekarang] = useState(() => Date.now())
  const lama = lamaProses({ createdAt: report.createdAt, finishedAt: report.finishedAt, status: report.status }, sekarang)
  const anomali = report.status === 'anomali'
  const kurang = TTD_CLOSING.filter((k) => !d.ttd?.[k]?.img)
  const closing = kurang.length === 0
  const opsionalKosong = (['pengawas', 'abh'] as const).filter((k) => !d.ttd?.[k]?.img)
  const bolehTtd = ['abh', 'pengawas'].includes(app.role ?? '')

  const liter = (v: number | null, dig = 0) => (v !== null ? formatLiter(v, dig) : '-')
  const mm = (v: string) => {
    const n = parseAngka(v)
    return n !== null ? `${formatNumber(n)} mm` : '-'
  }
  const ya = (v: boolean | null | undefined) => (v ? 'Sesuai' : v === false ? 'Tidak sesuai' : '-')
  const lossMerah = x.transportLoss !== null && ((x.transportLossLimit !== null && x.transportLoss < x.transportLossLimit) || Math.abs(x.transportLoss) > rules.batasLossL)
  const tank = x.tank ? x.tank.label || `Tangki ${x.tank.tankNo} (${x.tank.produk})` : '-'
  const fotoSemua = STEPS.flatMap((s) => s.photos.map((p) => ({ ...p, langkah: s.title, foto: report.photos[p.key] ?? [] }))).filter((p) => p.foto.length)

  return (
    <div className="flex flex-col gap-space-md">
      {/* Kepala: identitas & status */}
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex flex-wrap items-center gap-space-xs">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-3 py-1 text-body-sm font-bold',
              anomali ? 'bg-error-container text-on-error-container' : closing ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900',
            )}
          >
            {anomali ? <TriangleAlert aria-hidden="true" className="size-4" /> : <CircleCheck aria-hidden="true" className="size-4" />}
            {anomali ? 'Anomali' : closing ? 'Closed' : 'Menunggu tanda tangan'}
          </span>
          {d.noBA && <span className="tabular text-body-sm text-on-surface-variant">BA {d.noBA}</span>}
        </div>
        <h1 className="text-headline-md font-bold leading-tight text-on-surface">
          {d.nopol || 'MT'} · {d.produk || '-'}
        </h1>
        <p className="text-body-md text-on-surface-variant">
          {formatTanggalIso(d.tanggalDatang)}, datang {d.jamDatang || '-'} · {shiftLabel(x.shift)}
        </p>
        <TandaRevisi dari={report} />
        {lama !== null && (
          <div className="flex items-center gap-space-sm rounded-lg bg-surface-container-low px-space-sm py-space-xs">
            <Clock aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
            <span className="flex-1 text-body-sm text-on-surface-variant">Lama proses</span>
            <span className="tabular text-body-md font-bold text-on-surface">{formatDurasi(lama)}</span>
          </div>
        )}
        {!closing && !anomali && (
          <p className="text-body-sm text-amber-900">Belum ada tanda tangan {kurang.map((k) => SIGNERS.find((s) => s.key === k)?.label.toLowerCase()).join(', ')}.</p>
        )}
      </GlassCard>

      {/* Hasil utama */}
      <div className="animate-entrance-2 flex flex-col gap-space-xs">
        <Hasil
          label="Transport loss"
          nilai={x.transportLoss !== null ? formatSigned(x.transportLoss, 1, ' L') : '-'}
          ket={x.transportLossLimit !== null ? `Batas ${formatSigned(x.transportLossLimit, 1, ' L')}` : undefined}
          merah={lossMerah}
        />
        <Hasil
          label="Discharge gain/loss"
          nilai={x.gainLoss !== null ? formatSigned(x.gainLoss, 0, ' L') : '-'}
          ket={x.gainLossPct !== null ? `${formatSigned(x.gainLossPct, 2, '%')} dari volume DO` : undefined}
        />
        <Hasil
          label="Kualitas (density)"
          nilai={evaluation.densityAnomaly ? 'Tidak sesuai' : x.densityResults.length && x.densityResults.every((r) => r.ok) ? 'Sesuai' : '-'}
          merah={evaluation.densityAnomaly}
        />
      </div>

      <Kartu judul="Mobil tangki & LO">
        <Daftar
          baris={[
            ['Nomor polisi', d.nopol],
            ['Supir', d.namaDriver],
            ['Transportir', d.perusahaanPengangkut],
            ['Nomor SO', d.noSO],
            ['Nomor LO', d.noLOs.filter(Boolean).join(', ')],
            ['Produk', d.produk],
            ['Volume DO', liter(x.volumeDO)],
            ['Keluar depot', [d.tanggalKeluar && formatTanggalIso(d.tanggalKeluar), d.jamKeluar].filter(Boolean).join(', ')],
            ['Density 15°C depot', x.d15Depot !== null ? formatDensity(x.d15Depot) : '-'],
          ]}
        />
      </Kartu>

      <Kartu judul="Kompartemen">
        {x.compartments.length ? (
          <div className="flex flex-col gap-space-xs">
            {x.compartments.map((c) => (
              <div key={c.id} className={cn('flex flex-col gap-1 rounded-md bg-surface-container-low p-space-sm', c.outOfLimit && 'bg-error-container/50 ring-1 ring-error')}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-body-md font-bold text-on-surface">Kompartemen {c.no}</span>
                  <span className={cn('tabular text-body-md font-bold', c.estLiter !== null && c.estLiter < 0 ? 'text-error' : 'text-on-surface')}>
                    {c.estLiter !== null ? formatSigned(c.estLiter, 1, ' L') : '-'}
                  </span>
                </div>
                <span className="tabular text-body-sm text-on-surface-variant">
                  T2 {mm(c.tinggiTera)} · deepstick {mm(c.dipAktual)} · selisih {c.selisihMm !== null ? formatSigned(c.selisihMm, 0, ' mm') : '-'}
                </span>
                {c.noSegel && <span className="text-body-sm text-on-surface-variant">Segel {c.noSegel}</span>}
              </div>
            ))}
          </div>
        ) : (
          <Kosong />
        )}
      </Kartu>

      <Kartu judul="Kualitas">
        {x.densityResults.length ? (
          <div className="flex flex-col gap-space-xs">
            {x.densityResults.map((r) => (
              <div key={r.id} className={cn('flex flex-col gap-1 rounded-md bg-surface-container-low p-space-sm', r.ok === false && 'bg-error-container/50 ring-1 ring-error')}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-body-md font-bold text-on-surface">Kompartemen {r.kompartemenNo}</span>
                  <span className={cn('text-body-sm font-bold', r.ok ? 'text-emerald-700' : r.ok === false ? 'text-error' : 'text-on-surface-variant')}>{r.ok ? 'Sesuai' : r.ok === false ? 'Tidak sesuai' : '-'}</span>
                </div>
                <span className="tabular text-body-sm text-on-surface-variant">
                  Obs {r.obs !== null ? formatDensity(r.obs) : '-'} · {r.suhu || '-'}°C · D15 {r.d15 ? formatDensity(r.d15.value) : '-'} · selisih {r.selisih !== null ? formatSigned(r.selisih, 4) : '-'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Kosong />
        )}
        <Daftar
          baris={[
            ['Sampel', ya(d.sampelSesuai)],
            ['Air di kompartemen', d.airNihil ? 'Nihil' : d.airNihil === false ? 'Ada air' : '-'],
            ['Uji pasca penerimaan', x.sample2Jam?.ok ? 'Sesuai' : x.sample2Jam?.ok === false ? 'Tidak sesuai' : 'Belum diuji'],
          ]}
        />
      </Kartu>

      <Kartu judul="Tangki pendam">
        <Daftar
          baris={[
            ['Tangki', tank],
            ['ATG sebelum', `${mm(d.atgBefore.tinggi)} · ${liter(parseAngka(d.atgBefore.volume))}`],
            ['Deepstick sebelum', mm(d.dipBeforeMm)],
            ['Selesai bongkar', d.jamSelesaiBongkar],
            ...(d.pinsystAwal?.volume ? [['Stok awal Tank Delivery Report', liter(parseAngka(d.pinsystAwal.volume))] as [string, string]] : []),
            x.sumberStokAwal === 'pinsyst' ? ['Stok akhir Tank Delivery Report', liter(parseAngka(d.atgAfter.volume))] : ['ATG sesudah', `${mm(d.atgAfter.tinggi)} · ${liter(parseAngka(d.atgAfter.volume))}`],
            ['Deepstick sesudah', mm(d.dipAfterMm)],
          ]}
        />
      </Kartu>

      <Kartu judul="Perhitungan penerimaan">
        <Daftar
          baris={[
            [x.sumberStokAwal === 'pinsyst' ? 'Stok awal (Tank Delivery Report)' : 'Stok awal (ATG)', liter(x.stokAwal)],
            ['Volume DO', liter(x.volumeDO)],
            ['Penjualan selama bongkar', liter(x.penjualan)],
            ['Stok akhir teoritis', liter(x.stokTeoritis)],
            [x.sumberStokAwal === 'pinsyst' ? 'Stok akhir (Tank Delivery Report)' : 'Stok real (ATG)', liter(x.realStok)],
            ['Penerimaan hitung', liter(x.terimaAktual)],
            ['Penerimaan Tank Delivery Report', liter(parseAngka(d.penerimaanPinsyst ?? ''))],
            ['Penerimaan deepstick', liter(x.diterimaDip, 1)],
            ['Gain/loss deepstick', x.gainLossDip !== null ? formatSigned(x.gainLossDip, 1, ' L') : '-'],
          ]}
        />
        {(x.cek.dipAtgMmBefore !== null || x.cek.dipAtgMmAfter !== null) && (
          <Daftar
            baris={[
              ['Selisih deepstick vs ATG sebelum', x.cek.dipAtgMmBefore !== null ? formatSigned(x.cek.dipAtgMmBefore, 0, ' mm') : '-', Math.abs(x.cek.dipAtgMmBefore ?? 0) > rules.batasDipAtgMm],
              ['Selisih deepstick vs ATG sesudah', x.cek.dipAtgMmAfter !== null ? formatSigned(x.cek.dipAtgMmAfter, 0, ' mm') : '-', Math.abs(x.cek.dipAtgMmAfter ?? 0) > rules.batasDipAtgMm],
            ]}
          />
        )}
      </Kartu>

      <WaktuPengerjaan report={report} />

      <Kartu judul="Keselamatan & segel">
        <Daftar
          baris={[
            ['APAR siap', ya(d.safetyApar)],
            ['Kabel arde terpasang', ya(d.safetyArde)],
            ['Atribut petugas', ya(d.safetyAtribut)],
            ['Segel utuh & sesuai LO', ya(d.segelSesuai)],
            ['Hose & fillport sesuai produk', ya(d.fillportSesuai)],
          ]}
        />
      </Kartu>

      <Kartu judul="Tanda tangan">
        <div className="flex flex-col gap-space-sm">
          {SIGNERS.map((s) => {
            const t = d.ttd?.[s.key]
            return (
              <div key={s.key} className="flex items-center gap-space-sm border-t border-outline-variant/50 pt-space-sm first:border-t-0 first:pt-0">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-md font-semibold text-on-surface">
                    {s.label}
                    {!s.wajib && <span className="font-normal text-on-surface-variant"> (opsional)</span>}
                  </span>
                  <span className="truncate text-body-sm text-on-surface-variant">{t?.img ? t.nama || '-' : 'Belum tanda tangan'}</span>
                </div>
                {t?.img ? (
                  <img src={t.img} alt={`Tanda tangan ${s.label}`} className="h-12 w-28 shrink-0 rounded-md bg-white object-contain ring-1 ring-outline-variant/60" />
                ) : (
                  <PenLine aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant/60" />
                )}
              </div>
            )
          })}
        </div>
      </Kartu>

      {bolehTtd && opsionalKosong.length > 0 && (
        <SignersSection report={report} setData={setData} readOnly bolehTtd keys={opsionalKosong} title="Tanda tangan Anda" />
      )}

      {fotoSemua.length > 0 && (
        <Kartu judul={`Foto evidence (${fotoSemua.reduce((n, p) => n + p.foto.length, 0)})`}>
          <div className="flex flex-col gap-space-md">
            {fotoSemua.map((p) => (
              <div key={p.key} className="flex flex-col gap-space-xs">
                <span className="text-body-sm font-semibold text-on-surface">{p.label}</span>
                <div className="grid grid-cols-3 gap-space-xs sm:grid-cols-4">
                  {p.foto.map((f, i) => {
                    const src = srcOf(f)
                    return src ? (
                      <a key={f.id} href={src} target="_blank" rel="noreferrer" className="aspect-[3/4] overflow-hidden rounded-md bg-surface-container-low">
                        <img src={src} alt={`${p.label} ${i + 1}`} loading="lazy" decoding="async" className="size-full object-cover" />
                      </a>
                    ) : (
                      <span key={f.id} className="aspect-[3/4] animate-pulse rounded-md bg-surface-container-low" />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </Kartu>
      )}

      {d.catatan.trim() && (
        <Kartu judul="Catatan">
          <p className="whitespace-pre-wrap text-body-md text-on-surface">{d.catatan}</p>
        </Kartu>
      )}

      <UnduhBaKartu onExport={onExport} generating={generating} />
      <WaKartu waText={waText} />

      {onReopen && (
        <Button variant="ghost" size="sm" className="self-center" onClick={onReopen}>
          <RotateCcw aria-hidden="true" />
          Buka kembali untuk koreksi (pengawas)
        </Button>
      )}
    </div>
  )
}

function Kartu({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
      <h2 className="text-body-lg font-bold text-on-surface">{judul}</h2>
      {children}
    </GlassCard>
  )
}

function Hasil({ label, nilai, ket, merah }: { label: string; nilai: ReactNode; ket?: string; merah?: boolean }) {
  return (
    <div className={cn('flex items-center gap-space-sm rounded-lg bg-surface-container-lowest p-space-sm ring-1 ring-outline-variant/50', merah && 'bg-error-container/50 ring-error')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-sm text-on-surface-variant">{label}</span>
        {ket && <span className="text-xs text-on-surface-variant">{ket}</span>}
      </div>
      <span className={cn('tabular shrink-0 text-numeric-md font-bold', merah ? 'text-error' : 'text-on-surface')}>{nilai}</span>
    </div>
  )
}

/** Baris label–nilai; nilai kosong ditampilkan "-". Elemen ketiga true = disorot merah. */
function Daftar({ baris }: { baris: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="flex flex-col divide-y divide-outline-variant/40">
      {baris.map(([label, nilai, merah]) => (
        <div key={label} className="flex items-baseline justify-between gap-space-sm py-2">
          <dt className="text-body-sm text-on-surface-variant">{label}</dt>
          <dd className={cn('tabular text-right text-body-md font-semibold', merah ? 'text-error' : 'text-on-surface')}>{nilai === '' || nilai === null || nilai === undefined ? '-' : nilai}</dd>
        </div>
      ))}
    </dl>
  )
}

const Kosong = () => <p className="text-body-sm text-on-surface-variant">Tidak ada data.</p>

/** Waktu pengerjaan tiap tahap (dicatat otomatis saat tahap di-submit). */
function WaktuPengerjaan({ report }: { report: Report }) {
  const w = durasiTahap(report)
  if (!w.tercatat) return null
  const jam = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':')
  return (
    <Kartu judul={`Waktu pengerjaan per tahap · total ${labelDurasi(w.total)}`}>
      <Daftar baris={w.baris.map((b, i) => [`${i + 1}. ${b.title}`, b.selesai ? `${labelDurasi(b.menit)} · ${jam(b.selesai)}` : '-'] as [string, string])} />
    </Kartu>
  )
}

