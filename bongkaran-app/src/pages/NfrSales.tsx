import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileUp, Trash2 } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Sheet } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import type { Catatan } from '@/lib/catatan'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { angka, KATEGORI_NFR, labelPeriode, muatRentang, PERIODE, produkTerlaris, rekapPeriode, rentangBawaan, rupiah, tebakKategori, type BarisBos, type BosHari, type Periode, type TrxNfr } from '@/lib/nfr'
import { bacaFileTabel, cariJudul, KOLOM_BOS, selAngka, selTanggal, tebakKolom, type KolomBos, type Lembar } from '@/lib/tabel-impor'
import { cn } from '@/lib/utils'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const bolehUnggah = (r: string) => ['abh', 'pengawas', 'admin'].includes(r)
type Sumber = 'bos' | 'pos'
interface BarisData {
  tanggal: string
  nama: string
  kategori: string
  qty: number
  nilai: number
}

/** Finance > Sales NFR: unggah sales dari BOS, rekap harian/mingguan/bulanan (BOS atau POS aplikasi). */
export default function NfrSales() {
  const app = useApp()
  const [periode, setPeriode] = useState<Periode>('harian')
  const [sumber, setSumber] = useState<Sumber>('bos')
  const [rentang, setRentang] = useState(() => rentangBawaan('harian'))
  const [data, setData] = useState<BarisData[] | null>(null)
  const [hariBos, setHariBos] = useState<Catatan<BosHari>[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [unggah, setUnggah] = useState(false)
  const konfirmasi = useKonfirmasi()
  const toast = useToast()

  const muat = useCallback(async () => {
    setData(null)
    try {
      if (sumber === 'bos') {
        const rows = await muatRentang<BosHari>(app.backend, 'nfr_bos', rentang.dari, rentang.sampai)
        setHariBos(rows)
        setData(rows.flatMap((r) => r.data.baris.map((b) => ({ tanggal: r.tanggal, nama: b.nama, kategori: b.kategori, qty: b.qty, nilai: b.nilai }))))
      } else {
        const rows = await muatRentang<TrxNfr>(app.backend, 'nfr_trx', rentang.dari, rentang.sampai)
        setData(rows.filter((t) => !t.data.batal).flatMap((t) => t.data.items.map((i) => ({ tanggal: t.tanggal, nama: i.nama, kategori: i.kategori, qty: i.qty, nilai: i.qty * i.harga }))))
      }
      setErr(null)
    } catch (e) {
      setErr(pesan(e))
      setData([])
    }
  }, [app.backend, sumber, rentang])
  useEffect(() => {
    void muat()
  }, [muat, app.spbuId])

  const rekap = useMemo(() => rekapPeriode(data ?? [], periode), [data, periode])
  const top = useMemo(() => produkTerlaris(data ?? []), [data])
  const total = (data ?? []).reduce((s, b) => s + b.nilai, 0)
  const qty = (data ?? []).reduce((s, b) => s + b.qty, 0)

  async function hapusHari(h: Catatan<BosHari>) {
    if (!(await konfirmasi({ jenis: 'hapus', judul: 'Hapus data BOS?', pesan: <>Data sales BOS tanggal <b>{formatTanggalIso(h.tanggal)}</b> ({h.data.baris.length} baris) akan dihapus.</> }))) return
    try {
      await app.backend.deleteCatatan('nfr_bos', h.id)
      toast('Data dihapus')
      await muat()
    } catch (e) {
      setErr(pesan(e))
    }
  }

  return (
    <div className="flex flex-col gap-space-md">
      {bolehUnggah(app.role) && (
        <Button size="lg" onClick={() => setUnggah(true)}>
          <FileUp aria-hidden="true" />
          Unggah sales dari BOS
        </Button>
      )}
      <Tabs value={sumber} onValueChange={(v) => setSumber(v as Sumber)}>
        <TabsList count={2} index={sumber === 'bos' ? 0 : 1}>
          <TabsTrigger value="bos">Data BOS</TabsTrigger>
          <TabsTrigger value="pos">POS aplikasi</TabsTrigger>
        </TabsList>
      </Tabs>
      <Tabs
        value={periode}
        onValueChange={(v) => {
          setPeriode(v as Periode)
          setRentang(rentangBawaan(v as Periode))
        }}
      >
        <TabsList count={3} index={PERIODE.findIndex((p) => p.key === periode)}>
          {PERIODE.map((p) => (
            <TabsTrigger key={p.key} value={p.key}>
              {p.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="grid grid-cols-2 gap-space-sm">
        <Field label="Dari" htmlFor="dari">
          <Input id="dari" type="date" value={rentang.dari} max={rentang.sampai} onChange={(e) => e.target.value && setRentang({ ...rentang, dari: e.target.value })} />
        </Field>
        <Field label="Sampai" htmlFor="sampai">
          <Input id="sampai" type="date" value={rentang.sampai} min={rentang.dari} max={todayIso()} onChange={(e) => e.target.value && setRentang({ ...rentang, sampai: e.target.value })} />
        </Field>
      </div>
      <ErrorBox text={err} />
      {data === null ? (
        <Loading />
      ) : (
        <>
          <GlassCard className="grid grid-cols-2 gap-space-sm p-space-md">
            <div className="col-span-2 flex flex-col">
              <span className="text-body-sm text-on-surface-variant">Total penjualan {sumber === 'bos' ? 'BOS' : 'POS aplikasi'}</span>
              <b className="text-headline-lg tabular-nums text-on-surface">{rupiah(total)}</b>
              <span className="text-body-sm text-on-surface-variant">{angka(qty)} barang terjual</span>
            </div>
            {KATEGORI_NFR.map((k) => {
              const n = (data ?? []).filter((b) => b.kategori === k.key).reduce((s, b) => s + b.nilai, 0)
              return (
                <div key={k.key} className="flex flex-col">
                  <span className="text-body-sm text-on-surface-variant">{k.label}</span>
                  <b className="text-body-lg tabular-nums">{rupiah(n)}</b>
                </div>
              )
            })}
          </GlassCard>

          <section aria-labelledby="rekap-h" className="flex flex-col gap-space-sm">
            <SectionHeader id="rekap-h" title={`Rekap ${PERIODE.find((p) => p.key === periode)?.label.toLowerCase()}`} />
            {!rekap.length && <p className="px-space-xs text-body-sm text-on-surface-variant">{sumber === 'bos' ? 'Belum ada data BOS pada rentang ini. Unggah file sales dari BOS.' : 'Belum ada transaksi POS pada rentang ini.'}</p>}
            <ul className="flex flex-col divide-y divide-outline-variant/50 rounded-md border border-outline-variant/60 bg-surface-container-lowest">
              {rekap.map((r) => {
                const maks = Math.max(...rekap.map((x) => x.nilai), 1)
                return (
                  <li key={r.kunci} className="flex flex-col gap-1 p-space-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-body-md font-semibold text-on-surface">{labelPeriode(r.kunci, periode)}</span>
                      <b className="tabular-nums text-body-md">{rupiah(r.nilai)}</b>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(r.nilai / maks) * 100}%` }} />
                    </div>
                    <span className="text-body-sm text-on-surface-variant">
                      {angka(r.qty)} barang ·{' '}
                      {KATEGORI_NFR.filter((k) => r.kategori[k.key])
                        .map((k) => `${k.label} ${rupiah(r.kategori[k.key])}`)
                        .join(' · ')}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>

          {top.length > 0 && (
            <section aria-labelledby="top-h" className="flex flex-col gap-space-sm">
              <SectionHeader id="top-h" title="Produk terlaris" />
              <ol className="flex flex-col divide-y divide-outline-variant/50 rounded-md border border-outline-variant/60 bg-surface-container-lowest">
                {top.map((t, i) => (
                  <li key={t.nama} className="flex items-center gap-space-sm p-space-sm text-body-md">
                    <span className="w-6 text-on-surface-variant">{i + 1}.</span>
                    <span className="min-w-0 flex-1 truncate">{t.nama}</span>
                    <span className="text-body-sm text-on-surface-variant">{angka(t.qty)}</span>
                    <b className="w-32 text-right tabular-nums">{rupiah(t.nilai)}</b>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {sumber === 'bos' && hariBos.length > 0 && (
            <section aria-labelledby="unggah-h" className="flex flex-col gap-space-sm">
              <SectionHeader id="unggah-h" title="Data unggahan per tanggal" />
              <ul className="flex flex-col divide-y divide-outline-variant/50 rounded-md border border-outline-variant/60 bg-surface-container-lowest">
                {[...hariBos].reverse().map((h) => (
                  <li key={h.id} className="flex items-center gap-space-sm p-space-sm text-body-sm">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold text-on-surface">{formatTanggalIso(h.tanggal)} · {rupiah(h.data.baris.reduce((s, b) => s + b.nilai, 0))}</span>
                      <span className="truncate text-on-surface-variant">
                        {h.data.baris.length} baris · {h.data.file} · {h.data.oleh}
                      </span>
                    </div>
                    {bolehUnggah(app.role) && (
                      <button type="button" aria-label={`Hapus data ${h.tanggal}`} onClick={() => void hapusHari(h)} className="flex size-11 items-center justify-center rounded-md text-error">
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {unggah && (
        <LembarUnggah
          onTutup={() => setUnggah(false)}
          onSelesai={async () => {
            setUnggah(false)
            setSumber('bos')
            await muat()
          }}
        />
      )}
    </div>
  )
}

const kemarin = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return todayIso(d)
}

function LembarUnggah({ onTutup, onSelesai }: { onTutup: () => void; onSelesai: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const [file, setFile] = useState<string>('')
  const [lembar, setLembar] = useState<Lembar[]>([])
  const [idx, setIdx] = useState(0)
  const [judul, setJudul] = useState(0)
  const [peta, setPeta] = useState<Partial<Record<KolomBos, number>>>({})
  const [tglTetap, setTglTetap] = useState(kemarin())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function pilih(f: File | undefined) {
    if (!f) return
    setErr(null)
    try {
      const ls = (await bacaFileTabel(f)).filter((l) => l.baris.length)
      if (!ls.length) throw new Error('File kosong atau tidak terbaca.')
      setFile(f.name)
      setLembar(ls)
      pakaiLembar(ls, 0)
    } catch (e) {
      setErr(pesan(e))
    }
  }
  function pakaiLembar(ls: Lembar[], i: number) {
    setIdx(i)
    const j = cariJudul(ls[i].baris)
    setJudul(j)
    setPeta(tebakKolom(ls[i].baris[j] ?? []))
  }

  const l = lembar[idx]
  const kepala = l?.baris[judul] ?? []
  const jmlKolom = Math.max(0, ...(l?.baris.slice(judul, judul + 50).map((r) => r.length) ?? [0]))
  const namaKolom = (i: number) => String(kepala[i] ?? '').trim() || `Kolom ${String.fromCharCode(65 + (i % 26))}`

  const hasil = useMemo(() => {
    if (!l || peta.nama === undefined || peta.qty === undefined || peta.nilai === undefined) return null
    const perTgl = new Map<string, BarisBos[]>()
    let lewat = 0
    for (const r of l.baris.slice(judul + 1)) {
      const nama = String(r[peta.nama] ?? '').trim()
      const q = selAngka(r[peta.qty] ?? null)
      const n = selAngka(r[peta.nilai] ?? null)
      if (!nama || q === null || n === null || /^(sub\s*)?total|grand\s*total|jumlah$/i.test(nama)) {
        if (r.some((x) => String(x ?? '').trim())) lewat++
        continue
      }
      const tgl = peta.tanggal !== undefined ? selTanggal(r[peta.tanggal] ?? null) : tglTetap
      if (!tgl) {
        lewat++
        continue
      }
      const katFile = peta.kategori !== undefined ? String(r[peta.kategori] ?? '') : ''
      const b: BarisBos = { kode: peta.kode !== undefined ? String(r[peta.kode] ?? '').trim() : '', nama, kategori: tebakKategori(nama, katFile), qty: q, nilai: n }
      perTgl.set(tgl, [...(perTgl.get(tgl) ?? []), b])
    }
    return { perTgl: [...perTgl.entries()].sort((a, b) => a[0].localeCompare(b[0])), lewat }
  }, [l, judul, peta, tglTetap])

  async function simpan() {
    if (!hasil?.perTgl.length) return setErr('Tidak ada baris yang bisa dibaca. Periksa pilihan kolom.')
    setErr(null)
    const tgl = hasil.perTgl.map(([t]) => t)
    const ada = await app.backend.listCatatan<BosHari>('nfr_bos', tgl[0], tgl[tgl.length - 1])
    const timpa = ada.filter((a) => tgl.includes(a.tanggal))
    if (timpa.length && !(await konfirmasi({ jenis: 'ubah', judul: 'Ganti data yang sudah ada?', pesan: <>{timpa.length} tanggal sudah punya data BOS ({timpa.map((a) => formatTanggalIso(a.tanggal)).join(', ')}). Data lama tanggal itu akan diganti isi file ini.</>, ya: 'Ya, ganti' }))) return
    setBusy(true)
    try {
      for (const [t, baris] of hasil.perTgl) {
        await app.backend.saveCatatan<BosHari>('nfr_bos', { id: t, tanggal: t, shift: 0, data: { baris, file, diunggah: new Date().toISOString(), oleh: app.displayName }, createdAt: Date.now(), updatedAt: Date.now(), createdBy: null })
      }
      toast(`${hasil.perTgl.length} tanggal tersimpan`)
      await onSelesai()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }

  const selectKelas = 'inset-field h-12 w-full rounded-md px-3 text-body-md text-on-surface'
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title="Unggah sales dari BOS"
      description="File Excel (.xlsx) atau CSV hasil ekspor laporan penjualan NFR dari BOS. Satu file boleh berisi banyak tanggal."
      footer={
        <Button size="lg" className="flex-1" disabled={busy || !hasil?.perTgl.length} onClick={() => void simpan()}>
          {busy ? 'Menyimpan…' : hasil?.perTgl.length ? `Simpan ${hasil.perTgl.length} tanggal` : 'Simpan'}
        </Button>
      }
    >
      <Field label="File sales BOS" htmlFor="fbos">
        <input id="fbos" type="file" accept=".xlsx,.xlsm,.csv,.txt" onChange={(e) => void pilih(e.target.files?.[0])} className="block w-full text-body-md file:mr-3 file:h-11 file:rounded-md file:border-0 file:bg-primary file:px-4 file:font-semibold file:text-on-primary" />
      </Field>
      {l && (
        <>
          {lembar.length > 1 && (
            <Field label="Sheet" htmlFor="sheet">
              <select id="sheet" className={selectKelas} value={idx} onChange={(e) => pakaiLembar(lembar, Number(e.target.value))}>
                {lembar.map((x, i) => (
                  <option key={i} value={i}>
                    {x.nama}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Baris judul kolom" htmlFor="judul" hint="Otomatis ditebak; ubah bila judul kolom ada di baris lain.">
            <select
              id="judul"
              className={selectKelas}
              value={judul}
              onChange={(e) => {
                const j = Number(e.target.value)
                setJudul(j)
                setPeta(tebakKolom(l.baris[j] ?? []))
              }}
            >
              {l.baris.slice(0, 15).map((r, i) => (
                <option key={i} value={i}>
                  Baris {i + 1}: {r.map((x) => String(x ?? '')).filter(Boolean).slice(0, 4).join(' | ')}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-space-sm">
            {KOLOM_BOS.map((k) => (
              <Field key={k.key} label={`${k.label}${k.wajib ? ' *' : ''}`} htmlFor={`k-${k.key}`}>
                <select id={`k-${k.key}`} className={cn(selectKelas, k.wajib && peta[k.key] === undefined && 'ring-2 ring-error/50')} value={peta[k.key] ?? ''} onChange={(e) => setPeta({ ...peta, [k.key]: e.target.value === '' ? undefined : Number(e.target.value) })}>
                  <option value="">{k.key === 'tanggal' ? 'Tidak ada (pilih tanggal)' : '—'}</option>
                  {Array.from({ length: jmlKolom }, (_, i) => (
                    <option key={i} value={i}>
                      {namaKolom(i)}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          {peta.tanggal === undefined && (
            <Field label="Tanggal data" htmlFor="tglbos" hint="File tanpa kolom tanggal: semua baris dicatat pada tanggal ini.">
              <Input id="tglbos" type="date" value={tglTetap} max={todayIso()} onChange={(e) => e.target.value && setTglTetap(e.target.value)} />
            </Field>
          )}
          {hasil && (
            <GlassCard className="flex flex-col gap-1 p-space-sm text-body-sm">
              <b className="text-body-md text-on-surface">Pratinjau</b>
              {hasil.perTgl.map(([t, b]) => (
                <span key={t}>
                  {formatTanggalIso(t)}: {b.length} baris · {rupiah(b.reduce((s, x) => s + x.nilai, 0))}
                </span>
              ))}
              {!hasil.perTgl.length && <span className="text-error">Belum ada baris yang terbaca.</span>}
              {hasil.lewat > 0 && <span className="text-on-surface-variant">{hasil.lewat} baris dilewati (baris total, kosong, atau angka/tanggal tidak terbaca).</span>}
              {hasil.perTgl[0]?.[1].slice(0, 5).map((b, i) => (
                <span key={i} className="truncate text-on-surface-variant">
                  {b.nama} · {angka(b.qty)} · {rupiah(b.nilai)}
                </span>
              ))}
            </GlassCard>
          )}
        </>
      )}
      <ErrorBox text={err} />
    </Sheet>
  )
}
