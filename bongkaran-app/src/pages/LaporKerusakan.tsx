import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, CircleAlert, CircleCheck, Eye, Info, LoaderCircle, Send, TriangleAlert, UserRound, Wrench } from 'lucide-react'
import { kenaNozzle, PilihNozzle, PilihNozzleRusak, PilihProduk, ringkasNozzle } from '@/components/insiden/henti'
import { Pelapor, PilihRisiko, PilihYaTidak, Tanya } from '@/components/insiden/form-ui'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { PhotoSlot } from '@/components/bongkaran/photo-slot'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_AREAS, lokasiOptions, namaPulau } from '@/lib/apar'
import { useApp } from '@/lib/app-state'
import type { InsidenRecord } from '@/lib/daily'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { compressImage, genId } from '@/lib/image'
import { KATEGORI_INSIDEN, labelWaktu, produkSpbu, waktuLokal, type InsidenData, type TingkatInsiden } from '@/lib/insiden'
import { ambilMedia } from '@/lib/lapor-media'
import { shiftKey, shiftLabel } from '@/lib/shift'
import type { Photo } from '@/lib/sop'
import { usePhotoSrc } from '@/lib/use-photo-src'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const KAT_NOZZLE = KATEGORI_INSIDEN.kerusakan[0]

/** Alat selain dispenser, dengan contoh singkat agar petugas tidak ragu memilih. */
const ASET_LAIN: [string, string][] = [
  ['Tangki pendam / ATG', 'Sensor ATG, pipa isi, manhole'],
  ['Listrik / genset / panel', 'Panel, genset, lampu kanopi'],
  ['Bangunan / kanopi', 'Atap, lantai, toilet, musala'],
  ['APAR / proteksi kebakaran', 'Tabung, selang, rambu'],
  ['Lainnya', 'Tulis sendiri'],
]

const GEJALA = {
  nozzle: ['BBM tidak keluar', 'Aliran lambat', 'Angka meter mati / error', 'Bocor / menetes', 'Selang sobek', 'Nozzle tidak mau berhenti (auto-stop rusak)', 'Struk tidak keluar', 'Lainnya'],
  lain: ['Mati total', 'Rusak sebagian', 'Bocor', 'Bunyi / bau tidak normal', 'Hilang / dicuri', 'Lainnya'],
}

const TINDAKAN = ['Diberi tanda rusak', 'Dipasang cone / pembatas', 'Pelanggan diarahkan ke nozzle lain', 'Sudah lapor teknisi', 'Belum ada']

type Pakai = 'ya' | 'sebagian' | 'tidak'
const PAKAI: { v: Pakai; judul: string; sub: string }[] = [
  { v: 'ya', judul: 'Ya, normal', sub: 'Hanya perlu diperbaiki' },
  { v: 'sebagian', judul: 'Sebagian', sub: 'Bisa dipakai tapi bermasalah' },
  { v: 'tidak', judul: 'Tidak bisa dipakai', sub: 'Penyaluran dari alat ini berhenti' },
]
const LABEL_PAKAI: Record<Pakai, string> = { ya: 'Ya, masih normal', sebagian: 'Sebagian, bermasalah', tidak: 'Tidak bisa dipakai' }

/** Risiko awal dari jawaban: tidak bisa dipakai / bocor / auto-stop rusak = tinggi; sebagian = sedang. */
function risikoDari(pakai: Pakai | null, gejala: string[]): TingkatInsiden {
  if (pakai === 'tidak' || gejala.some((g) => /bocor|auto-stop/i.test(g))) return 'tinggi'
  return pakai === 'sebagian' ? 'sedang' : 'rendah'
}

function sejak(ms: number) {
  const menit = Math.max(1, Math.round((Date.now() - ms) / 60000))
  if (menit < 60) return `${menit} menit lalu`
  const jam = Math.round(menit / 60)
  return jam < 24 ? `${jam} jam lalu` : `${Math.round(jam / 24)} hari lalu`
}

