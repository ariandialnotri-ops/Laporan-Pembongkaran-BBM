import { useState } from 'react'
import { TandaRevisi } from '@/components/ui/tanda-revisi'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Link, useSearchParams } from 'react-router-dom'
import { Camera, CircleCheck, Gauge, LoaderCircle, Send, Trash2, TriangleAlert } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { BilahAksi, DiisiOtomatis, Kolom, Tersimpan } from '@/components/bongkaran/form-ringkas'
import { InputLiter } from '@/components/bongkaran/input-liter'
import { usePic, useVerifikasi } from '@/components/bongkaran/verifikasi-dialog'
import { KELAS_BELUM, keIsian } from '@/lib/form-ringkas'
import { literDariSimpan } from '@/lib/ketik-liter'
import type { Verifikasi } from '@/lib/verifikasi'
import type { FotoLokal } from '@/components/bongkaran/foto-lokal'
import { useLeaveGuard } from '@/components/bongkaran/leave-guard'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { PilihShift, useKunciShift } from '@/components/bongkaran/pilih-shift'
import { RecordTable, type Col } from '@/components/bongkaran/record-table'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { Pill } from '@/components/ui/pill'
import { useToast } from '@/components/ui/toast'
import { InfoHalaman } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import { idShift } from '@/lib/catatan'
import { addDays, formatTanggalIso, nowHm, todayIso } from '@/lib/date'
import { formatLiter, formatNumber, parseAngka } from '@/lib/format'
import { shiftLabel, type Shift } from '@/lib/shift'
import { statusShift } from '@/lib/status-isi'
import { capWaktu, compressImage, genId } from '@/lib/image'
import { BATAS_JUAL_NOZZLE_L, catatanLama, jualManual, jualNozzle, jualPerProduk, manualTerkirim, nextShift, nozzlePerDispenser, nozzleTerkirim, prevShift, totalizerLengkap, type LangkahForm, type TotalizerData, type TotalizerNozzle, type TotalizerRecord } from '@/lib/totalizer'
import { usePhotoSrc } from '@/lib/use-photo-src'
import { useCatatan } from '@/lib/use-catatan'
import { useKeTerkirim } from '@/lib/terkirim'
import { usePumpTestShift } from '@/lib/use-pump-test'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const stamp = () => Date.now()
/** "Nozzle 3" tanpa dobel bila nama nozzle sudah diawali kata nozzle. */
const labelNozzle = (nama: string) => (/^nozzle\b/i.test(nama.trim()) ? nama.trim() : `Nozzle ${nama}`)
const akhirBulan = (bulan: string) => todayIso(new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0))
/** Angka totalisator ditampilkan 2 desimal (digital). */
const angka = (s: string) => {
  const v = parseAngka(s)
  return v === null ? '-' : formatNumber(v, 2)
}

function NozzleBelumAda() {
  return (
    <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
      <span className="text-body-md font-semibold text-on-surface">Database nozzle belum diisi</span>
      <span className="text-body-sm text-on-surface-variant">Totalizer diisi per nozzle. ABH atau pengawas mengisi nozzle (terhubung ke dispenser & pulau pompa) di Pengaturan.</span>
      <Link to="/pengaturan/nozzle" className={buttonVariants({ variant: 'glass' })}>
        Nozzle & Tera Metrologi
      </Link>
    </GlassCard>
  )
}

/** Operation > Totalizer: pilih shift (hijau lengkap, oranye belum/akhir shift belum, merah terlewat). */
export function TotalizerMenu() {
  const app = useApp()
  // Penjualan bersih = selisih totalisator − pump test shift yang sama.
  const pumpTest = usePumpTestShift()
  const hariIni = todayIso()
  const { recs, error } = useCatatan<TotalizerData>('totalizer', todayIso(addDays(new Date(`${hariIni}T00:00:00`), -40)), todayIso(addDays(new Date(`${hariIni}T00:00:00`), 1)))
  if (!app.loaded || !recs) return <Loading />
  const nozzles = app.settings.nozzles ?? []
  if (!nozzles.length) return <NozzleBelumAda />
  const rec = (tanggal: string, shift: Shift) => recs.find((r) => r.id === idShift(tanggal, shift))
  return (
    <div className="flex flex-col gap-space-md">
      <InfoHalaman judul="Totalizer">
        <p>
          Dua langkah per shift, disubmit per nozzle: (1) <b>totalisator manual</b> oleh security, dengan foto wajib yang tercap tanggal & jam; (2) <b>totalisator digital akhir shift</b> oleh kepala shift. Awal digital otomatis dari akhir shift sebelumnya, dan akhir shift ini menjadi awal shift berikutnya. Penjualan bersih = (akhir − awal) − pump test shift itu. Penjualan digital dibandingkan dengan penjualan manual tiap nozzle.
        </p>
      </InfoHalaman>
      <ErrorBox text={error} />
      <PilihShift
        status={(k) => statusShift(k, totalizerLengkap(rec(k.tanggal, k.shift), nozzles))}
        keHalaman={(k) => `/totalizer/${k.tanggal}/${k.shift}`}
        keterangan={(k) => {
          const r = rec(k.tanggal, k.shift)
          if (!r) return undefined
          const manual = nozzles.filter((n) => manualTerkirim(r.data.nozzle[n.id])).length
          if (!totalizerLengkap(r, nozzles)) {
            const digital = nozzles.filter((n) => nozzleTerkirim(r.data.nozzle[n.id], 'akhir', catatanLama(r))).length
            return `Manual ${manual}/${nozzles.length} · digital akhir ${digital}/${nozzles.length}`
          }
          const total = jualPerProduk([r], pumpTest).reduce((n, x) => n + x.liter, 0)
          return `Lengkap · ${formatLiter(total)} · ${r.data.petugas || '-'}${manual < nozzles.length ? ` · manual ${manual}/${nozzles.length}` : ''}`
        }}
      />
      {app.can('/laporan/totalizer') && (
        <Link to="/laporan/totalizer" className={buttonVariants({ variant: 'glass' })}>
          Arsip totalizer
        </Link>
      )}
    </div>
  )
}

