import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, LoaderCircle, Lock, Send, TriangleAlert } from 'lucide-react'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { BilahAksi, DiisiOtomatis, FotoRingkas, Kelompok, Kolom, PilihanKetuk, Tersimpan } from '@/components/bongkaran/form-ringkas'
import type { FotoLokal } from '@/components/bongkaran/foto-lokal'
import { PilihHarian } from '@/components/bongkaran/pilih-harian'
import { useKunciShift } from '@/components/bongkaran/pilih-shift'
import { Loading } from '@/components/bongkaran/load-state'
import { StokGate, useStokShift } from '@/components/bongkaran/stok-gate'
import { TtdUjiFields } from '@/components/bongkaran/ttd-uji'
import { cekTtdUji, simpanTtdUji, ttdUjiAwal } from '@/lib/ttd-uji'
import { KELAS_BELUM, keIsian, teksKurang } from '@/lib/form-ringkas'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useApp } from '@/lib/app-state'
import {
  newQqKualitas,
  qqD15,
  qqRecordId,
  totalPumpTest,
  type QqData,
  type QqKualitas,
  type QqRecord,
} from '@/lib/daily'
import { formatTanggalIso, nowHm, todayIso } from '@/lib/date'
import { formatDensity, formatDensitySigned, formatNumber, parseAngka } from '@/lib/format'
import { namaSpbuWa } from '@/lib/gts'
import { BATAS_HARIAN, lewatBatas, statusHarian } from '@/lib/harian'
import { simpanFotoHarian } from '@/lib/foto-harian'
import { capWaktu, compressImage, genId } from '@/lib/image'
import { acuanD15 } from '@/lib/ringkasan'
import { normalizeDensity } from '@/lib/density'
import { cekDensity, tidakWajar } from '@/lib/verifikasi'
import { usePic, useVerifikasi } from '@/components/bongkaran/verifikasi-dialog'
import { PRODUK_OPTIONS, type Photo } from '@/lib/sop'
import { cn } from '@/lib/utils'
import { useKeTerkirim } from '@/lib/terkirim'
import { type BarisQqWa } from '@/lib/wa'

/** Waktu (di luar render). */
const stamp = () => Date.now()
const isoNow = () => new Date().toISOString()
const jamDari = (iso?: string) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')
const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Volume sampel pump test uji density: 1 L (standar yang dipakai petugas). */
const VOLUME_SAMPEL = '1'
/** Id baris tetap per produk & tanggal, supaya foto dan isian selalu berpasangan. */
const idBaris = (produk: string, tanggal: string) => `qk_${produk.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${tanggal.replace(/-/g, '')}`
const AKHIR = 'akhir'

const kualitasValid = (k: QqKualitas) => (!qqD15(k).d15 ? 'Lengkapi density dan suhu.' : null)

function upsert<T extends { id: string }>(list: T[], item: T) {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
}

/** Operation > Kualitas Harian > Density Harian: sekali sehari di shift 1, paling lambat 10:00 (hijau selesai, oranye belum, merah terlewat). */
export function QqHarianMenu() {
  const app = useApp()
  if (!app.loaded) return <Loading />
  // Catatan lama per shift tetap dihitung untuk tanggalnya.
  const rec = (tanggal: string) =>
    app.daily.find((d): d is QqRecord => d.kind === 'qq' && d.id === qqRecordId(tanggal, 1)) ??
    app.daily.find((d): d is QqRecord => d.kind === 'qq' && d.tanggal === tanggal && !!d.data.selesaiAt)
  return (
    <div className="flex flex-col gap-space-md">
      <PilihHarian
        judul="Density harian"
        status={(t) => statusHarian(t, !!rec(t)?.data.selesaiAt)}
        keHalaman={(t) => `/kualitas/${t}/1`}
        keterangan={(t, st) => {
          const r = rec(t)
          if (r?.data.selesaiAt) return `Selesai ${r.data.jam}${r.data.terlambat ? ' (terlambat)' : ''} · ${r.data.kualitas.map((x) => x.produk).join(', ') || '-'}`
          if (r) return `${st === 'terlewat' ? 'Terlewat' : 'Belum selesai'} · sebagian tersimpan`
          return st === 'belum' ? `Belum diuji · batas ${BATAS_HARIAN}` : undefined
        }}
      />
    </div>
  )
}

