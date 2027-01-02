import { semuaHenti } from '@/lib/bongkar-jendela'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, LoaderCircle, Plus, Send } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { PhotoSlot } from '@/components/bongkaran/photo-slot'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { HentiInfo, kenaNozzle, PilihNozzle, PilihProduk, ringkasNozzle } from '@/components/insiden/henti'
import { Bagian, Pelapor, PilihChip, PilihRisiko, Tanya } from '@/components/insiden/form-ui'
import { IkonIlustrasi } from '@/components/ui/ikon-ilustrasi'
import { BilahAksi } from '@/components/bongkaran/form-ringkas'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { PemilihBulan } from '@/components/bongkaran/pemilih-periode'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_AREAS, lokasiOptions } from '@/lib/apar'
import { useApp, useSyncOnOpen } from '@/lib/app-state'
import { formatBulanTahun, formatTanggalIso, todayIso } from '@/lib/date'
import { compressImage, genId } from '@/lib/image'
import { KATEGORI_INSIDEN, LOKASI_DEPOT, labelMenit, labelWaktu, produkSpbu, ringkasHenti, waktuLokal, type InsidenData } from '@/lib/insiden'
import { ambilMedia } from '@/lib/lapor-media'
import { shiftKey } from '@/lib/shift'
import type { Photo } from '@/lib/sop'
import { useKeTerkirim } from '@/lib/terkirim'
import { usePhotoSrc } from '@/lib/use-photo-src'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Operation > Stop Penyaluran: dashboard pemberhentian penyaluran (yang masih berjalan, ringkasan bulan,
 * lama berhenti per produk & alasan) dan tombol laporan baru. Terpisah dari laporan kerusakan.
 */