/** Peran yang mengisi tiap langkah (pengawas & ABH dapat mengisi keduanya bila petugas berhalangan). */
const PERAN_LANGKAH: Record<LangkahForm, string[]> = {
  manual: ['security', 'pengawas', 'abh'],
  digital: ['kashift', 'pengawas', 'abh'],
}
const JUDUL_LANGKAH: Record<LangkahForm, { judul: string; oleh: string }> = {
  manual: { judul: 'Totalisator manual', oleh: 'Security' },
  digital: { judul: 'Digital akhir shift', oleh: 'Kepala shift' },
}

/**
 * Form totalizer satu shift dalam 2 langkah; semua nozzle yang sudah terisi dikirim dengan satu tombol:
 * (1) totalisator manual/mekanik oleh security: angka + foto wajib yang dicap tanggal-jam, waktu submit tercatat;
 * (2) totalisator digital akhir shift oleh kepala shift: awal otomatis dari akhir shift sebelumnya.
 * Penjualan digital dibandingkan dengan penjualan manual (selisih manual antarshift) per nozzle.
 */
export function TotalizerForm() {
  const app = useApp()
  // Penjualan bersih = selisih totalisator − pump test shift yang sama.
  const pumpTest = usePumpTestShift()
  const keTerkirim = useKeTerkirim()
  const konfirmasi = useKonfirmasi()
  const [params, setParams] = useSearchParams()
  const { tanggal, shift, valid } = useKunciShift()
  const id = idShift(tanggal, shift)
  const sebelum = valid ? prevShift({ tanggal, shift }) : { tanggal, shift }
  const sesudah = valid ? nextShift({ tanggal, shift }) : { tanggal, shift }
  const { recs } = useCatatan<TotalizerData>('totalizer', sebelum.tanggal, sesudah.tanggal)
  const prev = recs?.find((r) => r.id === idShift(sebelum.tanggal, sebelum.shift))
  const verif = useVerifikasi()
  const pic = usePic()
  // Catatan terbaru shift ini dan shift berikutnya (diperbarui setiap kirim).
  const [rec, setRec] = useState<TotalizerRecord | null>(null)
  const [isian, setIsian] = useState<Record<string, string>>({})
  const [foto, setFoto] = useState<Record<string, FotoLokal | undefined>>({})
  const [petugas, setPetugas] = useState<Record<LangkahForm, string | null>>({ manual: null, digital: null })
  const [catatan, setCatatan] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [fokus, setFokus] = useState<string | null>(null)
  const namaShift = shiftLabel(shift).split(' (')[0]
  const lama = rec ?? recs?.find((r) => r.id === id)
  const lanjut = recs?.find((r) => r.id === idShift(sesudah.tanggal, sesudah.shift))
  const srcOf = usePhotoSrc(Object.values(lama?.data.nozzle ?? {}).flatMap((n) => [...(n.fotoManual ?? []), ...(n.fotoAwal ?? []), ...(n.fotoAkhir ?? [])]))
  const adaIsian = Object.keys(isian).length > 0 || Object.values(foto).some(Boolean)
  const guard = useLeaveGuard({ active: adaIsian, title: `Keluar dari totalizer ${namaShift}?`, detail: 'Angka dan foto yang belum dikirim akan hilang.' })

  if (!app.loaded || !recs) return <Loading />
  if (!valid) return <GlassCard className="p-space-md">Shift tidak dikenal.</GlassCard>
  const nozzles = app.settings.nozzles ?? []
  if (!nozzles.length) return <NozzleBelumAda />
  const peran = app.role ?? ''
  const boleh = (l: LangkahForm) => PERAN_LANGKAH[l].includes(peran)
  const lamaFormat = catatanLama(lama)
  const digitalSudah = (nid: string) => nozzleTerkirim(lama?.data.nozzle[nid], 'akhir', lamaFormat)
  const manualSudah = (nid: string) => manualTerkirim(lama?.data.nozzle[nid])
  const sudahPada = (nid: string, l: LangkahForm) => (l === 'manual' ? manualSudah(nid) : digitalSudah(nid))
  const manualSelesai = nozzles.every((n) => manualSudah(n.id))
  const digitalSelesai = nozzles.every((n) => digitalSudah(n.id))
  // Langkah awal: dari tautan, atau sesuai peran (security → manual, kepala shift → digital).
  const minta = params.get('langkah')
  const langkah: LangkahForm =
    minta === 'manual' || minta === 'digital' ? minta : peran === 'kashift' ? 'digital' : peran === 'security' ? 'manual' : manualSelesai ? 'digital' : 'manual'
  const bolehUbah = boleh(langkah)
  const pilihLangkah = (l: LangkahForm) => setParams({ langkah: l }, { replace: true })
  const kunci = (nid: string, k: string = langkah) => `${k}:${nid}`
  const prevAkhir = (nid: string) => {
    const v = prev?.data.nozzle[nid]?.akhir ?? ''
    return parseAngka(v) !== null ? v : ''
  }
  const tersimpan = (nid: string): TotalizerNozzle => {
    const n = nozzles.find((x) => x.id === nid)!
    return lama?.data.nozzle[nid] ?? { nama: n.nama, produk: n.produk, awal: prevAkhir(nid), akhir: '' }
  }
  const asli = (nid: string) => (langkah === 'manual' ? (tersimpan(nid).manual ?? '') : tersimpan(nid).akhir)
  // Awal digital: akhir shift sebelumnya (dikunci); diisi sendiri hanya bila shift sebelumnya kosong.
  const awalDariPrev = (nid: string) => prevAkhir(nid) !== ''
  const nilaiAwal = (nid: string) => (awalDariPrev(nid) ? prevAkhir(nid) : (isian[kunci(nid, 'awal')] ?? literDariSimpan(tersimpan(nid).awal)))
  const nilai = (nid: string) => isian[kunci(nid)] ?? literDariSimpan(asli(nid))
  const namaDefault = app.displayName === 'Mode lokal' ? '' : app.displayName
  const namaPetugas = (l: LangkahForm) =>
    petugas[l] ?? (l === 'manual' ? lama?.data.petugasManual : lama?.data.petugas) ?? (boleh(l) ? namaDefault || (l === 'digital' ? app.settings.namaPetugasDefault : '') : '')
  const isiCatatan = catatan ?? lama?.data.catatan ?? ''
  const batas = app.rules.batasTotalisatorL

  /** Selisih penjualan digital − manual satu nozzle (null bila salah satu belum lengkap). */
  const banding = (nid: string, akhirDigital = tersimpan(nid).akhir, manualIni = tersimpan(nid).manual) => {
    const d = jualNozzle({ awal: nilaiAwal(nid), akhir: akhirDigital })
    const m = jualManual(prev?.data.nozzle[nid], { ...tersimpan(nid), manual: manualIni })
    return d === null || m === null ? null : { digital: d, manual: m, selisih: d - m }
  }

  const fotoLama = (nid: string) => tersimpan(nid).fotoManual ?? []
  const adaFoto = (nid: string) => !!foto[kunci(nid)] || fotoLama(nid).length > 0
  const diubah = (nid: string) =>
    (isian[kunci(nid)] !== undefined && parseAngka(isian[kunci(nid)]) !== parseAngka(asli(nid))) ||
    (langkah === 'digital' && isian[kunci(nid, 'awal')] !== undefined && parseAngka(isian[kunci(nid, 'awal')]) !== parseAngka(tersimpan(nid).awal)) ||
    !!foto[kunci(nid)]

  /** Hasil periksa langsung satu nozzle pada langkah ini. */
  const periksa = (nid: string): { liter: number | null; tolak?: string; janggal?: string; kurang?: string } => {
    const v = parseAngka(nilai(nid))
    const nama = labelNozzle(nozzles.find((x) => x.id === nid)!.nama)
    const shiftLalu = shiftLabel(sebelum.shift).split(' (')[0]
    const dasar = langkah === 'manual' ? parseAngka(prev?.data.nozzle[nid]?.manual ?? '') : parseAngka(nilaiAwal(nid))
    if (v === null) return { liter: null, kurang: 'angka' }
    if (langkah === 'digital' && dasar === null) return { liter: null, kurang: 'angka awal' }
    const liter = dasar === null ? null : v - dasar
    // Masih mengetik: jangan ditegur sebelum jumlah angkanya cukup.
    if (liter !== null && liter < 0 && fokus === nid && String(Math.trunc(v)).length < String(Math.trunc(dasar!)).length) return { liter: null, kurang: 'angka' }
    if (liter !== null && liter < 0) return { liter, tolak: `Lebih kecil dari ${shiftLalu} (${formatNumber(dasar!, langkah === 'manual' ? 0 : 2)}). Periksa lagi angkanya. Bila angka ${shiftLalu} yang salah, hubungi pengawas.` }
    return {
      liter,
      janggal: liter !== null && liter > BATAS_JUAL_NOZZLE_L ? `${nama}: penjualan ${formatLiter(liter, 0)} dalam satu shift, terlalu besar. Mungkin ada angka yang terketik dua kali atau koma yang terlewat.` : undefined,
      kurang: langkah === 'manual' && !adaFoto(nid) ? 'foto' : undefined,
    }
  }

  /** Simpan beberapa nozzle sekaligus di atas catatan terbaru, supaya isian petugas lain tidak tertimpa. */
  const simpan = async (patch: Record<string, Partial<TotalizerNozzle>>, l: LangkahForm) => {
    const terbaru = await app.backend.listCatatan<TotalizerData>('totalizer', tanggal, sesudah.tanggal)
    const kini = terbaru.find((r) => r.id === id)
    const jam = nowHm()
    const semua: TotalizerData['nozzle'] = { ...(kini?.data.nozzle ?? {}) }
    for (const [nid, p] of Object.entries(patch)) {
      const n = nozzles.find((x) => x.id === nid)!
      semua[nid] = { ...(semua[nid] ?? { awal: prevAkhir(nid), akhir: '' }), nama: n.nama, produk: n.produk, ...p }
    }
    const akhirLengkap = nozzles.every((x) => nozzleTerkirim(semua[x.id], 'akhir', catatanLama(kini)))
    const baru: TotalizerRecord = {
      id,
      tanggal,
      shift,
      data: {
        nozzle: semua,
        petugas: (l === 'digital' ? namaPetugas('digital') : (kini?.data.petugas ?? '')).trim(),
        petugasManual: (l === 'manual' ? namaPetugas('manual') : (kini?.data.petugasManual ?? '')).trim(),
        jamAwal: kini?.data.jamAwal || jam,
        jamAkhir: akhirLengkap ? kini?.data.jamAkhir || jam : '',
        catatan: (catatan ?? kini?.data.catatan ?? '').trim(),
      },
      createdAt: kini?.createdAt ?? stamp(),
      updatedAt: stamp(),
      createdBy: kini?.createdBy ?? app.session.user?.id ?? null,
    }
    await app.backend.saveCatatan('totalizer', baru)
    setRec(baru)
    // Akhir shift ini menjadi awal shift berikutnya: bila catatan shift berikutnya sudah ada, awalnya ikut diperbarui.
    const nx = terbaru.find((r) => r.id === idShift(sesudah.tanggal, sesudah.shift))
    if (l === 'digital' && nx) {
      const ganti = Object.entries(patch).filter(([nid, p]) => nx.data.nozzle[nid] && nx.data.nozzle[nid].awal !== p.akhir)
      if (ganti.length) {
        const r: TotalizerRecord = { ...nx, data: { ...nx.data, nozzle: { ...nx.data.nozzle, ...Object.fromEntries(ganti.map(([nid, p]) => [nid, { ...nx.data.nozzle[nid], awal: p.akhir! }])) } }, updatedAt: stamp() }
        await app.backend.saveCatatan('totalizer', r)
      }
    }
    return baru
  }

  const ubahan = nozzles.filter((n) => diubah(n.id))
  const ditolak = ubahan.filter((n) => periksa(n.id).tolak)
  const siap = ubahan.filter((n) => !periksa(n.id).tolak && !periksa(n.id).kurang)
  const tertahan = ubahan.filter((n) => periksa(n.id).kurang)
  const sisa = nozzles.filter((n) => !sudahPada(n.id, langkah) && !siap.includes(n)).length

  const kirim = async () => {
    const l = langkah
    if (!namaPetugas(l).trim()) {
      setError(l === 'manual' ? 'Isi nama security di atas.' : 'Isi nama kepala shift di atas.')
      return keIsian('tot-petugas')
    }
    const ganti = siap.filter((n) => sudahPada(n.id, l) && parseAngka(nilai(n.id)) !== parseAngka(asli(n.id)))
    if (ganti.length && !(await konfirmasi({ jenis: 'ubah', judul: `Ubah ${ganti.length} angka yang sudah terkirim?`, pesan: <>{ganti.map((n) => labelNozzle(n.nama)).join(', ')} akan diganti{l === 'digital' ? <> dan memengaruhi penjualan shift ini{lanjut ? ' serta awal shift berikutnya' : ''}</> : null}.</>, ya: 'Ya, ubah' }))) return
    const janggal = siap.flatMap((n) => periksa(n.id).janggal ?? [])
    const verifikasi: Verifikasi | null | undefined = janggal.length ? await verif.minta(janggal) : undefined
    if (verifikasi === null) return
    setError(null)
    setInfo(null)
    setBusy('Menyimpan…')
    try {
      const at = new Date().toISOString()
      const oleh = namaPetugas(l).trim()
      const patch: Record<string, Partial<TotalizerNozzle>> = {}
      let ke = 0
      const nFoto = siap.filter((n) => foto[kunci(n.id)]).length
      for (const n of siap) {
        const v = nilai(n.id)
        const cat = periksa(n.id).janggal ? verifikasi : undefined
        if (l === 'digital') {
          patch[n.id] = { awal: nilaiAwal(n.id).trim(), akhir: v, awalAt: tersimpan(n.id).awalAt ?? at, akhirAt: at, akhirOleh: oleh, picAkhir: pic(), verifikasiAkhir: cat }
          continue
        }
        const f = foto[kunci(n.id)]
        if (f) setBusy(`Mengirim foto ${++ke} dari ${nFoto}…`)
        patch[n.id] = { manual: v, manualAt: at, manualOleh: oleh, fotoManual: f ? [await app.backend.uploadPhoto(`totalizer-${id}`, f.blob, `totalisator-manual-${n.nama}.jpg`)] : fotoLama(n.id), picManual: pic(), verifikasiManual: cat }
      }
      setBusy('Menyimpan…')
      const baru = await simpan(patch, l)
      for (const n of siap) if (foto[kunci(n.id)]) URL.revokeObjectURL(foto[kunci(n.id)]!.url)
      const terkirim = new Set(siap.flatMap((n) => [kunci(n.id), kunci(n.id, 'awal')]))
      setIsian((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !terkirim.has(k))))
      setFoto((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !terkirim.has(k))))
      const beres = nozzles.every((x) => (l === 'manual' ? manualTerkirim(baru.data.nozzle[x.id]) : nozzleTerkirim(baru.data.nozzle[x.id], 'akhir', false) || (lamaFormat && digitalSudah(x.id))))
      if (!beres || tertahan.length || ditolak.length) return setInfo(`${siap.map((n) => labelNozzle(n.nama)).join(', ')} tersimpan.`)
      guard.bypass()
      const arsip = app.can('/laporan/totalizer') ? [{ to: '/laporan/totalizer', label: 'Arsip totalizer' }] : []
      if (l === 'manual')
        keTerkirim({
          judul: `Totalisator manual ${namaShift} lengkap`,
          detail: `${formatTanggalIso(tanggal)}, ${nowHm()} · ${oleh}`,
          baris: nozzles.map((n): [string, string] => {
            const j = jualManual(prev?.data.nozzle[n.id], baru.data.nozzle[n.id])
            return [`${labelNozzle(n.nama)} ${n.produk}`, j === null ? angka(baru.data.nozzle[n.id].manual!) : formatLiter(j, 0)]
          }),
          aksi: [...(boleh('digital') && !digitalSelesai ? [{ to: `/totalizer/${tanggal}/${shift}?langkah=digital`, label: 'Lanjut totalisator digital' }] : []), { to: '/totalizer', label: 'Pilih shift lain' }],
        })
      else
        keTerkirim({
          judul: `Totalizer ${namaShift} lengkap`,
          detail: `${formatTanggalIso(tanggal)}, ${shiftLabel(shift)} · akhir shift ini menjadi awal ${shiftLabel(sesudah.shift).split(' (')[0]}`,
          baris: [...jualPerProduk([baru], pumpTest).map((x): [string, string] => [x.produk, formatLiter(x.liter, 2)]), ['Kepala shift', baru.data.petugas], ['Security (manual)', baru.data.petugasManual || '-']],
          aksi: [{ to: '/totalizer', label: 'Pilih shift lain' }, ...arsip],
        })
    } catch (e) {
      setError(`Belum tersimpan: ${pesan(e)}. Isian Anda masih ada, coba kirim lagi.`)
    } finally {
      setBusy(null)
    }
  }

  const jumlah = (l: LangkahForm) => nozzles.filter((n) => sudahPada(n.id, l)).length
  const ringkas = lama ? jualPerProduk([lama], pumpTest) : []
  const namaSpbu = app.settings.namaSpbu || app.spbu?.nama || 'SPBU'

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-headline-md font-bold text-on-surface">{shiftLabel(shift)}</h2>
            <span className="text-body-sm text-on-surface-variant">{formatTanggalIso(tanggal)}</span>
          </div>
          {digitalSelesai ? <Pill tone="success">Lengkap</Pill> : manualSelesai ? <Pill>Digital belum</Pill> : <Pill>Manual belum</Pill>}
        </div>
        <TandaRevisi dari={lama} />
        <div role="tablist" aria-label="Langkah pengisian" className="inset-field grid grid-cols-2 gap-1 rounded-md p-1">
          {(['manual', 'digital'] as const).map((l, i) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={langkah === l}
              onClick={() => pilihLangkah(l)}
              className={cn('flex flex-col items-center rounded py-1.5 text-body-sm font-semibold transition-colors', langkah === l ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant')}
            >
              <span>
                {i + 1} · {JUDUL_LANGKAH[l].judul}
              </span>
              <span className="tabular text-xs font-normal">
                {JUDUL_LANGKAH[l].oleh} · {jumlah(l)}/{nozzles.length} nozzle
              </span>
            </button>
          ))}
        </div>
        {bolehUbah ? (
          <DiisiOtomatis key={langkah} id="tot-petugas" label={langkah === 'manual' ? 'Nama security' : 'Nama kepala shift'} teks={langkah === 'digital' ? `Jam, dan awal dari akhir ${shiftLabel(sebelum.shift).split(' (')[0]}` : 'Jam pengiriman'} nama={namaPetugas(langkah)} onNama={(v) => setPetugas((x) => ({ ...x, [langkah]: v }))} />
        ) : (
          <span className="rounded-md bg-amber-50 px-space-sm py-space-xs text-body-md text-amber-900">
            Langkah ini diisi oleh {JUDUL_LANGKAH[langkah].oleh.toLowerCase()} (atau pengawas/ABH). Anda dapat melihat datanya.
          </span>
        )}
      </GlassCard>

      {nozzlePerDispenser(nozzles, app.settings.dispensers ?? []).map((g, gi) => (
        <section key={g.judul} aria-label={g.judul} className={cn('flex flex-col gap-space-xs', gi === 0 ? 'animate-entrance-2' : 'animate-entrance-3')}>
          <SectionHeader id={`tot-${gi}`} title={g.judul} />
          <GlassCard level={2} className="flex flex-col divide-y divide-outline-variant/50 px-space-md">
            {g.nozzles.map((n) => {
              const t = tersimpan(n.id)
              const c = periksa(n.id)
              const ubah = diubah(n.id)
              const beres = sudahPada(n.id, langkah) && !ubah
              const fl = foto[kunci(n.id)]
              const fotoSimpan = langkah === 'manual' ? fotoLama(n.id) : []
              const at = langkah === 'manual' ? t.manualAt : t.akhirAt
              const oleh = langkah === 'manual' ? t.manualOleh : t.akhirOleh
              const banding2 = langkah === 'digital' ? banding(n.id, nilai(n.id)) : banding(n.id, undefined, nilai(n.id))
              const lebih = banding2 !== null && Math.abs(banding2.selisih) > batas
              const nama = labelNozzle(n.nama)
              return (
                <div key={n.id} className="flex flex-col gap-space-xs py-space-md">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`tot-${langkah}-${n.id}`} className="text-body-lg font-bold text-on-surface">
                      {nama} <span className="font-medium text-on-surface-variant">{n.produk}</span>
                    </label>
                    {beres && (
                      <span className="flex items-center gap-1 text-right text-body-md font-semibold text-emerald-800">
                        <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
                        {at ? `${new Date(at).toTimeString().slice(0, 5)}${oleh ? ` ${oleh}` : ''}` : 'Terkirim'}
                      </span>
                    )}
                  </div>
                  {langkah === 'digital' &&
                    (awalDariPrev(n.id) ? (
                      <span className="tabular text-body-md text-on-surface-variant">Awal {angka(nilaiAwal(n.id))}</span>
                    ) : (
                      <Kolom label="Angka awal (shift lalu belum tercatat)" htmlFor={`tot-awal-${n.id}`}>
                        <InputLiter id={`tot-awal-${n.id}`} disabled={!bolehUbah || busy !== null} value={nilaiAwal(n.id)} onChange={(v) => (setError(null), setIsian((x) => ({ ...x, [kunci(n.id, 'awal')]: v })))} />
                      </Kolom>
                    ))}
                  <div className="flex items-center gap-space-sm">
                    <InputLiter id={`tot-${langkah}-${n.id}`} className={cn('h-14 min-w-0 flex-1 [&_input]:text-numeric-lg', c.tolak && ubah && 'ring-2 ring-error')} disabled={!bolehUbah || busy !== null} value={nilai(n.id)} onFocus={() => setFokus(n.id)} onBlur={() => setFokus(null)} onChange={(v) => (setError(null), setIsian((x) => ({ ...x, [kunci(n.id)]: v })))} />
                    {langkah === 'manual' && bolehUbah && (
                      <label className={cn('relative flex h-14 w-24 shrink-0 cursor-pointer items-center justify-center gap-1 overflow-hidden rounded-md border-[1.5px] text-body-md font-semibold', fl || fotoSimpan.length ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-dashed border-primary text-primary', busy !== null && 'pointer-events-none opacity-50')}>
                        {fl ? <img src={fl.url} alt={`Foto totalisator manual ${nama.toLowerCase()} (belum dikirim)`} className="absolute inset-0 size-full object-cover" /> : <Camera aria-hidden="true" className="size-5" />}
                        <span className={cn(fl && 'absolute inset-x-0 bottom-0 bg-black/65 text-center text-white')}>{fl || fotoSimpan.length ? 'Ganti' : 'Foto'}</span>
                        <input
                          id={`tot-foto-${n.id}`}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="sr-only"
                          aria-label={`Foto totalisator manual ${nama.toLowerCase()}`}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            // Tanggal & jam dicap ke foto sebagai bukti waktu pembacaan.
                            compressImage(file, { cap: [capWaktu(), namaSpbu, `${nama} · ${n.produk} · totalisator manual`] }).then(
                              (blob) => {
                                if (fl) URL.revokeObjectURL(fl.url)
                                setError(null)
                                setFoto((x) => ({ ...x, [kunci(n.id)]: { id: genId('f'), blob, url: URL.createObjectURL(blob) } }))
                              },
                              () => setError(`Foto ${nama} tidak terbaca. Ambil ulang fotonya.`),
                            )
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <div role="status" className="tabular flex flex-col gap-1 text-body-md">
                    {c.tolak ? (
                      <span className="rounded-md bg-error-container/70 px-space-sm py-2 font-semibold text-on-error-container">{c.tolak}</span>
                    ) : c.janggal ? (
                      <span className="rounded-md bg-amber-50 px-space-sm py-2 font-semibold text-amber-950">Penjualan {formatLiter(c.liter!, 0)}, terlalu besar untuk satu shift. Periksa lagi angkanya.</span>
                    ) : c.liter !== null ? (
                      <span className="font-semibold text-on-surface-variant">Terjual {formatLiter(c.liter, langkah === 'manual' ? 0 : 2)}</span>
                    ) : null}
                    {lebih && banding2 && !c.tolak && !c.janggal && (
                      <span className="rounded-md bg-amber-50 px-space-sm py-2 font-semibold text-amber-950">
                        Selisih digital dan manual {formatNumber(banding2.selisih, 1)} L (batas ±{formatNumber(batas)} L). Periksa ulang angka dan foto.
                      </span>
                    )}
                    {ubah && c.kurang === 'foto' && <span className="font-semibold text-amber-900">Foto belum diambil</span>}
                    {!fl && fotoSimpan.map((p) => srcOf(p) && (
                      <a key={p.id} href={srcOf(p)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center self-start font-semibold text-primary">
                        Lihat foto
                      </a>
                    ))}
                  </div>
                </div>
              )
            })}
          </GlassCard>
        </section>
      ))}

      <GlassCard level={2} className="flex flex-col gap-space-sm p-space-md">
        {ringkas.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-body-lg font-bold text-on-surface">Penjualan tercatat (digital)</span>
            {ringkas.map((x) => (
              <span key={x.produk} className="tabular flex justify-between text-body-md">
                <span className="text-on-surface-variant">{x.produk}</span>
                <b className="text-on-surface">{formatLiter(x.liter, 2)}</b>
              </span>
            ))}
          </div>
        )}
        <Kolom label="Catatan shift (opsional)" htmlFor="tot-catatan">
          <Input id="tot-catatan" autoComplete="off" value={isiCatatan} disabled={!bolehUbah || busy !== null} placeholder="Mis. display nozzle 3 mati" onChange={(e) => setCatatan(e.target.value)} />
        </Kolom>
      </GlassCard>

      <ErrorBox text={error} />
      <Tersimpan teks={info} />
      {bolehUbah && (
        <BilahAksi catatan={!ditolak.length && siap.length && (tertahan.length || sisa) ? `${sisa || tertahan.length} nozzle lain belum lengkap, bisa dikirim menyusul.` : undefined}>
          {ditolak.length ? (
            <Button size="lg" className={KELAS_BELUM} onClick={() => keIsian(`tot-${langkah}-${ditolak[0].id}`)}>
              <TriangleAlert aria-hidden="true" />
              Perbaiki {labelNozzle(ditolak[0].nama)}
            </Button>
          ) : siap.length ? (
            <Button size="lg" disabled={busy !== null} onClick={() => void kirim()}>
              {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
              {busy ?? `Kirim ${siap.length} nozzle`}
            </Button>
          ) : tertahan.length ? (
            <Button size="lg" className={KELAS_BELUM} onClick={() => keIsian(periksa(tertahan[0].id).kurang === 'foto' ? `tot-foto-${tertahan[0].id}` : periksa(tertahan[0].id).kurang === 'angka awal' ? `tot-awal-${tertahan[0].id}` : `tot-${langkah}-${tertahan[0].id}`)}>
              Kurang: {periksa(tertahan[0].id).kurang} {labelNozzle(tertahan[0].nama)}
            </Button>
          ) : langkah === 'manual' && manualSelesai && !digitalSelesai && boleh('digital') ? (
            <Button size="lg" onClick={() => pilihLangkah('digital')}>
              Lanjut totalisator digital
            </Button>
          ) : (
            <Button size="lg" className={KELAS_BELUM} disabled={!sisa} onClick={() => keIsian(`tot-${langkah}-${nozzles.find((n) => !sudahPada(n.id, langkah))?.id}`)}>
              {sisa ? `Isi ${sisa} nozzle` : 'Semua nozzle sudah terkirim'}
            </Button>
          )}
        </BilahAksi>
      )}
      {verif.dialog}
      {guard.dialog}
    </div>
  )
}

type BarisTot = { r: TotalizerRecord; jual: { produk: string; liter: number }[]; lengkap: boolean }

/** Report > Arsip Totalizer: per bulan, penjualan per produk per shift dan per nozzle. */
export function RiwayatTotalizer() {
  const app = useApp()
  // Penjualan bersih = selisih totalisator − pump test shift yang sama.
  const pumpTest = usePumpTestShift()
  const konfirmasi = useKonfirmasi()
  const toast = useToast()
  const [bulan, setBulan] = useState(todayIso().slice(0, 7))
  const [buka, setBuka] = useState<string | null>(null)
  const { recs, error, muat } = useCatatan<TotalizerData>('totalizer', `${bulan}-01`, akhirBulan(bulan))
  const fotoBuka = Object.values(recs?.find((r) => r.id === buka)?.data.nozzle ?? {}).flatMap((n) => [
    ...(n.fotoManual ?? []).map((p) => ({ p, label: `${n.nama}${n.manualAt ? ` ${new Date(n.manualAt).toTimeString().slice(0, 5)}` : ''}` })),
    ...(n.fotoAwal ?? []).map((p) => ({ p, label: `${n.nama} awal` })),
    ...(n.fotoAkhir ?? []).map((p) => ({ p, label: `${n.nama} akhir` })),
  ])
  const srcFoto = usePhotoSrc(fotoBuka.map((x) => x.p))
  if (!app.loaded) return <Loading />
  const nozzles = app.settings.nozzles ?? []
  const rows: BarisTot[] = (recs ?? []).slice().reverse().map((r) => ({ r, jual: jualPerProduk([r], pumpTest), lengkap: totalizerLengkap(r, nozzles) }))
  const totalBulan = jualPerProduk(recs ?? [], pumpTest)
  const perNozzle = new Map<string, { nama: string; produk: string; liter: number }>()
  for (const r of recs ?? []) for (const [nid, x] of Object.entries(r.data.nozzle)) {
    const j = jualNozzle(x)
    if (j === null) continue
    const y = perNozzle.get(nid) ?? { nama: x.nama, produk: x.produk, liter: 0 }
    y.liter += j
    perNozzle.set(nid, y)
  }
  const hapus = async (r: TotalizerRecord) => {
    if (!(await konfirmasi({ judul: 'Hapus totalizer?', pesan: <>Totalizer <b>{formatTanggalIso(r.tanggal)} {shiftLabel(r.shift as Shift)}</b> akan dihapus dari arsip.</> }))) return
    try {
      await app.backend.deleteCatatan('totalizer', r.id)
      toast('Catatan totalizer dihapus')
      void muat()
    } catch (e) {
      toast(pesan(e))
    }
  }
  const cols: Col<BarisTot>[] = [
    { header: 'Tanggal', cell: (x) => <span className="tabular whitespace-nowrap">{formatTanggalIso(x.r.tanggal)}</span>, mobileCell: (x) => `${formatTanggalIso(x.r.tanggal)} · Shift ${x.r.shift}`, mobile: 'title' },
    { header: 'Shift', cell: (x) => x.r.shift, mobile: 'hide' },
    { header: 'Penjualan', cell: (x) => (x.jual.length ? x.jual.map((j) => `${j.produk} ${formatLiter(j.liter, 2)}`).join(' · ') : '-'), mobile: 'sub' },
    { header: 'Petugas', cell: (x) => x.r.data.petugas || '-', mobile: 'sub' },
    { header: 'Status', cell: (x) => (x.lengkap ? <Pill tone="success">Lengkap</Pill> : <Pill>Akhir belum</Pill>), mobile: 'badge' },
  ]
  const terbuka = rows.find((x) => x.r.id === buka)

  return (
    <div className="flex flex-col gap-space-md">
      <GlassCard level={2} className="animate-entrance-1 flex flex-col gap-space-sm p-space-md">
        <Field label="Bulan" htmlFor="tot-bulan">
          <Input id="tot-bulan" type="month" value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-space-xs">
          {totalBulan.map((x) => (
            <div key={x.produk} className="rounded-md bg-surface-container-low p-space-xs">
              <span className="tabular block text-body-md font-bold text-on-surface">{formatLiter(x.liter, 2)}</span>
              <span className="text-xs uppercase text-on-surface-variant">{x.produk}</span>
              {x.pumpTest > 0 && <span className="tabular block text-xs text-on-surface-variant">bersih · pump test {formatLiter(x.pumpTest, 0)}</span>}
            </div>
          ))}
          {!totalBulan.length && <span className="col-span-2 text-body-sm text-on-surface-variant">Belum ada penjualan tercatat bulan ini.</span>}
        </div>
        <ErrorBox text={error} />
      </GlassCard>
      {recs === null ? (
        <Loading />
      ) : (
        <div className="animate-entrance-2">
          <RecordTable title="Totalizer per shift" rows={rows} total={rows.length} cols={cols} rowKey={(x) => x.r.id} onRow={(x) => setBuka(buka === x.r.id ? null : x.r.id)} empty="Belum ada catatan totalizer bulan ini." tabelDiHp />
        </div>
      )}
      {terbuka && (
        <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
          <SectionHeader id="tot-detail" title={`${formatTanggalIso(terbuka.r.tanggal)} · ${shiftLabel(terbuka.r.shift as Shift)}`} />
          <TandaRevisi dari={terbuka.r} />
          <div className="overflow-x-auto">
            <table className="w-full text-body-sm">
              <thead>
                <tr className="text-left text-on-surface-variant">
                  <th className="py-1 pr-2">Nozzle</th>
                  <th className="py-1 pr-2">Produk</th>
                  <th className="py-1 pr-2 text-right">Awal</th>
                  <th className="py-1 pr-2 text-right">Akhir</th>
                  <th className="py-1 pr-2 text-right">Penjualan</th>
                  <th className="py-1 pr-2 text-right">Manual</th>
                  <th className="py-1 text-right">Selisih vs manual</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(terbuka.r.data.nozzle).map(([nid, x]) => {
                  const j = jualNozzle(x)
                  const sb = prevShift({ tanggal: terbuka.r.tanggal, shift: terbuka.r.shift as Shift })
                  const jm = jualManual(recs?.find((r) => r.id === idShift(sb.tanggal, sb.shift))?.data.nozzle[nid], x)
                  const sel = j !== null && jm !== null ? j - jm : null
                  return (
                    <tr key={x.nama} className="border-t border-outline-variant/40">
                      <td className="py-1 pr-2 font-semibold">{x.nama}</td>
                      <td className="py-1 pr-2">{x.produk}</td>
                      <td className="tabular py-1 pr-2 text-right">{angka(x.awal)}</td>
                      <td className="tabular py-1 pr-2 text-right">{angka(x.akhir)}</td>
                      <td className="tabular py-1 pr-2 text-right font-semibold">{j === null ? '-' : formatNumber(j, 2)}</td>
                      <td className="tabular py-1 pr-2 text-right">{x.manual ? angka(x.manual) : '-'}</td>
                      <td className={cn('tabular py-1 text-right', sel !== null && Math.abs(sel) > app.rules.batasTotalisatorL && 'font-bold text-error')}>{sel === null ? '-' : formatNumber(sel, 1)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {fotoBuka.length > 0 && (
            <div className="flex flex-col gap-space-xs">
              <span className="text-tag uppercase text-on-surface-variant">Foto totalisator manual</span>
              <div className="flex flex-wrap gap-space-xs">
                {fotoBuka.map(({ p, label }) =>
                  srcFoto(p) ? (
                    <a key={p.id} href={srcFoto(p)} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-0.5 text-xs text-on-surface-variant">
                      <img src={srcFoto(p)} alt={`Totalisator manual nozzle ${label}`} className="size-16 rounded-md object-cover" />
                      {label}
                    </a>
                  ) : (
                    <span key={p.id} className="size-16 animate-pulse rounded-md bg-surface-container" />
                  ),
                )}
              </div>
            </div>
          )}
          <span className="text-body-sm text-on-surface-variant">
            Awal {terbuka.r.data.jamAwal || '-'} · akhir {terbuka.r.data.jamAkhir || '-'} · kepala shift {terbuka.r.data.petugas || '-'}
            {terbuka.r.data.petugasManual ? ` · security ${terbuka.r.data.petugasManual}` : ''}
            {terbuka.r.data.catatan ? ` · ${terbuka.r.data.catatan}` : ''}
          </span>
          {app.canManage && (
            <Button variant="danger" onClick={() => void hapus(terbuka.r)}>
              <Trash2 aria-hidden="true" />
              Hapus catatan
            </Button>
          )}
        </GlassCard>
      )}
      {perNozzle.size > 0 && (
        <GlassCard level={2} className="flex flex-col gap-space-xs p-space-md">
          <SectionHeader id="tot-nozzle" title="Penjualan per nozzle (bulan ini)" />
          {[...perNozzle.values()]
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))
            .map((x) => (
              <span key={x.nama} className="tabular flex items-center justify-between gap-2 text-body-sm">
                <span className="flex items-center gap-2">
                  <Gauge aria-hidden="true" className="size-4 text-on-surface-variant" />
                  {labelNozzle(x.nama)} · {x.produk}
                </span>
                <b>{formatLiter(x.liter, 2)}</b>
              </span>
            ))}
        </GlassCard>
      )}
    </div>
  )
}
