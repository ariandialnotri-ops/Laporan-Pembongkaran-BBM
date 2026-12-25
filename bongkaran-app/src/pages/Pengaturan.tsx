import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { BookOpen, Building2, ChevronRight, Cylinder, FireExtinguisher, Fuel, Gauge, ImagePlus, LayoutGrid, Lock, Receipt, SlidersHorizontal, Warehouse, X } from 'lucide-react'
import { Field, JumlahField } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Pill } from '@/components/ui/pill'
import { useApp } from '@/lib/app-state'
import { statusSertifikat } from '@/lib/berlaku'
import { todayIso } from '@/lib/date'
import { TABLE53_CORRECTIONS, TABLE53_COVERAGE } from '@/lib/density'
import { formatNumber, parseAngka } from '@/lib/format'
import { blobToDataUrl, compressImage } from '@/lib/image'
import { FASILITAS, formFasilitas, fotoSimpanBulan, KELOMPOK_FASILITAS, punyaFasilitas } from '@/lib/ops'
import { FASILITAS_GROUNDING } from '@/lib/grounding'
import type { Rules } from '@/lib/sop'
import { cn } from '@/lib/utils'
import { TANKS } from '@/lib/tank'
import { InfoPop } from '@/components/ui/info-pop'

/** Profil > Pengaturan SPBU: menu ke tiap bagian data SPBU (halaman terpisah). */
export function Pengaturan() {
  const app = useApp()
  if (!app.loaded) return <Loading />
  const s = app.settings
  const nz = s.nozzles ?? []
  const teraBermasalah = nz.filter((n) => statusSertifikat(n.teraTanggal, todayIso()) !== 'ok').length
  const items: { to: string; icon: LucideIcon; title: string; desc: string; badge?: ReactNode }[] = [
    // ABH: dashboard unit bisnis (progres semua SPBU, tambah SPBU, ganti SPBU aktif).
    ...(app.isAdmin ? [{ to: '/unit', icon: LayoutGrid, title: 'Unit Bisnis', desc: `${app.spbuList.length} SPBU: progres semua SPBU, tambah & ganti SPBU aktif` }] : []),
    { to: '/pengaturan/identitas', icon: Building2, title: 'Identitas SPBU', desc: `${s.namaSpbu || '-'}, ${s.jumlahPulau || 0} pulau pompa, logo & nama default` },
    { to: '/pengaturan/fasilitas', icon: Warehouse, title: 'Fasilitas SPBU', desc: `${FASILITAS.filter((f) => punyaFasilitas(s, f.key)).length} dari ${FASILITAS.length} fasilitas: bangunan, peralatan, lingkungan` },
    { to: '/pengaturan/tangki', icon: Cylinder, title: 'Database Tangki', desc: `${app.tanks.length} tangki pendam & tabel kalibrasi` },
    { to: '/pengaturan/dispenser', icon: Fuel, title: 'Data Dispenser', desc: `${(s.dispensers ?? []).length} unit: merk & nomor seri` },
    {
      to: '/pengaturan/nozzle',
      icon: Gauge,
      title: 'Nozzle & Tera Metrologi',
      desc: `${nz.length} nozzle, sertifikat tera berlaku maks. 1 tahun`,
      badge: teraBermasalah ? <Pill tone="error">{teraBermasalah} perlu tera</Pill> : nz.length ? <Pill tone="success">Berlaku</Pill> : undefined,
    },
    { to: '/pengaturan/sold-ship-to', icon: Receipt, title: 'Sold To & Ship To', desc: s.soldTo ? `Sold To ${s.soldTo}, Ship To per produk` : 'Belum diisi; dipakai otomatis di form bongkaran' },
    { to: '/apar/data', icon: FireExtinguisher, title: 'Data utama APAR & APAB', desc: `${(s.apar ?? []).length + (s.apab ?? []).length} unit, ${(s.aparArea ?? []).length} area` },
    { to: '/pengaturan/aturan', icon: SlidersHorizontal, title: 'Aturan Pemeriksaan', desc: 'Toleransi density, batas tera, tunggu ATG, batas peringatan bongkaran, PIN (Admin Aplikasi)' },
    { to: '/pengaturan/acuan', icon: BookOpen, title: 'Data Acuan', desc: 'Tabel ASTM 53 dan ringkasan kalibrasi tangki' },
  ]
  return (
    <nav aria-label="Menu pengaturan" className="animate-entrance-1">
      <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 p-space-2xs">
        {items.filter((m) => app.can(m.to)).map((m) => (
          <Link key={m.to} to={m.to} className="flex min-h-16 items-center gap-space-sm rounded-md px-space-sm py-space-xs transition-colors hover:bg-white/50">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <m.icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body-md font-semibold text-on-surface">{m.title}</span>
              <span className="truncate text-body-sm text-on-surface-variant">{m.desc}</span>
            </span>
            {m.badge}
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
          </Link>
        ))}
      </GlassCard>
    </nav>
  )
}