const JUMLAH_LANGKAH = 5
const JUDUL_LANGKAH = ['Foto kerusakan', 'Apa yang rusak?', 'Kondisinya?', 'Masih bisa dipakai?', 'Cek sebelum kirim']

/** Pilihan besar satu baris (judul + keterangan), dipakai untuk pertanyaan satu jawaban. */
function Pilihan({ aktif, onClick, judul, sub, className }: { aktif: boolean; onClick: () => void; judul: string; sub?: string; className?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={aktif}
      onClick={onClick}
      className={cn(
        'flex min-h-14 w-full items-center gap-space-sm rounded-lg px-space-md py-space-sm text-left transition-colors',
        aktif ? 'bg-primary-fixed ring-2 ring-primary' : 'bg-surface-container-lowest ring-1 ring-outline-variant active:bg-surface-container-low',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border-2', aktif ? 'border-primary' : 'border-outline')}>
        {aktif && <span className="size-2.5 rounded-full bg-primary" />}
      </span>
      <span className="flex min-w-0 flex-col">
        <b className="text-body-md text-on-surface">{judul}</b>
        {sub && <span className="text-body-sm text-on-surface-variant">{sub}</span>}
      </span>
    </button>
  )
}

/** Chip pilihan ganda. */
function Chips({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-space-xs">
      {options.map((o) => {
        const on = value.includes(o)
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn('min-h-11 rounded-full px-space-md text-body-sm font-semibold transition-colors', on ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest text-on-surface ring-1 ring-outline-variant')}
          >
            {o}
          </button>
        )
      })}
    </div>
  )
}

function Ringkas({ label, children, onUbah }: { label: string; children: ReactNode; onUbah?: () => void }) {
  return (
    <div className="flex items-start gap-space-sm py-space-sm">
      <span className="w-24 shrink-0 text-body-sm text-on-surface-variant">{label}</span>
      <span className="min-w-0 flex-1 text-body-sm font-semibold text-on-surface">{children}</span>
      {onUbah && (
        <button type="button" onClick={onUbah} className="touch-44 -my-2 shrink-0 text-body-sm font-semibold text-primary">
          Ubah
        </button>
      )}
    </div>
  )
}

/**
 * Lapor kerusakan, satu pertanyaan per layar: foto → apa yang rusak (nozzle per dispenser, bisa lebih dari satu,
 * atau alat lain) → kondisi → masih bisa dipakai & tindakan → cek & kirim → status laporan. Bila nozzle tidak
 * bisa dipakai, stop penyaluran nozzle itu tercatat otomatis.
 */
export function LaporKerusakan() {
  const app = useApp()
  const [id] = useState(() => genId('insiden'))
  const [langkah, setLangkah] = useState(0)
  const [foto, setFoto] = useState<Photo[]>([])
  const [video, setVideo] = useState<Photo[]>([])
  const [rusak, setRusak] = useState<string[]>([])
  const [asetLain, setAsetLain] = useState<string | null>(null)
  const [asetTeks, setAsetTeks] = useState('')
  const [lokasi, setLokasi] = useState('')
  const [abaikanDobel, setAbaikanDobel] = useState(false)
  const [gejala, setGejala] = useState<string[]>([])
  const [catatan, setCatatan] = useState('')
  const [pakai, setPakai] = useState<Pakai | null>(null)
  const [tindakan, setTindakan] = useState<string[]>([])
  // Alat selain nozzle yang tidak bisa dipakai: tanyakan apakah penyaluran BBM ikut berhenti.
  const [hentiLain, setHentiLain] = useState<boolean | null>(null)
  const [produk, setProduk] = useState<string[]>([])
  const [nozzleHenti, setNozzleHenti] = useState<string[]>([])
  const [mulai, setMulai] = useState(() => waktuLokal())
  const [risiko, setRisiko] = useState<TingkatInsiden | null>(null)
  const [pelapor, setPelapor] = useState(() => (app.displayName === 'Mode lokal' ? app.settings.namaPetugasDefault : app.displayName))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'foto' | 'kirim' | null>(null)
  const [terkirim, setTerkirim] = useState<{ waktu: string; aset: string; risiko: TingkatInsiden; henti: string | null } | null>(null)
  const srcOf = usePhotoSrc([...foto, ...video])
  const atasRef = useRef<HTMLDivElement>(null)

  // Foto & video bercap waktu dari kamera Lapor langsung diunggah ke laporan ini.
  const titipan = useRef(false)
  useEffect(() => {
    if (titipan.current) return
    titipan.current = true
    const media = ambilMedia()
    if (!media.length) return
    setBusy('foto')
    void (async () => {
      try {
        for (const m of media) {
          const p = await app.backend.uploadPhoto(`daily-${id}`, m.blob, m.jenis === 'video' ? 'video-kejadian' : 'kerusakan.jpg')
          if (m.jenis === 'video') setVideo((x) => [...x, p])
          else setFoto((x) => [...x, p])
          URL.revokeObjectURL(m.url)
        }
      } catch (e) {
        setError(`Gagal menyimpan foto/video: ${pesan(e)}`)
      } finally {
        setBusy(null)
      }
    })()
  }, [app.backend, id])

  const s = app.settings
  const nozzles = useMemo(() => s.nozzles ?? [], [s.nozzles])
  const dispensers = useMemo(() => s.dispensers ?? [], [s.dispensers])
  const terbuka = useMemo(
    () => app.daily.filter((x): x is InsidenRecord => x.kind === 'insiden' && x.data.status !== 'selesai' && (x.data.jenis === 'kerusakan' || (!!x.data.henti && !x.data.henti.selesai))),
    [app.daily],
  )
  const guard = useLeaveGuard({ active: !terkirim, title: 'Keluar tanpa mengirim laporan?', detail: 'Laporan kerusakan ini belum dikirim.' })
  if (!app.loaded) return <Loading />

  const pakaiNozzle = rusak.length > 0
  const dipilih = nozzles.filter((n) => rusak.includes(n.id))
  const asetAkhir = pakaiNozzle ? ringkasNozzle(rusak, nozzles, dispensers) : asetLain === 'Lainnya' ? asetTeks.trim() : (asetLain ?? '')
  const kategori = pakaiNozzle ? KAT_NOZZLE : (asetLain ?? '')
  // Lokasi nozzle dari pulau dispenser-nya; alat lain dipilih petugas.
  const pulauNozzle = [...new Set(dipilih.map((n) => dispensers.find((d) => d.id === n.dispenserId)?.pulau).filter((p): p is string => !!p))]
  const lokasiAkhir = pakaiNozzle && pulauNozzle.length ? pulauNozzle.map((p) => (/^\d+$/.test(p) ? namaPulau(Number(p)) : `Pulau ${p}`)).join(', ') : lokasi
  const opsiLokasi = [...lokasiOptions(s.jumlahPulau ?? 0, s.aparArea ?? DEFAULT_AREAS), 'Area lain']
  const opsiGejala = pakaiNozzle || kenaNozzle(kategori) ? GEJALA.nozzle : GEJALA.lain
  // Laporan yang masih terbuka untuk nozzle yang sama, supaya tidak dobel.
  const dobel = dipilih.flatMap((n) => {
    const r = terbuka.find((x) => (x.data.nozzle ?? []).includes(n.nama) || (x.data.henti?.nozzle ?? []).includes(n.nama))
    return r ? [{ n, r }] : []
  })
  const henti = pakaiNozzle ? pakai === 'tidak' : pakai === 'tidak' && hentiLain === true
  const hentiProduk = pakaiNozzle ? [...new Set(dipilih.map((n) => n.produk))] : produk
  const hentiNama = pakaiNozzle ? dipilih.map((n) => n.nama) : nozzles.filter((n) => produk.includes(n.produk) && nozzleHenti.includes(n.id)).map((n) => n.nama)
  const risikoAkhir = risiko ?? risikoDari(pakai, gejala)
  const sekarang = waktuLokal()
  const tanggal = todayIso()
  const jam = sekarang.slice(11, 16)
  const shift = shiftKey(tanggal, jam)?.shift ?? 1

  const ke = (n: number) => {
    setError(null)
    setLangkah(n)
    atasRef.current?.scrollIntoView({ block: 'start' })
    window.scrollTo({ top: 0 })
  }

  const tambahFoto = async (files: File[]) => {
    setBusy('foto')
    try {
      for (const f of files) {
        const p = await app.backend.uploadPhoto(`daily-${id}`, await compressImage(f), 'kerusakan.jpg')
        setFoto((x) => [...x, p])
      }
      setError(null)
    } catch (e) {
      setError(`Gagal menyimpan foto: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }

  // Validasi tiap langkah sebelum lanjut.
  const cek = (n: number): string | null => {
    if (n === 0) return foto.length || video.length ? null : 'Ambil minimal 1 foto kerusakan.'
    if (n === 1) {
      if (!pakaiNozzle && !asetLain) return 'Pilih nozzle atau alat yang rusak.'
      if (asetLain === 'Lainnya' && asetTeks.trim().length < 3) return 'Tulis nama alat yang rusak.'
      if (!lokasiAkhir) return 'Pilih lokasinya.'
      if (dobel.length && !abaikanDobel) return 'Nozzle ini sudah dilaporkan. Buka laporan itu atau pilih Tetap buat baru.'
      return null
    }
    if (n === 2) {
      if (!gejala.length) return 'Pilih minimal satu kondisi.'
      if (gejala.includes('Lainnya') && catatan.trim().length < 5) return 'Tulis keterangan untuk kondisi Lainnya.'
      return null
    }
    if (n === 3) {
      if (!pakai) return 'Pilih apakah alat masih bisa dipakai.'
      if (!pakaiNozzle && pakai === 'tidak') {
        if (hentiLain === null) return 'Jawab apakah penyaluran BBM ikut berhenti.'
        if (hentiLain) {
          if (!produk.length) return 'Pilih produk yang penyalurannya berhenti.'
          const tanpa = produk.filter((p) => nozzles.some((z) => z.produk === p) && !nozzles.some((z) => z.produk === p && nozzleHenti.includes(z.id)))
          if (tanpa.length) return `Centang nozzle ${tanpa.join(', ')} yang berhenti.`
        }
      }
      if (henti && (!mulai || mulai > waktuLokal())) return 'Isi jam mulai berhenti (tidak boleh di masa depan).'
      if (!tindakan.length) return 'Pilih tindakan yang sudah dilakukan.'
      return null
    }
    if (!pelapor.trim()) return 'Isi nama pelapor.'
    return null
  }
  const lanjut = () => {
    const e = cek(langkah)
    if (e) return setError(e)
    ke(langkah + 1)
  }

  const kirim = async () => {
    for (let n = 0; n <= 4; n++) {
      const e = cek(n)
      if (e) {
        ke(n)
        return setError(e)
      }
    }
    setBusy('kirim')
    try {
      const uraian = `${gejala.join(', ')}${catatan.trim() ? `. ${catatan.trim()}` : ''}`
      const catatanHenti = henti ? `; penyaluran ${hentiProduk.join(', ')}${hentiNama.length ? ` (nozzle ${hentiNama.join(', ')})` : ''} dihentikan sejak ${labelWaktu(mulai, formatTanggalIso)}` : ''
      const data: InsidenData = {
        jenis: 'kerusakan',
        kategori,
        jam,
        lokasi: lokasiAkhir,
        aset: asetAkhir,
        ...(pakaiNozzle ? { nozzle: dipilih.map((n) => n.nama) } : {}),
        gejala,
        bisaDipakai: pakai ?? undefined,
        uraian,
        penyebab: '',
        tindakanSegera: tindakan.join(', '),
        dampak: pakai ? LABEL_PAKAI[pakai] : '',
        tingkat: risikoAkhir,
        pelapor: pelapor.trim(),
        foto,
        ...(video.length ? { video } : {}),
        status: 'terbuka',
        pic: '',
        targetSelesai: '',
        ...(henti ? { henti: { produk: hentiProduk, nozzle: hentiNama, mulai } } : {}),
        riwayat: [{ at: new Date().toISOString(), oleh: pelapor.trim(), status: 'terbuka', catatan: `Laporan dibuat${catatanHenti}` }],
      }
      await app.saveDaily({ id, kind: 'insiden', tanggal, shift, data, createdAt: Date.now(), updatedAt: Date.now(), createdBy: app.session.user?.id ?? null })
      guard.bypass()
      setTerkirim({ waktu: `${formatTanggalIso(tanggal)}, ${jam}`, aset: asetAkhir, risiko: risikoAkhir, henti: henti ? `${hentiNama.length ? `Nozzle ${hentiNama.join(', ')}` : hentiProduk.join(', ')} sejak ${mulai.slice(11, 16)}` : null })
      window.scrollTo({ top: 0 })
    } catch (e) {
      setError(pesan(e))
    } finally {
      setBusy(null)
    }
  }

  if (terkirim) return <Terkirim id={id} info={terkirim} />

  const tombolLanjut = (
    <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 flex gap-space-sm pt-space-xs">
      {langkah > 0 && (
        <Button variant="glass" size="lg" className="w-14 shrink-0 px-0" aria-label="Kembali" onClick={() => ke(langkah - 1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
      )}
      {langkah < 4 ? (
        <Button size="lg" className="flex-1" disabled={busy !== null} onClick={lanjut}>
          {busy === 'foto' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          Lanjut
        </Button>
      ) : (
        <Button size="lg" className="flex-1" disabled={busy !== null} onClick={() => void kirim()}>
          {busy === 'kirim' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
          Kirim laporan
        </Button>
      )}
    </div>
  )

  return (
    <div ref={atasRef} className="flex flex-col gap-space-md">
      <div className="flex flex-col gap-space-xs px-space-xs">
        <span className="text-body-sm font-semibold text-on-surface-variant">
          Lapor kerusakan · Langkah {langkah + 1} dari {JUMLAH_LANGKAH}
        </span>
        <div aria-hidden="true" className="grid grid-cols-5 gap-1">
          {Array.from({ length: JUMLAH_LANGKAH }, (_, i) => (
            <span key={i} className={cn('h-1.5 rounded-full', i <= langkah ? 'bg-primary' : 'bg-surface-container-high')} />
          ))}
        </div>
        <h2 className="mt-space-xs text-headline-md font-bold text-on-surface">{langkah === 2 && pakaiNozzle ? `Kondisi nozzle ${dipilih.map((n) => n.nama).join(', ')}?` : JUDUL_LANGKAH[langkah]}</h2>
      </div>

      {langkah === 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
          <span className="text-body-sm text-on-surface-variant">Foto alat yang rusak dari dekat, lalu dari jauh.</span>
          <PhotoSlot
            label="Foto kerusakan"
            sembunyiJudul
            photos={foto}
            required
            busy={busy === 'foto'}
            srcOf={srcOf}
            onAdd={(f) => void tambahFoto(f)}
            onRemove={(i) => {
              const t = foto[i]
              setFoto(foto.filter((_, j) => j !== i))
              if (t) void app.backend.deletePhoto(t).catch(() => {})
            }}
          />
          {video.map((v) => (srcOf(v) ? <video key={v.id} src={srcOf(v)} controls playsInline className="max-h-60 w-full rounded-md bg-black" /> : null))}
        </GlassCard>
      )}

      {langkah === 1 && (
        <>
          {nozzles.length > 0 && (
            <section aria-label="Nozzle" className="flex flex-col gap-space-xs">
              <span className="px-space-xs text-body-sm text-on-surface-variant">Ketuk nozzle yang rusak, boleh lebih dari satu. Pompa/dispenser rusak: ketuk Pilih semua.</span>
              <PilihNozzleRusak
                nozzles={nozzles}
                dispensers={dispensers}
                value={rusak}
                onChange={(v) => {
                  setError(null)
                  setRusak(v)
                  setAbaikanDobel(false)
                  if (v.length) setAsetLain(null)
                }}
              />
            </section>
          )}
          {dobel.length > 0 && !abaikanDobel && (
            <div role="alert" className="flex flex-col gap-space-xs rounded-lg bg-amber-50 p-space-md text-body-sm text-amber-900 ring-1 ring-amber-300">
              {dobel.map(({ n, r }) => (
                <span key={n.id} className="flex items-start gap-2">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <b>Nozzle {n.nama}</b> sudah dilaporkan {sejak(r.createdAt)} oleh {r.data.pelapor || '-'} dan belum selesai.
                  </span>
                </span>
              ))}
              <span>Supaya tidak dobel, cek laporan itu dulu. Tambahkan info lewat tindak lanjut di sana.</span>
              <div className="flex flex-wrap gap-space-xs">
                <Link to={`/laporan/insiden/${encodeURIComponent(dobel[0].r.id)}`} className={buttonVariants({ size: 'sm' })}>
                  Buka laporan itu
                </Link>
                <Button size="sm" variant="glass" onClick={() => (setError(null), setAbaikanDobel(true))}>
                  Tetap buat baru
                </Button>
              </div>
            </div>
          )}
          <section aria-label="Alat lain" className="flex flex-col gap-space-xs">
            <span className="px-space-xs text-body-sm font-semibold text-on-surface-variant">{nozzles.length ? 'Bukan dispenser?' : 'Alat yang rusak'}</span>
            <div role="radiogroup" aria-label="Alat lain yang rusak" className="grid grid-cols-1 gap-space-xs sm:grid-cols-2">
              {(nozzles.length ? ASET_LAIN : [[KAT_NOZZLE, 'Dispenser, nozzle, selang'] as [string, string], ...ASET_LAIN]).map(([a, sub]) => (
                <Pilihan
                  key={a}
                  aktif={asetLain === a}
                  judul={a}
                  sub={sub}
                  onClick={() => {
                    setError(null)
                    setAsetLain(a)
                    setRusak([])
                  }}
                />
              ))}
            </div>
            {asetLain === 'Lainnya' && (
              <Tanya label="Nama alat yang rusak" htmlFor="lk-aset">
                <Input id="lk-aset" autoComplete="off" placeholder="Mis. Kompresor angin" value={asetTeks} onChange={(e) => (setError(null), setAsetTeks(e.target.value))} />
              </Tanya>
            )}
            {(asetLain || (pakaiNozzle && !pulauNozzle.length)) && (
              <Tanya label="Di mana?" htmlFor="lk-lokasi">
                <Select value={lokasi || undefined} onValueChange={(v) => (setError(null), setLokasi(v))}>
                  <SelectTrigger id="lk-lokasi">
                    <SelectValue placeholder="Pilih lokasi" />
                  </SelectTrigger>
                  <SelectContent>
                    {opsiLokasi.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Tanya>
            )}
          </section>
        </>
      )}

      {langkah === 2 && (
        <GlassCard level={2} className="flex flex-col gap-space-md p-space-md">
          <Tanya label="Pilih yang terlihat" hint="Boleh lebih dari satu.">
            <Chips label="Kondisi" options={opsiGejala} value={gejala} onChange={(v) => (setError(null), setGejala(v))} />
          </Tanya>
          <Tanya label="Keterangan tambahan" opsional={!gejala.includes('Lainnya')} htmlFor="lk-catatan">
            <Textarea id="lk-catatan" className="min-h-[72px]" placeholder="Mis. angka meter berkedip sejak pagi" value={catatan} onChange={(e) => (setError(null), setCatatan(e.target.value))} />
          </Tanya>
        </GlassCard>
      )}

      {langkah === 3 && (
        <>
          <div role="radiogroup" aria-label="Masih bisa dipakai?" className="flex flex-col gap-space-xs">
            {PAKAI.map((o) => (
              <Pilihan key={o.v} aktif={pakai === o.v} judul={o.judul} sub={o.sub} onClick={() => (setError(null), setPakai(o.v))} />
            ))}
          </div>
          {pakai === 'tidak' && pakaiNozzle && (
            <div className="flex items-start gap-2 rounded-lg bg-primary-fixed/60 p-space-md text-body-sm text-on-surface">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                <b>Stop penyaluran dicatat otomatis</b> untuk Nozzle {hentiNama.join(', ')} ({hentiProduk.join(', ')}). Dibuka lagi saat tindak lanjut perbaikan diisi.
              </span>
            </div>
          )}
          {pakai === 'tidak' && !pakaiNozzle && (
            <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
              <PilihYaTidak label="Penyaluran BBM ikut berhenti?" value={hentiLain} onChange={(v) => (setError(null), setHentiLain(v))} tidak="Tidak" ya="Ya, berhenti" />
              {hentiLain && (
                <>
                  <PilihProduk
                    value={produk}
                    onChange={(v) => {
                      setError(null)
                      const baru = v.filter((p) => !produk.includes(p))
                      const ids = nozzles.filter((n) => v.includes(n.produk)).map((n) => n.id)
                      setNozzleHenti((x) => [...new Set([...x, ...nozzles.filter((n) => baru.includes(n.produk)).map((n) => n.id)])].filter((i) => ids.includes(i)))
                      setProduk(v)
                    }}
                    options={produkSpbu(s)}
                  />
                  <PilihNozzle produk={produk} nozzles={nozzles} value={nozzleHenti} onChange={(v) => (setError(null), setNozzleHenti(v))} />
                </>
              )}
            </GlassCard>
          )}
          {henti && (
            <Tanya label="Mulai berhenti" htmlFor="lk-mulai">
              <Input id="lk-mulai" type="datetime-local" max={waktuLokal()} value={mulai} onChange={(e) => (setError(null), setMulai(e.target.value))} />
            </Tanya>
          )}
          <Tanya label="Yang sudah dilakukan" hint="Boleh lebih dari satu.">
            <Chips
              label="Yang sudah dilakukan"
              options={TINDAKAN}
              value={tindakan}
              onChange={(v) => {
                setError(null)
                // "Belum ada" tidak bisa digabung dengan tindakan lain.
                const tambah = v.find((x) => !tindakan.includes(x))
                setTindakan(tambah === 'Belum ada' ? ['Belum ada'] : v.filter((x) => x !== 'Belum ada'))
              }}
            />
          </Tanya>
        </>
      )}

      {langkah === 4 && (
        <>
          {foto.length > 0 && (
            <div className="flex gap-space-xs overflow-x-auto">
              {foto.map((p) => (srcOf(p) ? <img key={p.id} src={srcOf(p)} alt="Foto kerusakan" className="size-16 shrink-0 rounded-md object-cover" /> : <span key={p.id} className="size-16 shrink-0 animate-pulse rounded-md bg-surface-container" />))}
            </div>
          )}
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/40 px-space-md py-space-xs">
            <Ringkas label="Alat" onUbah={() => ke(1)}>
              {asetAkhir}
            </Ringkas>
            <Ringkas label="Lokasi">{lokasiAkhir}</Ringkas>
            <Ringkas label="Kondisi" onUbah={() => ke(2)}>
              {gejala.join(', ')}
              {catatan.trim() && <span className="block font-normal text-on-surface-variant">{catatan.trim()}</span>}
            </Ringkas>
            <Ringkas label="Bisa dipakai" onUbah={() => ke(3)}>
              {pakai ? LABEL_PAKAI[pakai] : '-'}
              {henti && <span className="block font-normal text-error">Penyaluran berhenti sejak {labelWaktu(mulai, formatTanggalIso)}</span>}
            </Ringkas>
            <Ringkas label="Tindakan">{tindakan.join(', ')}</Ringkas>
            <Ringkas label="Waktu">
              {formatTanggalIso(tanggal)}, {jam} · {shiftLabel(shift)}
            </Ringkas>
          </GlassCard>
          <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
            <Tanya label="Tingkat risiko" hint={risiko ? undefined : 'Dihitung dari jawaban Anda. Ketuk pilihan lain bila kurang tepat.'}>
              <PilihRisiko value={risikoAkhir} onChange={(v) => setRisiko(v)} />
            </Tanya>
            <Pelapor id="lk-pelapor" value={pelapor} onChange={(v) => (setError(null), setPelapor(v))} />
          </GlassCard>
        </>
      )}

      <ErrorBox text={error} />
      {tombolLanjut}
    </div>
  )
}

const TONE_RISIKO: Record<TingkatInsiden, string> = { rendah: 'bg-emerald-50 text-emerald-800', sedang: 'bg-amber-50 text-amber-900', tinggi: 'bg-error-container text-on-error-container' }

/** Layar setelah terkirim: ringkasan dan alur status sampai Closed. */
function Terkirim({ id, info }: { id: string; info: { waktu: string; aset: string; risiko: TingkatInsiden; henti: string | null } }) {
  const IkonRisiko = info.risiko === 'rendah' ? CircleCheck : CircleAlert
  const alur: { judul: string; sub: string; ikon: typeof Wrench; status: 'selesai' | 'sekarang' | 'nanti' }[] = [
    { judul: 'Dilaporkan', sub: `${info.waktu} · Anda`, ikon: CircleCheck, status: 'selesai' },
    { judul: 'PIC ditetapkan ABH', sub: 'Menunggu. ABH sudah diberi notifikasi.', ikon: UserRound, status: 'sekarang' },
    { judul: 'Diperbaiki', sub: 'PIC mengunggah foto sesudah perbaikan', ikon: Wrench, status: 'nanti' },
    { judul: 'Dicek & ditutup', sub: 'Laporan Closed setelah perbaikan terbukti', ikon: Eye, status: 'nanti' },
  ]
  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex flex-col items-center gap-space-xs pt-space-sm text-center">
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CircleCheck className="size-9" />
        </span>
        <h2 className="text-headline-md font-bold text-on-surface">Laporan terkirim</h2>
        <span className="text-body-sm text-on-surface-variant">{info.aset}</span>
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-body-sm font-semibold', TONE_RISIKO[info.risiko])}>
          <IkonRisiko aria-hidden="true" className="size-3.5" />
          Risiko {info.risiko}
        </span>
      </div>
      {info.henti && (
        <div className="flex items-start gap-2 rounded-lg bg-primary-fixed/60 p-space-md text-body-sm text-on-surface">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>Stop penyaluran {info.henti} tercatat dan tampil di Dashboard Operation.</span>
        </div>
      )}
      <GlassCard level={2} className="p-space-md">
        <ol aria-label="Status laporan" className="flex flex-col">
          {alur.map((a, i) => {
            const Ikon = a.ikon
            return (
              <li key={a.judul} className="relative flex gap-space-sm pb-space-md last:pb-0">
                {i < alur.length - 1 && <span aria-hidden="true" className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 bg-outline-variant/60" />}
                <span
                  aria-hidden="true"
                  className={cn(
                    'z-[1] flex size-8 shrink-0 items-center justify-center rounded-full',
                    a.status === 'selesai' ? 'bg-emerald-600 text-white' : a.status === 'sekarang' ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant',
                  )}
                >
                  <Ikon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col pt-1">
                  <b className={cn('text-body-md', a.status === 'nanti' ? 'text-on-surface-variant' : 'text-on-surface')}>
                    {a.judul}
                    {a.status === 'sekarang' && <span className="sr-only"> (tahap sekarang)</span>}
                  </b>
                  <span className="text-body-sm text-on-surface-variant">{a.sub}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </GlassCard>
      <div className="grid grid-cols-2 gap-space-sm">
        <Link to="/lapor" className={buttonVariants({ variant: 'glass', size: 'lg' })}>
          Lapor lagi
        </Link>
        <Link to={`/laporan/insiden/${encodeURIComponent(id)}`} className={buttonVariants({ size: 'lg' })}>
          Lihat laporan
        </Link>
      </div>
    </div>
  )
}