export function StopPenyaluranMenu() {
  const app = useApp()
  useSyncOnOpen()
  const [bulan, setBulan] = useState(todayIso().slice(0, 7))
  if (!app.loaded) return <Loading />
  const r = ringkasHenti(semuaHenti(app.daily, app.reports, app.settings), bulan)
  const maks = Math.max(1, ...r.produk.map((p) => p.menit))

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className={cn('animate-entrance-1 flex flex-col gap-space-sm p-space-md', r.aktif.length > 0 && 'ring-1 ring-error/40')}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-body-sm font-semibold text-primary">Status penyaluran sekarang</span>
          <InfoPop judul="Status penyaluran">
            <p>Ketuk stop penyaluran yang masih berjalan untuk mengisi tindak lanjut dan jam penyaluran kembali.</p>
          </InfoPop>
        </div>
        {r.aktif.length ? (
          r.aktif.map((x) => (
            <Link key={x.id} to={x.ke ?? `/laporan/insiden/${encodeURIComponent(x.id)}`}>
              <HentiInfo h={x.h} />
            </Link>
          ))
        ) : (
          <span className="text-headline-md font-bold text-emerald-800">Semua produk tersalurkan normal</span>
        )}
        <div className="grid grid-cols-2 gap-space-sm">
          <Link to="/stop-penyaluran/baru" className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            Laporkan stop
          </Link>
          <Link to="/laporan/henti" className={buttonVariants({ size: 'lg', variant: 'glass' })}>
            <History aria-hidden="true" />
            Arsip
          </Link>
        </div>
      </GlassCard>

      <GlassCard level={2} className="animate-entrance-2 flex flex-col gap-space-sm p-space-md">
        <Field label="Bulan" htmlFor="sp-bulan">
          <PemilihBulan id="sp-bulan" max={todayIso().slice(0, 7)} value={bulan} onChange={(b) => setBulan(b)} />
        </Field>
        <section aria-label={`Ringkasan ${formatBulanTahun(new Date(`${bulan}-01T00:00:00`))}`} className="grid grid-cols-2 gap-space-sm lg:grid-cols-4">
          {[
            ['Kejadian', String(r.kejadian), 'stop penyaluran', r.kejadian > 0],
            ['Masih berhenti', String(r.aktif.length), 'belum dibuka kembali', r.aktif.length > 0],
            ['Total berhenti', r.totalMenit ? labelMenit(r.totalMenit) : '-', 'semua produk', false],
            ['Rata-rata', r.rataMenit ? labelMenit(r.rataMenit) : '-', 'per kejadian selesai', false],
          ].map(([l, v, sub, buruk]) => (
            <div key={String(l)} className="flex flex-col rounded-md bg-surface-container-low p-space-sm">
              <span className="text-body-sm font-semibold text-on-surface-variant">{l}</span>
              <span className={cn('tabular text-body-lg font-bold', buruk ? 'text-error' : 'text-on-surface')}>{v}</span>
              <span className="text-body-sm text-on-surface-variant">{sub}</span>
            </div>
          ))}
        </section>
      </GlassCard>

      <section aria-labelledby="sp-produk" className="animate-entrance-3 flex flex-col gap-space-sm">
        <SectionHeader id="sp-produk" title="Lama berhenti per produk" />
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          {!r.produk.length ? (
            <span className="text-center text-body-sm text-on-surface-variant">Tidak ada stop penyaluran pada bulan ini.</span>
          ) : (
            r.produk.map((p) => (
              <div key={p.produk} className="flex flex-col gap-1">
                <span className="flex items-center justify-between gap-space-sm text-body-sm">
                  <b className={cn('text-on-surface', p.berhenti && 'text-error')}>
                    {p.produk}
                    {p.berhenti ? ' · masih berhenti' : ''}
                  </b>
                  <span className="tabular text-on-surface-variant">
                    {p.kejadian}× · {labelMenit(p.menit)}
                  </span>
                </span>
                <div className="h-2 overflow-hidden rounded-full bg-surface-container-high" aria-hidden="true">
                  <div className={cn('h-full rounded-full', p.berhenti ? 'bg-error' : 'bg-primary')} style={{ width: `${Math.max(4, (p.menit / maks) * 100)}%` }} />
                </div>
              </div>
            ))
          )}
        </GlassCard>
      </section>

      {r.alasan.length > 0 && (
        <section aria-labelledby="sp-alasan" className="flex flex-col gap-space-sm">
          <SectionHeader id="sp-alasan" title="Alasan stop penyaluran" />
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 px-space-md">
            {r.alasan.map((a) => (
              <span key={a.alasan} className="flex items-center justify-between gap-space-sm py-space-xs text-body-sm">
                <span className="text-on-surface">{a.alasan}</span>
                <b className="tabular text-on-surface">{a.kejadian}×</b>
              </span>
            ))}
          </GlassCard>
        </section>
      )}
    </div>
  )
}