function HanyaAbh() {
  return (
    <GlassCard level={1} className="animate-entrance-1 p-space-md text-center text-body-sm text-on-surface-variant">
      Bagian ini hanya dapat diubah oleh ABH.
    </GlassCard>
  )
}

/** Pengaturan > Identitas SPBU. */
export function IdentitasSpbu() {
  const app = useApp()
  const logoRef = useRef<HTMLInputElement>(null)
  if (!app.loaded) return <Loading />
  const s = app.settings
  const readOnly = !app.isAdmin
  // Pengawas melengkapi identitas dasar SPBU-nya; logo & nama default tetap ABH.
  const dasarReadOnly = !app.isAdmin && app.role !== 'pengawas'
  const onLogo = async (file?: File) => {
    if (file) app.updateSettings({ logoDataUrl: await blobToDataUrl(await compressImage(file, { maxSize: 400, quality: 0.9 })) })
  }
  return (
    <div className="flex flex-col gap-space-md">
      {dasarReadOnly && <HanyaAbh />}
      <fieldset disabled={dasarReadOnly} className="flex min-w-0 flex-col gap-space-md">
        <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
          <div className="-mb-space-md flex justify-end">
            <InfoPop judul="Data SPBU">
              <p>Pulau pompa otomatis menjadi lokasi APAR di data utama APAR & APAB.</p>
            </InfoPop>
          </div>
          <Field label="Nama SPBU" htmlFor="set-nama">
            <Input id="set-nama" value={s.namaSpbu} onChange={(e) => app.updateSettings({ namaSpbu: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-space-sm">
            <Field label="Kode / nomor SPBU" htmlFor="set-kode">
              <Input id="set-kode" value={s.kodeSpbu} onChange={(e) => app.updateSettings({ kodeSpbu: e.target.value })} />
            </Field>
            <Field label="Alamat" htmlFor="set-alamat">
              <Input id="set-alamat" value={s.alamatSpbu} onChange={(e) => app.updateSettings({ alamatSpbu: e.target.value })} />
            </Field>
            <JumlahField id="set-pulau" label="Jumlah pulau pompa" value={s.jumlahPulau ?? 0} max={30} onChange={(n) => app.updateSettings({ jumlahPulau: n })} />
            <JumlahField id="set-jml-dispenser" label="Jumlah dispenser" value={s.jumlahDispenser ?? 0} max={60} onChange={(n) => app.updateSettings({ jumlahDispenser: n })} />
            <div className="col-span-2 flex flex-col justify-end">
              <Link to="/pengaturan/dispenser" className="flex min-h-12 flex-col justify-center rounded-md bg-surface-container-low px-space-sm text-body-sm">
                <span className="tabular font-semibold text-on-surface">{(s.dispensers ?? []).length} dispenser</span>
                <span className="text-primary">Atur di Data Dispenser</span>
              </Link>
            </div>
          </div>
          <fieldset disabled={readOnly} className="flex min-w-0 items-center gap-space-sm">
            {s.logoDataUrl ? (
              <span className="glass-1 flex h-12 items-center rounded-md px-space-sm">
                <img src={s.logoDataUrl} alt="Logo Berita Acara" className="h-8" />
              </span>
            ) : null}
            <Button variant="glass" size="pill" onClick={() => logoRef.current?.click()}>
              <ImagePlus aria-hidden="true" />
              Logo Berita Acara
            </Button>
            {s.logoDataUrl && (
              <Button variant="ghost" size="icon" aria-label="Hapus logo" onClick={() => app.updateSettings({ logoDataUrl: '' })}>
                <X aria-hidden="true" />
              </Button>
            )}
            <input ref={logoRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void onLogo(e.target.files?.[0])} />
          </fieldset>
        </GlassCard>
        <Link to="/pengaturan/fasilitas" className="animate-entrance-2 flex items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md shadow-sm">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Warehouse className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body-md font-bold text-on-surface">Fasilitas SPBU</span>
            <span className="text-body-sm text-on-surface-variant">{FASILITAS.filter((f) => punyaFasilitas(s, f.key)).length} dari {FASILITAS.length} fasilitas ada · diatur di menu tersendiri</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
        </Link>
      </fieldset>
      <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-space-md">
        <section aria-labelledby="simpan-foto" className="animate-entrance-2 flex flex-col gap-space-sm">
          <SectionHeader id="simpan-foto" title="Penyimpanan foto bukti" />
          <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
            <JumlahField id="set-simpan-foto" label="Lama foto disimpan (bulan)" value={fotoSimpanBulan(s)} max={24} onChange={(n) => app.updateSettings({ fotoSimpanBulan: Math.max(1, n) })} />
            <span className="text-body-sm text-on-surface-variant">
              Setiap tanggal 5 pukul 01.00 WIB, foto yang diunggah sebelum tanggal 1 {fotoSimpanBulan(s)} bulan lalu dihapus dari server agar penyimpanan gratis tidak penuh.
              Data laporan tetap tersimpan. Pengawas/ABH dapat mengunduh arsip ZIP foto per bulan kapan saja di Report &gt; Arsip Foto.
            </span>
          </GlassCard>
        </section>
        <section aria-labelledby="nama-default" className="animate-entrance-2 flex flex-col gap-space-sm">
          <SectionHeader id="nama-default" title="Nama default di Berita Acara" />
          <GlassCard level={2} className="grid grid-cols-2 gap-space-sm p-space-md">
            <Field label="Petugas penerima" htmlFor="set-petugas">
              <Input id="set-petugas" value={s.namaPetugasDefault} onChange={(e) => app.updateSettings({ namaPetugasDefault: e.target.value })} />
            </Field>
            <Field label="Pengawas" htmlFor="set-pengawas">
              <Input id="set-pengawas" value={s.namaPengawasDefault} onChange={(e) => app.updateSettings({ namaPengawasDefault: e.target.value })} />
            </Field>
            <Field label="Security" htmlFor="set-security">
              <Input id="set-security" value={s.namaSecurityDefault} onChange={(e) => app.updateSettings({ namaSecurityDefault: e.target.value })} />
            </Field>
            <Field label="Area Business Head" htmlFor="set-abh">
              <Input id="set-abh" value={s.namaAbhDefault} onChange={(e) => app.updateSettings({ namaAbhDefault: e.target.value })} />
            </Field>
            <Field label="Perusahaan pengangkut" htmlFor="set-pengangkut" className="col-span-2">
              <Input id="set-pengangkut" value={s.perusahaanPengangkut} onChange={(e) => app.updateSettings({ perusahaanPengangkut: e.target.value })} />
            </Field>
          </GlassCard>
        </section>
      </fieldset>
    </div>
  )
}

/** Pengaturan > Aturan Pemeriksaan: hanya Admin Aplikasi (super admin) yang dapat mengubah; dijaga juga di database. */
export function AturanPemeriksaan() {
  const app = useApp()
  if (!app.loaded) return <Loading />
  const s = app.settings
  const r = app.rules
  const readOnly = !app.superadmin
  const setRule = (key: keyof Rules, n: number) => app.updateSettings({ rules: { ...r, [key]: n } })
  return (
    <div className="flex flex-col gap-space-md">
      {readOnly && (
        <GlassCard level={1} className="animate-entrance-1 flex items-center gap-space-sm p-space-md text-body-sm text-on-surface-variant">
          <Lock aria-hidden="true" className="size-4 shrink-0 text-primary" />
          Aturan pemeriksaan hanya dapat diubah oleh Admin Aplikasi. ABH dan peran lain hanya dapat melihat.
        </GlassCard>
      )}
      <fieldset disabled={readOnly} className="min-w-0">
        <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-md p-space-md">
          <div className="grid grid-cols-2 gap-space-sm">
            <Field label="Toleransi density 15°C" htmlFor="set-dens" hint="Di atasnya bongkar dihentikan">
              <RuleInput id="set-dens" value={r.densityTolerance} onChange={(n) => setRule('densityTolerance', n)} />
            </Field>
            <Field label="Batas kurang vs tera" htmlFor="set-tera" hint="Di atasnya butuh izin">
              <RuleInput id="set-tera" suffix="mm" value={r.teraToleranceMm} onChange={(n) => setRule('teraToleranceMm', n)} />
            </Field>
            <Field label="Liter per 1 DO" htmlFor="set-do">
              <RuleInput id="set-do" suffix="L" value={r.literPerDO} onChange={(n) => setRule('literPerDO', n)} />
            </Field>
          </div>
          <span className="text-tag uppercase text-primary">Batas peringatan input bongkaran</span>
          <div className="grid grid-cols-2 gap-space-sm">
            <Field label="Deepstick vs ATG (langkah 7)" htmlFor="set-dip-mm">
              <RuleInput id="set-dip-mm" suffix="mm" value={r.batasDipAtgMm} onChange={(n) => setRule('batasDipAtgMm', n)} />
            </Field>
            <Field label="ATG vs tabel kalibrasi (4 & 13)" htmlFor="set-atg-tabel">
              <RuleInput id="set-atg-tabel" suffix="L" value={r.batasAtgTabelL} onChange={(n) => setRule('batasAtgTabelL', n)} />
            </Field>
            <Field label="Deepstick vs ATG (langkah 14)" htmlFor="set-dip-l">
              <RuleInput id="set-dip-l" suffix="L" value={r.batasDipAtgL} onChange={(n) => setRule('batasDipAtgL', n)} />
            </Field>
            <Field label="Transport gain/loss" htmlFor="set-loss">
              <RuleInput id="set-loss" suffix="L" value={r.batasLossL} onChange={(n) => setRule('batasLossL', n)} />
            </Field>
            <Field label="Penerimaan Tank Delivery Report" htmlFor="set-pinsyst" hint="0,5 = beda ≥ 1 L">
              <RuleInput id="set-pinsyst" suffix="L" value={r.batasPinsystL} onChange={(n) => setRule('batasPinsystL', n)} />
            </Field>
            <Field label="Totalisator digital vs manual" htmlFor="set-totalisator" hint="Selisih penjualan per nozzle per shift">
              <RuleInput id="set-totalisator" suffix="L" value={r.batasTotalisatorL} onChange={(n) => setRule('batasTotalisatorL', n)} />
            </Field>
          </div>
          <Field label="PIN penanggung jawab (opsional)" htmlFor="set-pin" hint="Bila diisi, izin lanjut saat selisih tera di luar batas wajib memasukkan PIN ini.">
            <Input id="set-pin" type="password" inputMode="numeric" value={s.pinPenanggungJawab} onChange={(e) => app.updateSettings({ pinPenanggungJawab: e.target.value })} />
          </Field>
        </GlassCard>
      </fieldset>
    </div>
  )
}

/** Pengaturan > Data Acuan: tabel bawaan aplikasi (hanya dibaca). */
export function DataAcuan() {
  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-xs p-space-md">
        <span className="text-tag uppercase text-primary">Tabel ASTM 53, density reduction to 15°C</span>
        <span className="text-body-sm text-on-surface">Cakupan densitas observasi {TABLE53_COVERAGE}. Di luar cakupan dipakai rumus ASTM D1250 Tabel 53B.</span>
        {TABLE53_CORRECTIONS.length > 0 && (
          <span className="text-body-sm text-on-surface-variant">
            {TABLE53_CORRECTIONS.length} sel salah ketik pada file acuan telah dikoreksi ({[...new Set(TABLE53_CORRECTIONS.map((c) => c.sheet))].join(', ')}).
          </span>
        )}
      </GlassCard>
      <section aria-labelledby="kalibrasi" className="animate-entrance-2 flex flex-col gap-space-sm">
        <SectionHeader id="kalibrasi" title="Kalibrasi tangki pendam" />
        <GlassCard level={2} className="flex flex-col p-space-2xs">
          {TANKS.map((t) => (
            <div key={t.id} className="flex min-h-14 items-center gap-space-sm rounded-md px-space-sm py-space-xs">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-md font-semibold text-on-surface">{t.label}</span>
                <span className="tabular text-numeric-sm text-on-surface-variant">
                  {formatNumber(t.startMm)}-{formatNumber(t.maxMm)} mm, {formatNumber(t.capacity)} L, kalibrasi {t.tanggalKalibrasi || '-'}
                </span>
              </div>
              {t.anomalyLevels.length > 0 ? <Pill tone="error">{t.anomalyLevels.length} titik janggal</Pill> : <Pill tone="primary">OK</Pill>}
            </div>
          ))}
        </GlassCard>
      </section>
    </div>
  )
}

/** Angka aturan: teks disimpan lokal agar ketikan setengah jadi ("0,00") tidak terpotong. */
function RuleInput({ id, value, suffix, onChange }: { id: string; value: number; suffix?: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(() => String(value).replace('.', ','))
  return (
    <Input
      id={id}
      numeric
      inputMode="decimal"
      suffix={suffix}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const n = parseAngka(e.target.value)
        if (n !== null && n > 0) onChange(n)
      }}
    />
  )
}

/** Angka bulat 0..max; teks disimpan sendiri agar kolom boleh kosong saat diketik. */

/**
 * Pengaturan > Fasilitas SPBU (terpisah dari Identitas): fasilitas per kelompok beserta pengaruhnya
 * ke kartu perawatan, checklist housekeeping, dan titik pengukuran grounding.
 */
export function FasilitasSpbu() {
  const app = useApp()
  if (!app.loaded) return <Loading />
  const s = app.settings
  const readOnly = !app.isAdmin && app.role !== 'pengawas'
  const ada = FASILITAS.filter((f) => punyaFasilitas(s, f.key))
  const ubah = (key: string, v: boolean) => {
    const kini = s.fasilitas ?? FASILITAS.map((x) => x.key)
    app.updateSettings({ fasilitas: v ? [...new Set([...kini, key])] : kini.filter((k) => k !== key) })
  }
  return (
    <div className="flex flex-col gap-space-md">
      {readOnly && <HanyaAbh />}
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <span className="text-tag uppercase text-primary">Fasilitas SPBU</span>
        <span className="tabular text-headline-md font-bold text-on-surface">
          {ada.length} dari {FASILITAS.length} fasilitas ada
        </span>
        <span className="text-body-sm text-on-surface-variant">
          Fasilitas menentukan kartu perawatan & checklist housekeeping di Operasional SPBU, serta titik ukur di Pengukuran Grounding. Matikan fasilitas yang tidak dimiliki SPBU ini: form-nya otomatis N/A dan tidak masuk KPI.
        </span>
      </GlassCard>
      <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-space-md">
        {KELOMPOK_FASILITAS.map((k) => (
          <section key={k} aria-labelledby={`fas-${k}`} className="animate-entrance-2 flex flex-col gap-space-sm">
            <SectionHeader id={`fas-${k}`} title={k} />
            <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 px-space-md">
              {FASILITAS.filter((f) => f.kelompok === k).map((f) => {
                const on = punyaFasilitas(s, f.key)
                const form = formFasilitas(f.key)
                const grounding = FASILITAS_GROUNDING.includes(f.key)
                return (
                  <label key={f.key} className="flex cursor-pointer items-start gap-space-sm py-space-sm">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={cn('text-body-md font-semibold', on ? 'text-on-surface' : 'text-on-surface-variant line-through')}>{f.label}</span>
                      <span className="text-body-sm text-on-surface-variant">
                        {[...form, ...(grounding ? ['Titik grounding'] : [])].join(' · ') || 'Data SPBU'}
                        {!on && form.length > 0 ? ' · N/A, tidak masuk KPI' : ''}
                      </span>
                    </span>
                    <span className={cn('shrink-0 text-body-sm font-semibold', on ? 'text-emerald-700' : 'text-on-surface-variant')}>{on ? 'Ada' : 'Tidak ada'}</span>
                    <input type="checkbox" role="switch" aria-label={`${f.label} ada`} className="mt-0.5 size-5 shrink-0 accent-primary" checked={on} onChange={(e) => ubah(f.key, e.target.checked)} />
                  </label>
                )
              })}
            </GlassCard>
          </section>
        ))}
      </fieldset>
    </div>
  )
}