/** Foto struk pump test (umum) & pengembalian minyak (per produk), masing-masing boleh lebih dari satu: disimpan di riwayat aplikasi (lampiran BA), tidak ikut kolase WhatsApp grup SPBU. */
const FOTO_STRUK = 'struk'
/** Density & suhu dua uji sama persis. */
const samaPersis = (a?: QqKualitas, b?: QqKualitas) => !!a && !!b && normalizeDensity(a.densityObs) !== null && normalizeDensity(a.densityObs) === normalizeDensity(b.densityObs) && parseAngka(a.suhu) === parseAngka(b.suhu)
const kunciKembali = (rowId: string) => `kembali-${rowId}`

/**
 * Halaman form Density Harian (hari ini, shift 1, paling lambat 10:00): satu produk per layar (disimpan
 * per produk, lalu pindah ke produk berikutnya), bagian Kirim di akhir; foto hydrometer tiap produk (kolase WhatsApp) dan struk pump test (disimpan
 * di riwayat aplikasi). Foto kolase juga disimpan sementara di HP untuk laporan gabungan Kualitas Harian.
 */
export function QqHarian() {
  const app = useApp()
  const { tanggal, shift, valid } = useKunciShift()
  const bolehIsi = tanggal === todayIso() && shift === 1
  const key = { tanggal, shift }
  const { key: now, missing: stokKosong } = useStokShift()
  const records = useMemo(() => app.daily.filter((d): d is QqRecord => d.kind === 'qq'), [app.daily])
  const id = qqRecordId(key.tanggal, key.shift)
  const existing = records.find((r) => r.id === id) ?? null
  const [draft, setDraft] = useState<{ id: string; data: QqData } | null>(null)
  const [rowError, setRowError] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const fresh = (): QqData => ({
    petugas: app.displayName === 'Mode lokal' ? app.settings.namaPetugasDefault : app.displayName,
    jam: nowHm(),
    kualitas: [],
    kuantitas: [],
    catatan: '',
  })
  const data: QqData = draft?.id === id ? draft.data : (existing?.data ?? fresh())
  // Foto hanya di HP sampai dikirim ke WhatsApp: per baris produk + struk pump test.
  const [foto, setFoto] = useState<Record<string, FotoLokal>>({})
  const verif = useVerifikasi()
  const pic = usePic()
  const [bukti, setBukti] = useState<Record<string, FotoLokal[]>>({})
  const [waktuFoto, setWaktuFoto] = useState<Record<string, string>>({})
  const [ttd, setTtd] = useState(() => ttdUjiAwal(app.settings.namaSecurityDefault ?? ''))
  const keTerkirim = useKeTerkirim()
  const [pilih, setPilih] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const belumSimpan = draft?.id === id && !data.selesaiAt ? data.kualitas.filter((k) => !k.savedAt).length + data.kuantitas.filter((n) => !n.savedAt).length : 0
  const guard = useLeaveGuard({
    active: bolehIsi,
    title: 'Keluar dari density harian?',
    detail: belumSimpan
      ? `${belumSimpan} produk belum disimpan dan akan hilang.`
      : 'Produk yang sudah disimpan tetap ada; uji baru dianggap selesai setelah dikirim. Foto yang sudah diambil akan hilang.',
  })

  if (!app.loaded) return <Loading />
  if (!valid) return <GlassCard className="p-space-md">Shift tidak dikenal.</GlassCard>
  if (!bolehIsi)
    return (
      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        <span className="text-body-md font-bold text-on-surface">Uji kualitas harian {formatTanggalIso(tanggal)}</span>
        <span className="text-body-sm text-on-surface-variant">
          Uji kualitas harian diisi sekali sehari pada hari yang sama, shift 1, paling lambat pukul {BATAS_HARIAN}.{existing?.data.selesaiAt ? ` Uji tanggal ini selesai pukul ${existing.data.jam}.` : ''}
        </span>
        <Link to="/laporan/kualitas" className={buttonVariants({ variant: 'glass' })}>
          Lihat arsip kualitas
        </Link>
      </GlassCard>
    )

  const setData = (patch: Partial<QqData>) => {
    setError(null)
    setDraft({ id, data: { ...data, ...patch } })
  }
  const nozzles = app.settings.nozzles ?? []
  const dijual = PRODUK_OPTIONS.filter((p) => (nozzles.length ? nozzles.some((n) => n.produk === p) : !app.tanks.length || app.tanks.some((t) => t.produk === p)))
  const produk = [...dijual, ...[...new Set(data.kualitas.map((k) => k.produk))].filter((p) => !dijual.includes(p))]
  const nozzleProduk = (p: string) => nozzles.filter((n) => n.produk === p)
  const barisProduk = (p: string): QqKualitas => {
    const ada = data.kualitas.find((k) => k.produk === p)
    if (ada) return ada
    const satu = nozzleProduk(p).length === 1 ? nozzleProduk(p)[0] : undefined
    return { ...newQqKualitas(p), id: idBaris(p, tanggal), pumpTest: VOLUME_SAMPEL, nozzleId: satu?.id, nozzle: satu?.nama }
  }
  const fotoLengkap = (k: QqKualitas) => !!foto[k.id] && !!bukti[kunciKembali(k.id)]?.length
  const beres = (k: QqKualitas | undefined) => !!k?.savedAt && fotoLengkap(k)
  const sudahKirim = !!existing?.data.selesaiAt && !draft
  const berikut = (kecuali?: string) => produk.find((p) => p !== kecuali && !beres(data.kualitas.find((k) => k.produk === p))) ?? AKHIR
  const aktif = pilih ?? (sudahKirim ? AKHIR : berikut())
  const row = barisProduk(aktif === AKHIR ? produk[0] : aktif)
  // Mengubah isian membatalkan tanda "tersimpan" sampai disimpan lagi.
  const setRow = (patch: Partial<QqKualitas>) => {
    setPilih(aktif)
    setRowError({ ...rowError, [row.id]: '' })
    setInfo(null)
    setData({ kualitas: upsert(data.kualitas, { ...row, ...patch, savedAt: undefined, verifikasi: undefined }) })
  }

  /** Simpan ke server berdasar data yang sudah tersimpan (baris lain yang belum disimpan tidak ikut). */
  const persist = async (mutate: (base: QqData) => QqData) => {
    const base: QqData = existing?.data ?? { ...data, kualitas: [], kuantitas: [], foto: {}, selesaiAt: undefined }
    const next = mutate({ ...base, petugas: data.petugas, jam: data.jam })
    const rec: QqRecord = {
      id,
      kind: 'qq',
      tanggal: key.tanggal,
      shift: key.shift,
      data: next,
      createdAt: existing?.createdAt ?? stamp(),
      updatedAt: stamp(),
      createdBy: existing?.createdBy ?? app.session.user?.id ?? null,
    }
    await app.saveDaily(rec)
  }

  const simpanKualitas = async () => {
    const adaNozzle = nozzleProduk(row.produk).length > 0
    const err = (tidakWajar(row.produk, row.densityObs, row.suhu).join(' ') || null) ?? kualitasValid(row) ?? (adaNozzle && !row.nozzleId ? 'Pilih nozzle tempat sampel pump test diambil.' : null)
    if (err) return setRowError({ ...rowError, [row.id]: err })
    const ref = acuanD15(app.reports, row.produk, key.tanggal)
    const lalu = records.filter((r) => r.data.selesaiAt && r.tanggal < key.tanggal).sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 2).map((r) => r.data.kualitas.find((k) => k.produk === row.produk))
    const h = cekDensity({
      produk: row.produk,
      densityObs: row.densityObs,
      suhu: row.suhu,
      toleransi: app.rules.densityTolerance,
      acuan: [{ label: `uji pasca penerimaan ${ref ? formatTanggalIso(ref.tanggal) : ''}`.trim(), d15: ref?.d15 }],
      // Sama persis tiga hari berturut-turut: kemungkinan menyalin angka lama.
      kembar: lalu.length === 2 && samaPersis(lalu[0], lalu[1]) ? [{ label: 'dua uji harian sebelumnya', densityObs: lalu[0]?.densityObs, suhu: lalu[0]?.suhu }] : [],
    })
    // Baris tersimpan yang tidak diubah (mis. hanya melengkapi foto) tidak ditanya lagi.
    const verifikasi = row.savedAt ? row.verifikasi : h.cek.length ? await verif.minta(h.cek) : undefined
    if (verifikasi === null) return
    const saved: QqKualitas = { ...row, savedAt: isoNow(), pic: pic(), verifikasi }
    setBusy(row.id)
    try {
      await persist((b) => ({ ...b, kualitas: upsert(b.kualitas, saved) }))
      setDraft({ id, data: { ...data, kualitas: upsert(data.kualitas, saved) } })
      setRowError({ ...rowError, [row.id]: '' })
      const lanjut = berikut(row.produk)
      setPilih(lanjut)
      setInfo(`${row.produk} tersimpan. ${lanjut === AKHIR ? 'Semua produk selesai diukur.' : `Lanjut ${lanjut}.`}`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setRowError({ ...rowError, [row.id]: pesan(e) })
    } finally {
      setBusy(null)
    }
  }

  const hapusBaris = async (rowId: string) => {
    const tersimpan = existing?.data.kualitas.some((x) => x.id === rowId)
    setData({ kualitas: data.kualitas.filter((x) => x.id !== rowId) })
    buangFoto(rowId)
    buangBukti(kunciKembali(rowId))
    if (!tersimpan) return
    try {
      await persist((b) => ({ ...b, kualitas: b.kualitas.filter((x) => x.id !== rowId) }))
    } catch (e) {
      setError(pesan(e))
    }
  }

  const ambilFoto = async (key: string, files: File[]) => {
    setPilih(aktif)
    setBusy(`foto-${key}`)
    try {
      // Satu foto per bagian: foto baru menggantikan yang lama. Cap ditulis saat kolase dibuat.
      const waktu = capWaktu()
      const blob = await compressImage(files[files.length - 1], { maxSize: 1600, quality: 0.85 })
      const baru: FotoLokal = { id: genId('f'), blob, url: URL.createObjectURL(blob) }
      setFoto((x) => {
        if (x[key]) URL.revokeObjectURL(x[key].url)
        return { ...x, [key]: baru }
      })
      setWaktuFoto((w) => ({ ...w, [baru.id]: waktu }))
    } catch (e) {
      setError(`Gagal memproses foto: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }
  const buangFoto = (key: string) =>
    setFoto((x) => {
      if (x[key]) URL.revokeObjectURL(x[key].url)
      const { [key]: _, ...sisa } = x
      return sisa
    })
  // Struk & pengembalian minyak: foto baru menambah, tidak menggantikan yang lama.
  const tambahBukti = async (key: string, files: File[]) => {
    setPilih(aktif)
    setBusy(`foto-${key}`)
    try {
      const baru: FotoLokal[] = []
      for (const f of files) {
        const blob = await compressImage(f, { maxSize: 1600, quality: 0.85 })
        baru.push({ id: genId('f'), blob, url: URL.createObjectURL(blob) })
      }
      setBukti((x) => ({ ...x, [key]: [...(x[key] ?? []), ...baru] }))
      setError(null)
    } catch (e) {
      setError(`Gagal memproses foto: ${pesan(e)}`)
    } finally {
      setBusy(null)
    }
  }
  /** Hapus satu foto bukti, atau semua foto bagian itu bila `id` kosong. */
  const buangBukti = (key: string, id?: string) =>
    setBukti((x) => {
      const buang = (x[key] ?? []).filter((f) => !id || f.id === id)
      buang.forEach((f) => URL.revokeObjectURL(f.url))
      return { ...x, [key]: (x[key] ?? []).filter((f) => !buang.includes(f)) }
    })
  const buktiSlot = (key: string, label: string, hint: string) => (
    <FotoRingkas
      key={key}
      label={label}
      hint={hint}
      banyak
      fotos={bukti[key] ?? []}
      busy={busy === `foto-${key}`}
      disabled={busy === 'selesai'}
      onAdd={(files) => void tambahBukti(key, files)}
      onRemove={(fid) => buangBukti(key, fid)}
    />
  )
  const fotoSlot = (key: string, label: string, hint: string) => (
    <FotoRingkas
      key={key}
      label={label}
      hint={hint}
      fotos={foto[key] ? [foto[key]] : []}
      busy={busy === `foto-${key}`}
      disabled={busy === 'selesai'}
      onAdd={(files) => void ambilFoto(key, files)}
      onRemove={() => buangFoto(key)}
    />
  )

  /** Baris laporan per produk (D15, acuan uji pasca penerimaan terbaru, selisih). */
  const barisWa = (): BarisQqWa[] =>
    data.kualitas.map((k) => {
      const { obs, d15 } = qqD15(k)
      const ref = acuanD15(app.reports, k.produk, key.tanggal)
      const selisih = d15 && ref ? Math.round((d15.value - ref.d15) * 10000) / 10000 : null
      return { produk: k.produk, obs, suhu: k.suhu, d15: d15?.value ?? null, acuan: ref?.d15 ?? null, selisih, ok: selisih === null ? null : Math.abs(selisih) <= app.rules.densityTolerance + 1e-9, pumpTest: k.pumpTest }
    })

  const selesaikan = async () => {
    if (!data.kualitas.length) return setError('Isi minimal satu uji kualitas.')
    const belum = data.kualitas.filter((k) => !k.savedAt).map((k) => k.produk)
    if (belum.length) return setError(`Simpan dulu uji ${belum.join(', ')}.`)
    const tanpaFoto = data.kualitas.filter((k) => !foto[k.id]).map((k) => k.produk)
    if (tanpaFoto.length) return setError(`Foto hydrometer belum ada: ${tanpaFoto.join(', ')}.`)
    const tanpaKembali = data.kualitas.filter((k) => !bukti[kunciKembali(k.id)]?.length).map((k) => k.produk)
    if (tanpaKembali.length) return setError(`Foto pengembalian minyak ke tangki belum ada: ${tanpaKembali.join(', ')}.`)
    if (!bukti[FOTO_STRUK]?.length) return setError('Foto struk pump test belum ada.')
    if (!data.petugas.trim()) return setError('Isi nama petugas.')
    const errTtd = cekTtdUji(ttd)
    if (errTtd) return setError(errTtd)
    setBusy('selesai')
    try {
      const jam = nowHm()
      const terlambat = lewatBatas(jam)
      // Struk pump test disimpan di aplikasi (riwayat kualitas), bukan dikirim ke grup WhatsApp.
      const struk: Photo[] = []
      for (const [i, f] of bukti[FOTO_STRUK].entries()) struk.push(await app.backend.uploadPhoto(`daily-${id}`, f.blob, `qq-struk-${key.tanggal}-${i + 1}.jpg`))
      const kembali: Photo[] = []
      const fotoProduk: Record<string, string> = {}
      for (const k of data.kualitas)
        for (const f of bukti[kunciKembali(k.id)]) {
          const p = await app.backend.uploadPhoto(`daily-${id}`, f.blob, `qq-kembali-${key.tanggal}-${kembali.length + 1}.jpg`)
          kembali.push(p)
          fotoProduk[p.id] = k.produk
        }
      await persist(() => ({ ...data, jam, foto: { kualitasStruk: struk, kualitasKembali: kembali }, fotoProduk, ttd: simpanTtdUji(ttd, data.petugas), selesaiAt: isoNow(), terlambat }))
      const spbu = namaSpbuWa(app.settings)
      const baris = barisWa()
      const cap = (f: FotoLokal, ket: string) => ({ blob: f.blob, cap: [waktuFoto[f.id] ?? capWaktu(), spbu, ket] })
      // Kolase hanya foto hydrometer per produk (struk pump test tidak pernah ikut).
      const bagian = data.kualitas.map((k, i) => {
        const b = baris[i]
        return cap(foto[k.id], `${k.produk} · Density std. 15 °C ${formatDensity(b.d15)}${b.selisih === null ? '' : ` · selisih ${formatDensitySigned(b.selisih)}`}`)
      })
      // Foto disimpan sementara di HP ini; laporan WA dikirim dari menu Kualitas Harian > Kirim laporan.
      await simpanFotoHarian(app.spbuId, key.tanggal, 'density', bagian)
      const lewat = baris.filter((x) => x.ok === false).map((x) => x.produk)
      guard.bypass()
      keTerkirim({
        judul: 'Density harian terkirim',
        detail: `${formatTanggalIso(key.tanggal)} · ${jam}${terlambat ? ' (terlambat)' : ''} · ${data.petugas.trim()}`,
        baris: baris.map((x) => [x.produk, `${formatDensity(x.d15)}${x.selisih === null ? '' : ` · selisih ${formatDensitySigned(x.selisih)}`}`] as [string, string]),
        peringatan: lewat.length ? `${lewat.join(', ')} melebihi toleransi density` : undefined,
        aksi: [
          { to: '/kualitas', label: 'Kirim laporan ke grup WA' },
          ...(app.can('/takaran') ? [{ to: '/takaran', label: 'Lanjut uji takaran' }] : []),
          { to: `/laporan/kualitas?baru=${encodeURIComponent(`h.${id}.`)}`, label: 'Lihat arsip kualitas' },
        ],
      })
    } catch (e) {
      setError(pesan(e))
      setBusy(null)
    }
  }

  const pump = totalPumpTest(data)
  const isNow = key.tanggal === now.tanggal && key.shift === now.shift
  // Sama dengan Input Bongkaran: form shift berjalan dikunci sampai stok awal shift diisi.
  const kunci = isNow && stokKosong
  const nBeres = produk.filter((p) => beres(data.kualitas.find((k) => k.produk === p))).length
  const telat = lewatBatas(nowHm()) && !existing?.data.selesaiAt

  // Hasil langsung satu produk.
  const { d15 } = qqD15(row)
  const ref = acuanD15(app.reports, row.produk, key.tanggal)
  const selisih = d15 && ref ? Math.round((d15.value - ref.d15) * 10000) / 10000 : null
  const ok = selisih === null ? null : Math.abs(selisih) <= app.rules.densityTolerance + 1e-9
  // Masih mengetik (angka belum lengkap): belum ditegur; tetap diperiksa lagi saat disimpan.
  const nAngka = (x: string) => x.replace(/\D/g, '').length
  const terisi = nAngka(row.densityObs) >= 3 && nAngka(row.suhu) >= 2
  const tolak = terisi ? tidakWajar(row.produk, row.densityObs, row.suhu) : []
  const pilihanNozzle = nozzleProduk(row.produk)
  const kurang: { teks: string; id: string }[] = [
    ...(pilihanNozzle.length && !row.nozzleId ? [{ teks: 'nozzle', id: 'qk-nozzle' }] : []),
    ...(!row.densityObs.trim() ? [{ teks: 'density', id: 'qk-d' }] : []),
    ...(!row.suhu.trim() ? [{ teks: 'suhu', id: 'qk-s' }] : []),
    ...(!foto[row.id] ? [{ teks: 'foto hydrometer', id: 'qk-foto' }] : []),
    ...(!bukti[kunciKembali(row.id)]?.length ? [{ teks: 'foto pengembalian', id: 'qk-foto' }] : []),
  ]
  const kurangAkhir: { teks: string; id: string }[] = [
    ...data.kualitas.filter((k) => !beres(k)).map((k) => ({ teks: k.produk, id: 'qq-hasil' })),
    ...(!data.kualitas.length ? [{ teks: 'uji produk', id: 'qq-hasil' }] : []),
    ...(!bukti[FOTO_STRUK]?.length ? [{ teks: 'foto struk', id: 'qq-struk' }] : []),
    ...(!data.petugas.trim() ? [{ teks: 'nama petugas', id: 'qq-petugas' }] : []),
    ...(cekTtdUji(ttd) ? [{ teks: 'tanda tangan', id: 'qq-ttd' }] : []),
  ]
  const belumDiuji = produk.filter((p) => !data.kualitas.some((k) => k.produk === p))

  return (
    <div className="flex flex-col gap-space-md">
      {isNow && <StokGate action="uji Q&Q" />}

      <fieldset disabled={kunci} className="flex min-w-0 flex-col gap-space-md disabled:*:not-last:[filter:opacity(0.6)]">
        <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-headline-md font-bold text-on-surface">{aktif === AKHIR ? 'Periksa dan kirim' : `Uji ${row.produk}`}</h2>
            <span className="tabular shrink-0 text-body-md text-on-surface-variant">
              {nBeres} dari {produk.length} selesai
            </span>
          </div>
          {telat && <span className="text-body-md font-semibold text-amber-900">Batas {BATAS_HARIAN} sudah lewat. Laporan tetap bisa dikirim dan dicatat terlambat.</span>}
          <Tersimpan teks={info} />
          <PilihanKetuk label="Produk" value={aktif} onChange={(v) => (setError(null), setInfo(null), setPilih(v))} opsi={[...produk.map((p) => ({ value: p, label: p, selesai: beres(data.kualitas.find((k) => k.produk === p)) })), { value: AKHIR, label: 'Periksa dan kirim' }]} />
        </GlassCard>

        {aktif !== AKHIR ? (
          <GlassCard key={row.id} level={2} className="flex flex-col gap-space-md p-space-md">
            <Kelompok judul="1. Sampel">
              {pilihanNozzle.length > 0 && (
                <div id="qk-nozzle" tabIndex={-1} className="flex flex-col gap-1.5">
                  <span className="text-body-md font-semibold text-on-surface">Nozzle</span>
                  <PilihanKetuk label="Nozzle" value={row.nozzleId} onChange={(v) => setRow({ nozzleId: v, nozzle: pilihanNozzle.find((n) => n.id === v)?.nama })} opsi={pilihanNozzle.map((n) => ({ value: n.id, label: n.nama }))} />
                </div>
              )}
              <Kolom label="Volume pump test" htmlFor="qk-v" className="max-w-40">
                <Input id="qk-v" numeric inputMode="decimal" suffix="L" value={row.pumpTest} onChange={(e) => setRow({ pumpTest: e.target.value })} />
              </Kolom>
            </Kelompok>
            <Kelompok judul="2. Hasil ukur">
              <div className="grid grid-cols-2 gap-space-sm">
                <Kolom label="Density" htmlFor="qk-d">
                  <Input id="qk-d" className="h-14 [&_input]:text-numeric-lg" numeric inputMode="decimal" autoComplete="off" placeholder="0,000" value={row.densityObs} onChange={(e) => setRow({ densityObs: e.target.value })} />
                </Kolom>
                <Kolom label="Suhu" htmlFor="qk-s">
                  <Input id="qk-s" className="h-14 [&_input]:text-numeric-lg" numeric inputMode="decimal" autoComplete="off" suffix="°C" value={row.suhu} onChange={(e) => setRow({ suhu: e.target.value })} />
                </Kolom>
              </div>
              <div role="status" className={cn('flex flex-col rounded-md px-space-sm py-2.5 text-body-md', tolak.length ? 'bg-error-container/70 text-on-error-container' : ok === false ? 'bg-amber-50 text-amber-950' : ok ? 'bg-emerald-50 text-emerald-900' : 'bg-surface-container-low text-on-surface-variant')}>
                {tolak.length ? (
                  tolak.map((t) => <b key={t}>{t}</b>)
                ) : d15 ? (
                  <>
                    <b className="text-body-lg">{ok === null ? 'Belum ada acuan' : ok ? 'Sesuai toleransi' : `Di luar toleransi ±${formatDensity(app.rules.densityTolerance)}`}</b>
                    <span className="tabular">
                      Density 15 °C {formatDensity(d15.value)}
                      {selisih !== null && ref ? `, selisih ${formatDensitySigned(selisih)} dari pasca penerimaan ${formatTanggalIso(ref.tanggal)}` : '. Uji pasca penerimaan produk ini belum ada.'}
                    </span>
                    {ok === false && !row.savedAt && <span className="font-semibold">Ukur ulang dulu. Saat disimpan, Anda diminta menulis penjelasan.</span>}
                  </>
                ) : (
                  'Hasil langsung muncul setelah density dan suhu diisi.'
                )}
              </div>
            </Kelompok>
            <Kelompok judul="3. Foto bukti">
              <div id="qk-foto" tabIndex={-1} className="flex flex-col gap-space-sm">
                {fotoSlot(row.id, 'Foto hydrometer', 'Angka density dan suhu terbaca.')}
                {buktiSlot(kunciKembali(row.id), 'Foto pengembalian ke tangki', 'Sisa sampel dituang, disaksikan security.')}
              </div>
            </Kelompok>
            {data.kualitas.some((k) => k.id === row.id) && (
              <button type="button" disabled={busy !== null} className="min-h-11 self-start text-body-md font-semibold text-error" onClick={() => void hapusBaris(row.id)}>
                Hapus uji {row.produk}
              </button>
            )}
          </GlassCard>
        ) : (
          <GlassCard level={2} className="flex flex-col gap-space-md p-space-md">
            {sudahKirim && (
              <span className="flex items-start gap-1.5 text-body-md font-semibold text-emerald-800">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Sudah dikirim {jamDari(existing?.data.selesaiAt)}. Untuk koreksi, ubah produknya dan ambil foto lagi.
              </span>
            )}
            <Kelompok judul="Hasil uji">
              <ul id="qq-hasil" tabIndex={-1} className="flex flex-col divide-y divide-outline-variant/50">
                {data.kualitas.map((k) => {
                  const b = barisWa().find((x) => x.produk === k.produk)
                  const catat = sudahKirim ? null : !k.savedAt ? 'Belum disimpan' : !fotoLengkap(k) ? 'Foto belum lengkap' : null
                  return (
                    <li key={k.id} className="flex min-h-14 items-center gap-space-sm py-1.5">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-body-md font-bold text-on-surface">{k.produk}</span>
                        <span className={cn('tabular text-body-md', catat || b?.ok === false ? 'font-semibold text-amber-900' : 'text-on-surface-variant')}>
                          {catat ?? `${formatDensity(b?.d15)}${b?.selisih === null || b?.selisih === undefined ? '' : `, selisih ${formatDensitySigned(b.selisih)}`}${b?.ok === false ? ' (di luar toleransi)' : ''}`}
                        </span>
                      </span>
                      <button type="button" aria-label={`Ubah ${k.produk}`} className="min-h-11 px-1 text-body-md font-semibold text-primary" onClick={() => setPilih(k.produk)}>
                        Ubah
                      </button>
                    </li>
                  )
                })}
              </ul>
              {belumDiuji.length > 0 && <span className="text-body-md font-semibold text-amber-900">Belum diuji: {belumDiuji.join(', ')}.</span>}
              <span className="tabular text-body-md text-on-surface-variant">Total pump test {formatNumber(pump.kualitas + pump.kuantitas, 1)} L</span>
            </Kelompok>
            <Kelompok judul="Bukti dan catatan">
              <DiisiOtomatis id="qq-petugas" label="Petugas" teks={`${formatTanggalIso(key.tanggal)}, Shift 1, jam saat dikirim`} nama={data.petugas} onNama={(v) => setData({ petugas: v })} />
              <div id="qq-struk" tabIndex={-1}>{buktiSlot(FOTO_STRUK, 'Foto struk pump test', 'Semua struk uji hari ini.')}</div>
              <Kolom label="Catatan (opsional)" htmlFor="qq-catatan">
                <Input id="qq-catatan" autoComplete="off" value={data.catatan ?? ''} onChange={(e) => setData({ catatan: e.target.value })} />
              </Kolom>
            </Kelompok>
            <div id="qq-ttd" tabIndex={-1}>
              <TtdUjiFields idPrefix="qq" value={ttd} petugas={data.petugas} disabled={busy === 'selesai'} onChange={(v) => (setError(null), setTtd(v))} />
            </div>
          </GlassCard>
        )}

        <ErrorBox text={aktif === AKHIR ? error : rowError[row.id] || error} />
        <BilahAksi>
          {kunci ? (
            <Button size="lg" variant="soft" className={KELAS_BELUM} disabled>
              <Lock aria-hidden="true" />
              Isi stok awal dulu
            </Button>
          ) : aktif !== AKHIR ? (
            <Button
              size="lg"
              disabled={busy !== null}
              className={cn(busy !== row.id && (tolak.length || kurang.length) && KELAS_BELUM)}
              onClick={() => (tolak.length ? keIsian(/^Suhu/.test(tolak[0]) ? 'qk-s' : 'qk-d') : kurang.length ? keIsian(kurang[0].id) : void simpanKualitas())}
            >
              {busy === row.id ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : tolak.length ? <TriangleAlert aria-hidden="true" /> : null}
              {busy === row.id ? 'Menyimpan…' : tolak.length ? 'Perbaiki angka dulu' : kurang.length ? teksKurang(kurang.map((k) => k.teks)) : `Simpan ${row.produk}`}
            </Button>
          ) : (
            <Button size="lg" disabled={busy !== null} className={cn(busy !== 'selesai' && kurangAkhir.length && KELAS_BELUM)} onClick={() => (kurangAkhir.length ? keIsian(kurangAkhir[0].id) : void selesaikan())}>
              {busy === 'selesai' ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : kurangAkhir.length ? null : <Send aria-hidden="true" />}
              {busy === 'selesai' ? 'Mengirim…' : kurangAkhir.length ? teksKurang(kurangAkhir.map((k) => k.teks)) : sudahKirim ? 'Kirim ulang hasil uji' : 'Kirim hasil uji'}
            </Button>
          )}
        </BilahAksi>
      </fieldset>

      {verif.dialog}
      {guard.dialog}
    </div>
  )
}