/** Form laporan stop penyaluran (terpisah dari laporan kerusakan). */
export function StopPenyaluranBaru() {
  const app = useApp()
  const keTerkirim = useKeTerkirim()
  const [id] = useState(() => genId('insiden'))
  const [produk, setProduk] = useState<string[]>([])
  const [nozzle, setNozzle] = useState<string[]>([])
  const [mulai, setMulai] = useState(() => waktuLokal())
  const [d, setD] = useState<InsidenData>(() => ({
    jenis: 'henti',
    kategori: KATEGORI_INSIDEN.henti[0],
    jam: '',
    lokasi: '',
    aset: '',
    uraian: '',
    penyebab: '',
    tindakanSegera: '',
    dampak: '',
    tingkat: 'sedang',
    pelapor: app.displayName === 'Mode lokal' ? app.settings.namaPetugasDefault : app.displayName,
    foto: [],
    status: 'terbuka',
    riwayat: [],
  }))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'foto' | 'kirim' | null>(null)
  const srcOf = usePhotoSrc(d.foto)
  // Foto dari kamera Lapor (tombol tengah bar bawah) ikut dilampirkan.
  const titipan = useRef(false)
  useEffect(() => {
    if (titipan.current) return
    titipan.current = true
    const media = ambilMedia().filter((m) => m.jenis === 'foto')
    if (!media.length) return
    setBusy('foto')
    void (async () => {
      try {
        for (const m of media) {
          const p = await app.backend.uploadPhoto(`daily-${id}`, m.blob, 'stop-penyaluran.jpg')
          setD((x) => ({ ...x, foto: [...x.foto, p] }))
          URL.revokeObjectURL(m.url)
        }
      } catch (e) {
        setError(`Gagal menyimpan foto: ${pesan(e)}`)
      } finally {
        setBusy(null)
      }
    })()
  }, [app.backend, id])
  const guard = useLeaveGuard({ active: true, title: 'Keluar tanpa mengirim laporan?', detail: 'Laporan stop penyaluran ini belum dikirim.' })
  if (!app.loaded) return <Loading />

  const s = app.settings
  const lokasi = [...lokasiOptions(s.jumlahPulau ?? 0, s.aparArea ?? DEFAULT_AREAS), 'Semua pulau pompa', LOKASI_DEPOT]
  // Kendala pengiriman: isian peralatan diganti nama Depot / Fuel Terminal (dari supply point plan pengiriman).
  const depot = d.lokasi === LOKASI_DEPOT
  const supply = [...new Set(app.plans.flatMap((p) => [p.supplyPoint, ...p.los.map((l) => l.supplyPoint ?? '')]).filter(Boolean))]
  const aset = depot ? supply : [...(s.dispensers ?? []).map((x) => x.nama), ...(s.nozzles ?? []).map((x) => x.nama), 'Tangki pendam', 'ATG']
  const set = (p: Partial<InsidenData>) => {
    setError(null)
    setD((x) => ({ ...x, ...p }))
  }
  // Kerusakan nozzle / pompa: peralatan diisi otomatis dari nozzle yang dicentang di langkah 1.
  const nozzleRusak = !depot && kenaNozzle(d.kategori) && (s.nozzles ?? []).length > 0
  const idDipilih = (s.nozzles ?? []).filter((n) => produk.includes(n.produk) && nozzle.includes(n.id)).map((n) => n.id)
  const asetAkhir = nozzleRusak ? ringkasNozzle(idDipilih, s.nozzles ?? [], s.dispensers ?? []) : d.aset.trim()

  const tambahFoto = async (files: File[]) => {
    setBusy('foto')
    try {
      const baru: Photo[] = []
      for (const f of files) baru.push(await app.backend.uploadPhoto(`daily-${id}`, await compressImage(f), 'stop-penyaluran.jpg'))
      setD((x) => ({ ...x, foto: [...x.foto, ...baru] }))
    } catch (e) {
      setError(`Gagal menyimpan foto: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  const kirim = async () => {
    if (!produk.length) return setError('Pilih produk yang penyalurannya dihentikan.')
    const tanpaNozzle = produk.filter((p) => (s.nozzles ?? []).some((n) => n.produk === p) && !(s.nozzles ?? []).some((n) => n.produk === p && nozzle.includes(n.id)))
    if (tanpaNozzle.length) return setError(`Centang nozzle ${tanpaNozzle.join(', ')} yang berhenti.`)
    if (!mulai) return setError('Isi waktu mulai berhenti.')
    if (mulai > waktuLokal()) return setError('Waktu mulai berhenti tidak boleh di masa depan.')
    if (!d.lokasi) return setError('Pilih lokasi.')
    if (d.lokasi === LOKASI_DEPOT && !d.aset.trim()) return setError('Isi nama Depot / Fuel Terminal.')
    if (nozzleRusak && !idDipilih.length) return setError('Centang nozzle yang rusak di langkah 1.')
    if (d.uraian.trim().length < 10) return setError('Tulis uraian / penyebab stop penyaluran (minimal 10 karakter).')
    if (!d.tindakanSegera.trim()) return setError('Isi tindakan yang sudah dilakukan.')
    if (!d.pelapor.trim()) return setError('Isi nama pelapor.')
    setBusy('kirim')
    try {
      const tanggal = mulai.slice(0, 10)
      const jam = mulai.slice(11, 16)
      const namaNozzle = (s.nozzles ?? []).filter((n) => produk.includes(n.produk) && nozzle.includes(n.id)).map((n) => n.nama)
      const data: InsidenData = {
        ...d,
        jam,
        aset: asetAkhir,
        ...(nozzleRusak && namaNozzle.length ? { nozzle: namaNozzle } : {}),
        pelapor: d.pelapor.trim(),
        henti: { produk, nozzle: namaNozzle, mulai },
        riwayat: [{ at: new Date().toISOString(), oleh: d.pelapor.trim(), status: 'terbuka', catatan: `Penyaluran ${produk.join(', ')}${namaNozzle.length ? ` (nozzle ${namaNozzle.join(', ')})` : ''} dihentikan sejak ${labelWaktu(mulai, formatTanggalIso)}` }],
      }
      await app.saveDaily({ id, kind: 'insiden', tanggal, shift: shiftKey(tanggal, jam)?.shift ?? 1, data, createdAt: Date.now(), updatedAt: Date.now(), createdBy: app.session.user?.id ?? null })
      guard.bypass()
      keTerkirim({
        judul: 'Stop penyaluran dilaporkan',
        detail: `${produk.join(', ')} berhenti sejak ${labelWaktu(mulai, formatTanggalIso)}`,
        baris: [
          ...(namaNozzle.length ? ([['Nozzle berhenti', namaNozzle.join(', ')]] as [string, string][]) : []),
          ['Alasan', d.kategori],
          ['Lokasi', `${d.lokasi}${asetAkhir ? `, ${asetAkhir}` : ''}`],
          ['Foto', `${d.foto.length} foto`],
          ['Pelapor', d.pelapor.trim()],
        ],
        aksi: [
          { to: `/laporan/insiden/${encodeURIComponent(id)}`, label: 'Lihat laporan & tindak lanjut' },
          { to: '/stop-penyaluran', label: 'Ke dashboard stop penyaluran' },
        ],
      })
    } catch (e) {
      setError(pesan(e))
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-space-md">
      <div className="animate-entrance-1 flex items-center gap-space-sm px-space-xs">
        <IkonIlustrasi nama="stop" className="size-14" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-headline-md font-bold leading-tight text-on-surface">Lapor stop penyaluran</span>
        </span>
        <InfoPop judul="Lapor stop penyaluran">
          <p>Penyaluran dibuka kembali lewat tindak lanjut, dengan mengisi jam penyaluran kembali.</p>
        </InfoPop>
      </div>

      <Bagian no={1} judul="Produk apa yang berhenti?" className="animate-entrance-2">
        <PilihProduk
          value={produk}
          onChange={(v) => {
            setError(null)
            // Produk baru: semua nozzle-nya langsung tercentang; produk yang dilepas: centangnya dibuang.
            const baru = v.filter((p) => !produk.includes(p))
            const ids = (s.nozzles ?? []).filter((n) => v.includes(n.produk)).map((n) => n.id)
            setNozzle((x) => [...new Set([...x, ...(s.nozzles ?? []).filter((n) => baru.includes(n.produk)).map((n) => n.id)])].filter((id) => ids.includes(id)))
            setProduk(v)
          }}
          options={produkSpbu(s)}
        />
        <PilihNozzle produk={produk} nozzles={s.nozzles ?? []} value={nozzle} onChange={(v) => (setError(null), setNozzle(v))} />
        <Tanya label="Mulai berhenti" htmlFor="sp-mulai">
          <Input id="sp-mulai" type="datetime-local" max={waktuLokal()} value={mulai} onChange={(e) => (setError(null), setMulai(e.target.value))} />
        </Tanya>
      </Bagian>

      <Bagian no={2} judul="Kenapa berhenti?" className="animate-entrance-3">
        <Tanya label="Alasan">
          <PilihChip label="Alasan" value={d.kategori} onChange={(v) => set({ kategori: v })} options={KATEGORI_INSIDEN.henti} />
        </Tanya>
        <Tanya label="Lokasi" htmlFor="sp-lokasi">
          <Select value={d.lokasi || undefined} onValueChange={(v) => set({ lokasi: v, aset: '', ...(v === LOKASI_DEPOT ? { kategori: LOKASI_DEPOT } : {}) })}>
            <SelectTrigger id="sp-lokasi">
              <SelectValue placeholder="Pilih lokasi" />
            </SelectTrigger>
            <SelectContent>
              {lokasi.map((l) => (
                <SelectItem key={l} value={l}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Tanya>
        {nozzleRusak ? (
          <div className="flex flex-col rounded-md bg-surface-container-low px-space-sm py-space-xs text-body-sm">
            <span className="text-on-surface-variant">Nozzle yang rusak</span>
            <b className="text-on-surface">{asetAkhir || 'Centang nozzle di langkah 1 (boleh lebih dari satu)'}</b>
          </div>
        ) : (
          <Tanya label={depot ? 'Depot / Fuel Terminal' : 'Dispenser / nozzle'} opsional={!depot} htmlFor="sp-aset">
            <Input id="sp-aset" list="sp-aset-list" autoComplete="off" placeholder={depot ? 'Mis. FT Kediri' : 'Mis. Nozzle 2'} value={d.aset} onChange={(e) => set({ aset: e.target.value })} />
            <datalist id="sp-aset-list">
              {aset.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </Tanya>
        )}
        <Tanya label="Ceritakan penyebabnya" htmlFor="sp-uraian" hint="Mis. nozzle 2 Pertalite bocor di selang, penyaluran Pertalite di pulau 1 dihentikan.">
          <Textarea id="sp-uraian" value={d.uraian} onChange={(e) => set({ uraian: e.target.value })} />
        </Tanya>
      </Bagian>

      <Bagian no={3} judul="Penanganan" className="animate-entrance-4">
        <Tanya label="Apa yang sudah dilakukan?" htmlFor="sp-tindakan">
          <Textarea id="sp-tindakan" className="min-h-[64px]" placeholder="Mis. nozzle diberi tanda, pelanggan diarahkan ke pulau 2, teknisi dihubungi" value={d.tindakanSegera} onChange={(e) => set({ tindakanSegera: e.target.value })} />
        </Tanya>
        <Tanya label="Dampak ke pelayanan" opsional htmlFor="sp-dampak">
          <Input id="sp-dampak" autoComplete="off" placeholder="Mis. antrean, pelanggan dialihkan" value={d.dampak} onChange={(e) => set({ dampak: e.target.value })} />
        </Tanya>
        <Tanya label="Tingkat risiko">
          <PilihRisiko value={d.tingkat} onChange={(v) => set({ tingkat: v })} />
        </Tanya>
      </Bagian>

      <Bagian no={4} judul="Foto" sub="Tidak wajib, tapi memudahkan pengecekan.">
        <PhotoSlot
          label="Foto stop penyaluran"
          sembunyiJudul
          photos={d.foto}
          required={false}
          busy={busy === 'foto'}
          srcOf={srcOf}
          onAdd={(f) => void tambahFoto(f)}
          onRemove={(i) => {
            const t = d.foto[i]
            set({ foto: d.foto.filter((_, j) => j !== i) })
            if (t) void app.backend.deletePhoto(t).catch(() => {})
          }}
        />
      </Bagian>

      <GlassCard level={2} className="flex flex-col gap-space-md p-space-md">
        <Pelapor id="sp-pelapor" value={d.pelapor} onChange={(v) => set({ pelapor: v })} />
      </GlassCard>
      <ErrorBox text={error} />
      <BilahAksi>
        <Button size="lg" disabled={busy !== null} onClick={() => void kirim()}>
          {busy === 'kirim' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
          Kirim laporan stop penyaluran
        </Button>
      </BilahAksi>
      {guard.dialog}
    </div>
  )
}
