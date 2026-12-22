import { useCallback, useEffect, useMemo, useState } from 'react'
import { Ban, FileUp, Minus, PackagePlus, Pencil, Plus, ReceiptText, ShoppingCart, Trash2 } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Loading } from '@/components/bongkaran/load-state'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { SectionHeader } from '@/components/bongkaran/section-header'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { useKonfirmasi } from '@/components/ui/konfirmasi'
import { Pill } from '@/components/ui/pill'
import { Sheet } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/lib/app-state'
import { formatTanggalIso, todayIso } from '@/lib/date'
import { parseAngka } from '@/lib/format'
import { genId } from '@/lib/image'
import { angka, awalHitung, bacaSoh, hitungStok, tebakKategori, type BarisBos, type BarisSoh, type BosHari, jamKini, KATEGORI_NFR, labelKategori, muatRentang, rupiah, type ItemNfr, type KategoriNfr, type Produk, type ProdukNfr, type Stok, type StokNfr, type Trx, type TrxNfr } from '@/lib/nfr'
import { currentShift } from '@/lib/shift'
import { bacaFileTabel } from '@/lib/tabel-impor'
import { cn } from '@/lib/utils'
import { InfoPop } from '@/components/ui/info-pop'

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))
const bolehStok = (r: string) => ['abh', 'pengawas', 'kashift', 'admin'].includes(r)
const bolehProduk = (r: string) => ['abh', 'pengawas', 'admin'].includes(r)
const bolehBatal = (r: string) => ['abh', 'pengawas', 'kashift'].includes(r)

/** Produk, riwayat stok, dan transaksi sejak opname terakhir (untuk hitung stok). */
function useNfr() {
  const app = useApp()
  const [data, setData] = useState<{ produk: Produk[]; stok: Stok[]; trx: Trx[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const muat = useCallback(async () => {
    try {
      const hari = todayIso()
      const [produk, stok] = await Promise.all([app.backend.listCatatan<ProdukNfr>('nfr_produk', '2000-01-01', '2999-12-31'), app.backend.listCatatan<StokNfr>('nfr_stok', '2000-01-01', '2999-12-31')])
      const trx = await muatRentang<TrxNfr>(app.backend, 'nfr_trx', awalHitung(produk, stok), hari)
      setData({ produk: produk.sort((a, b) => a.data.kategori.localeCompare(b.data.kategori) || a.data.nama.localeCompare(b.data.nama)), stok, trx })
      setError(null)
    } catch (e) {
      setError(pesan(e))
    }
  }, [app.backend])
  useEffect(() => {
    void muat()
  }, [muat, app.spbuId])
  return { data, error, muat }
}

/** Finance > POS Pelumas & LPG: kasir (tunai), stok & penerimaan, riwayat transaksi. */
export default function NfrPos() {
  const app = useApp()
  const { data, error, muat } = useNfr()
  const [tab, setTab] = useState<'kasir' | 'stok' | 'riwayat'>('kasir')
  const stok = useMemo(() => (data ? hitungStok(data.produk, data.stok, data.trx) : new Map()), [data])
  if (!app.loaded || (!data && !error)) return <Loading />
  const tabs = ['kasir', 'stok', 'riwayat'] as const
  return (
    <div className="flex flex-col gap-space-md">
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList count={3} index={tabs.indexOf(tab)}>
          <TabsTrigger value="kasir">Kasir</TabsTrigger>
          <TabsTrigger value="stok">Stok</TabsTrigger>
          <TabsTrigger value="riwayat">Riwayat</TabsTrigger>
        </TabsList>
      </Tabs>
      <ErrorBox text={error} />
      {data && tab === 'kasir' && <Kasir produk={data.produk} stok={stok} trx={data.trx} onSimpan={muat} />}
      {data && tab === 'stok' && <StokTab data={data} stok={stok} onUbah={muat} />}
      {data && tab === 'riwayat' && <Riwayat onUbah={muat} />}
    </div>
  )
}

type Keranjang = Record<string, number>

function Kasir({ produk, stok, trx, onSimpan }: { produk: Produk[]; stok: Map<string, { stok: number }>; trx: Trx[]; onSimpan: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const [kat, setKat] = useState<KategoriNfr | 'semua'>('semua')
  const [isi, setIsi] = useState<Keranjang>({})
  const [uang, setUang] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [struk, setStruk] = useState<TrxNfr | null>(null)
  const aktif = produk.filter((p) => p.data.aktif && (kat === 'semua' || p.data.kategori === kat))
  const items: ItemNfr[] = produk.filter((p) => (isi[p.id] ?? 0) > 0).map((p) => ({ produkId: p.id, nama: p.data.nama, kategori: p.data.kategori, qty: isi[p.id], harga: p.data.harga }))
  const total = items.reduce((s, i) => s + i.qty * i.harga, 0)
  const diterima = parseAngka(uang) ?? 0
  const kembali = diterima - total
  const k = currentShift()
  const shiftIni = trx.filter((t) => t.tanggal === k.tanggal && t.shift === k.shift && !t.data.batal)
  const ubah = (id: string, d: number) => setIsi((x) => ({ ...x, [id]: Math.max(0, (x[id] ?? 0) + d) }))

  async function simpan() {
    setErr(null)
    if (!items.length) return setErr('Pilih minimal satu barang.')
    if (diterima < total) return setErr('Uang diterima kurang dari total.')
    setBusy(true)
    const data: TrxNfr = { items, total, bayar: 'tunai', diterima, kembali, kasir: app.displayName, jam: jamKini() }
    try {
      await app.backend.saveCatatan<TrxNfr>('nfr_trx', { id: genId('pos'), tanggal: k.tanggal, shift: k.shift, data, createdAt: Date.now(), updatedAt: 0, createdBy: null })
      setStruk(data)
      setIsi({})
      setUang('')
      toast('Transaksi tersimpan')
      await onSimpan()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }

  if (!produk.some((p) => p.data.aktif))
    return (
      <GlassCard className="p-space-md text-body-md text-on-surface-variant">
        Belum ada produk. {bolehProduk(app.role) ? 'Tambahkan produk pelumas/LPG di tab Stok > Kelola produk.' : 'Minta pengawas atau admin menambahkan produk di tab Stok.'}
      </GlassCard>
    )

  if (struk)
    return (
      <GlassCard className="flex flex-col gap-space-sm p-space-md">
        <div className="flex items-center gap-2 text-headline-md font-bold text-on-surface">
          <ReceiptText aria-hidden="true" className="size-5 text-primary" />
          Transaksi tersimpan
        </div>
        <span className="text-body-sm text-on-surface-variant">
          {formatTanggalIso(k.tanggal)} · Shift {k.shift} · {struk.jam} · kasir {struk.kasir}
        </span>
        <ul className="flex flex-col divide-y divide-outline-variant/50">
          {struk.items.map((i) => (
            <li key={i.produkId} className="flex justify-between gap-2 py-2 text-body-md">
              <span>
                {i.nama} × {angka(i.qty)}
              </span>
              <span className="tabular-nums">{rupiah(i.qty * i.harga)}</span>
            </li>
          ))}
        </ul>
        <Baris label="Total" nilai={rupiah(struk.total)} tebal />
        <Baris label="Tunai diterima" nilai={rupiah(struk.diterima)} />
        <Baris label="Kembalian" nilai={rupiah(struk.kembali)} tebal />
        <Button size="lg" onClick={() => setStruk(null)}>
          Transaksi baru
        </Button>
      </GlassCard>
    )

  return (
    <div className="flex flex-col gap-space-md">
      <div className="rounded-md bg-surface-container-low p-space-sm text-body-sm text-on-surface-variant">
        Shift {k.shift} ({formatTanggalIso(k.tanggal)}): {shiftIni.length} transaksi · <b className="text-on-surface">{rupiah(shiftIni.reduce((s, t) => s + t.data.total, 0))}</b> tunai
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[{ key: 'semua' as const, label: 'Semua' }, ...KATEGORI_NFR].map((x) => (
          <button key={x.key} type="button" onClick={() => setKat(x.key)} className={cn('h-10 shrink-0 rounded-full border px-4 text-body-sm font-semibold', kat === x.key ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant')}>
            {x.label}
          </button>
        ))}
      </div>
      <ul className="flex flex-col gap-2">
        {aktif.map((p) => {
          const q = isi[p.id] ?? 0
          const sisa = stok.get(p.id)?.stok ?? 0
          return (
            <li key={p.id} className={cn('flex items-center gap-space-sm rounded-md border bg-surface-container-lowest p-space-sm', q ? 'border-primary' : 'border-outline-variant/60')}>
              <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => ubah(p.id, 1)}>
                <span className="text-body-md font-semibold text-on-surface">{p.data.nama}</span>
                <span className="text-body-sm text-on-surface-variant">
                  {rupiah(p.data.harga)} / {p.data.satuan} · stok {angka(sisa)}
                  {q > sisa ? <b className="text-error"> · melebihi stok</b> : null}
                </span>
              </button>
              {q > 0 && (
                <>
                  <button type="button" aria-label={`Kurangi ${p.data.nama}`} onClick={() => ubah(p.id, -1)} className="flex size-11 items-center justify-center rounded-md border border-outline-variant">
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <span className="w-8 text-center text-body-lg font-bold tabular-nums">{q}</span>
                </>
              )}
              <button type="button" aria-label={`Tambah ${p.data.nama}`} onClick={() => ubah(p.id, 1)} className="flex size-11 items-center justify-center rounded-md bg-primary text-on-primary">
                <Plus aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>

      {items.length > 0 && (
        <GlassCard level={3} className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-40 flex flex-col gap-space-sm p-space-md lg:bottom-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-body-md text-on-surface-variant">
              <ShoppingCart aria-hidden="true" className="size-4" />
              {items.reduce((s, i) => s + i.qty, 0)} barang
            </span>
            <span className="text-headline-md font-bold tabular-nums text-on-surface">{rupiah(total)}</span>
          </div>
          <Field label="Uang tunai diterima" htmlFor="uang">
            <Input id="uang" numeric inputMode="numeric" value={uang} onChange={(e) => setUang(e.target.value)} placeholder="0" />
          </Field>
          <div className="flex gap-2">
            {[total, 50000, 100000].map((n, i) => (
              <button key={i} type="button" onClick={() => setUang(String(n))} className="h-10 flex-1 rounded-md border border-outline-variant text-body-sm font-semibold">
                {i === 0 ? 'Uang pas' : rupiah(n)}
              </button>
            ))}
          </div>
          {uang !== '' && <Baris label="Kembalian" nilai={kembali >= 0 ? rupiah(kembali) : 'Uang kurang'} tebal />}
          <ErrorBox text={err} />
          <Button size="lg" disabled={busy} onClick={() => void simpan()}>
            {busy ? 'Menyimpan…' : 'Simpan transaksi'}
          </Button>
        </GlassCard>
      )}
    </div>
  )
}

function Baris({ label, nilai, tebal }: { label: string; nilai: string; tebal?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-2 text-body-md', tebal && 'font-bold text-on-surface')}>
      <span>{label}</span>
      <span className="tabular-nums">{nilai}</span>
    </div>
  )
}

function StokTab({ data, stok, onUbah }: { data: { produk: Produk[]; stok: Stok[] }; stok: Map<string, { stok: number; opname: string | null; terima: number; jual: number }>; onUbah: () => Promise<void> }) {
  const app = useApp()
  const [lembar, setLembar] = useState<'terima' | 'opname' | 'produk' | 'soh' | null>(null)
  const aktif = data.produk.filter((p) => p.data.aktif)
  const riwayat = [...data.stok].sort((a, b) => b.createdAt - a.createdAt).slice(0, 15)
  return (
    <div className="flex flex-col gap-space-md">
      <div className="grid grid-cols-2 gap-2">
        {bolehStok(app.role) && (
          <Button variant="soft" onClick={() => setLembar('terima')}>
            <PackagePlus aria-hidden="true" />
            Terima barang
          </Button>
        )}
        {bolehStok(app.role) && (
          <Button variant="soft" onClick={() => setLembar('opname')}>
            Stock opname
          </Button>
        )}
        {bolehProduk(app.role) && (
          <Button variant="soft" className="col-span-2" onClick={() => setLembar('produk')}>
            <Pencil aria-hidden="true" />
            Kelola produk & harga
          </Button>
        )}
        {bolehProduk(app.role) && (
          <Button variant="soft" className="col-span-2" onClick={() => setLembar('soh')}>
            <FileUp aria-hidden="true" />
            Impor produk & stok dari BOS
          </Button>
        )}
      </div>
      <section aria-labelledby="stok-h" className="flex flex-col gap-space-sm">
        <SectionHeader
          id="stok-h"
          title="Stok sistem"
          action={
            <InfoPop judul="Stok sistem">
              <p>Stok = hasil opname terakhir + penerimaan − penjualan sesudahnya.</p>
              <p>Lakukan stock opname rutin agar stok sistem sesuai fisik.</p>
            </InfoPop>
          }
        />
        {!aktif.length && <p className="px-space-xs text-body-sm text-on-surface-variant">Belum ada produk aktif.</p>}
        <ul className="flex flex-col divide-y divide-outline-variant/50 rounded-md border border-outline-variant/60 bg-surface-container-lowest">
          {aktif.map((p) => {
            const s = stok.get(p.id)
            return (
              <li key={p.id} className="flex items-center gap-space-sm p-space-sm">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-md font-semibold text-on-surface">{p.data.nama}</span>
                  <span className="text-body-sm text-on-surface-variant">
                    {labelKategori(p.data.kategori)} · {rupiah(p.data.harga)} · {s?.opname ? `opname ${formatTanggalIso(s.opname)}` : 'belum opname'} · +{angka(s?.terima ?? 0)} / −{angka(s?.jual ?? 0)}
                  </span>
                </div>
                <span className={cn('text-headline-md font-bold tabular-nums', (s?.stok ?? 0) <= 0 ? 'text-error' : 'text-on-surface')}>{angka(s?.stok ?? 0)}</span>
                <span className="w-10 text-body-sm text-on-surface-variant">{p.data.satuan}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <section aria-labelledby="mutasi-h" className="flex flex-col gap-space-sm">
        <SectionHeader id="mutasi-h" title="Penerimaan & opname terakhir" />
        {!riwayat.length && <p className="px-space-xs text-body-sm text-on-surface-variant">Belum ada.</p>}
        <ul className="flex flex-col gap-2">
          {riwayat.map((r) => (
            <li key={r.id} className="rounded-md border border-outline-variant/60 bg-surface-container-lowest p-space-sm text-body-sm">
              <div className="flex items-center justify-between gap-2">
                <Pill tone={r.data.jenis === 'terima' ? 'success' : 'primary'}>{r.data.jenis === 'terima' ? 'Terima' : 'Opname'}</Pill>
                <span className="text-on-surface-variant">
                  {formatTanggalIso(r.tanggal)} {r.data.jam} · {r.data.petugas}
                </span>
              </div>
              <div className="mt-1 text-on-surface">{r.data.items.map((i) => `${i.nama} ${angka(i.qty)}`).join(', ')}</div>
              {(r.data.noDok || r.data.pemasok) && <div className="text-on-surface-variant">{[r.data.noDok && `No. ${r.data.noDok}`, r.data.pemasok].filter(Boolean).join(' · ')}</div>}
            </li>
          ))}
        </ul>
      </section>
      {lembar === 'produk' && <LembarProduk produk={data.produk} onTutup={() => setLembar(null)} onUbah={onUbah} />}
      {lembar === 'soh' && <LembarImporSoh produk={data.produk} onTutup={() => setLembar(null)} onUbah={onUbah} />}
      {(lembar === 'terima' || lembar === 'opname') && <LembarStok jenis={lembar} produk={aktif} stok={stok} onTutup={() => setLembar(null)} onUbah={onUbah} />}
    </div>
  )
}

function LembarStok({ jenis, produk, stok, onTutup, onUbah }: { jenis: 'terima' | 'opname'; produk: Produk[]; stok: Map<string, { stok: number }>; onTutup: () => void; onUbah: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const [qty, setQty] = useState<Record<string, string>>(() => (jenis === 'opname' ? Object.fromEntries(produk.map((p) => [p.id, String(Math.max(0, stok.get(p.id)?.stok ?? 0))])) : {}))
  const [noDok, setNoDok] = useState('')
  const [pemasok, setPemasok] = useState('')
  const [catatan, setCatatan] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function simpan() {
    setErr(null)
    const items: ItemNfr[] = []
    for (const p of produk) {
      const t = (qty[p.id] ?? '').trim()
      if (t === '') continue
      const n = parseAngka(t)
      if (n === null || n < 0) return setErr(`Jumlah ${p.data.nama} tidak valid.`)
      if (jenis === 'terima' && n === 0) continue
      items.push({ produkId: p.id, nama: p.data.nama, kategori: p.data.kategori, qty: n, harga: 0 })
    }
    if (!items.length) return setErr('Isi jumlah minimal satu barang.')
    if (jenis === 'terima' && !noDok.trim()) return setErr('No. DO / faktur wajib diisi.')
    if (jenis === 'opname' && !(await konfirmasi({ jenis: 'kirim', judul: 'Simpan stock opname?', pesan: 'Stok sistem barang yang diisi akan diganti dengan hasil hitung fisik ini.', ya: 'Ya, simpan' }))) return
    setBusy(true)
    const k = currentShift()
    try {
      await app.backend.saveCatatan<StokNfr>('nfr_stok', { id: genId(jenis === 'terima' ? 'trm' : 'opn'), tanggal: k.tanggal, shift: k.shift, data: { jenis, items, noDok: noDok.trim(), pemasok: pemasok.trim(), petugas: app.displayName, jam: jamKini(), catatan: catatan.trim() }, createdAt: Date.now(), updatedAt: Date.now(), createdBy: null })
      toast(jenis === 'terima' ? 'Penerimaan tersimpan' : 'Stock opname tersimpan')
      await onUbah()
      onTutup()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title={jenis === 'terima' ? 'Terima barang' : 'Stock opname NFR'}
      description={jenis === 'terima' ? 'Isi jumlah barang yang diterima sesuai DO/faktur.' : 'Isi hasil hitung fisik tiap barang. Kosongkan barang yang tidak dihitung.'}
      footer={
        <Button size="lg" className="flex-1" disabled={busy} onClick={() => void simpan()}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
      }
    >
      {jenis === 'terima' && (
        <>
          <Field label="No. DO / faktur" htmlFor="nodok">
            <Input id="nodok" value={noDok} onChange={(e) => setNoDok(e.target.value)} />
          </Field>
          <Field label="Pemasok" htmlFor="pemasok">
            <Input id="pemasok" value={pemasok} onChange={(e) => setPemasok(e.target.value)} placeholder="Mis. Pertamina Lubricants, agen LPG" />
          </Field>
        </>
      )}
      {produk.map((p) => (
        <Field key={p.id} label={`${p.data.nama} (${p.data.satuan})`} htmlFor={`q-${p.id}`} hint={jenis === 'opname' ? `Stok sistem ${angka(stok.get(p.id)?.stok ?? 0)}` : undefined}>
          <Input id={`q-${p.id}`} numeric inputMode="decimal" value={qty[p.id] ?? ''} onChange={(e) => setQty((x) => ({ ...x, [p.id]: e.target.value }))} placeholder="0" />
        </Field>
      ))}
      <Field label="Catatan" htmlFor="cat">
        <Textarea id="cat" value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} />
      </Field>
      <ErrorBox text={err} />
    </Sheet>
  )
}

const produkKosong = (): ProdukNfr => ({ nama: '', kategori: 'pelumas', kode: '', satuan: 'pcs', harga: 0, aktif: true })

function LembarProduk({ produk, onTutup, onUbah }: { produk: Produk[]; onTutup: () => void; onUbah: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const konfirmasi = useKonfirmasi()
  const [edit, setEdit] = useState<{ id: string | null; d: ProdukNfr; harga: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function simpan() {
    if (!edit) return
    setErr(null)
    const harga = parseAngka(edit.harga)
    if (!edit.d.nama.trim()) return setErr('Nama produk wajib diisi.')
    if (harga === null || harga < 0) return setErr('Harga tidak valid.')
    setBusy(true)
    const lama = produk.find((p) => p.id === edit.id)
    try {
      await app.backend.saveCatatan<ProdukNfr>('nfr_produk', { id: edit.id ?? genId('prd'), tanggal: lama?.tanggal ?? todayIso(), shift: 0, data: { ...edit.d, nama: edit.d.nama.trim(), kode: edit.d.kode.trim(), satuan: edit.d.satuan.trim() || 'pcs', harga }, createdAt: lama?.createdAt ?? Date.now(), updatedAt: Date.now(), createdBy: null })
      toast('Produk tersimpan')
      setEdit(null)
      await onUbah()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }
  async function hapus(p: Produk) {
    if (!(await konfirmasi({ jenis: 'hapus', judul: 'Hapus produk?', pesan: <>Produk <b>{p.data.nama}</b> dihapus dari daftar. Riwayat transaksi tetap tersimpan. Bila masih dijual nanti, lebih baik nonaktifkan saja.</> }))) return
    try {
      await app.backend.deleteCatatan('nfr_produk', p.id)
      await onUbah()
    } catch (e) {
      setErr(pesan(e))
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title={edit ? (edit.id ? 'Ubah produk' : 'Produk baru') : 'Produk & harga'}
      footer={
        edit ? (
          <>
            <Button variant="soft" size="lg" onClick={() => setEdit(null)}>
              Kembali
            </Button>
            <Button size="lg" className="flex-1" disabled={busy} onClick={() => void simpan()}>
              {busy ? 'Menyimpan…' : 'Simpan produk'}
            </Button>
          </>
        ) : (
          <Button size="lg" className="flex-1" onClick={() => setEdit({ id: null, d: produkKosong(), harga: '' })}>
            <Plus aria-hidden="true" />
            Tambah produk
          </Button>
        )
      }
    >
      {edit ? (
        <>
          <Field label="Nama produk" htmlFor="pn">
            <Input id="pn" value={edit.d.nama} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, nama: e.target.value } })} placeholder="Mis. Bright Gas 5,5 kg" />
          </Field>
          <Field label="Kategori">
            <div className="grid grid-cols-3 gap-2">
              {KATEGORI_NFR.map((k) => (
                <button key={k.key} type="button" onClick={() => setEdit({ ...edit, d: { ...edit.d, kategori: k.key } })} className={cn('h-12 rounded-md border text-body-md font-semibold', edit.d.kategori === k.key ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant')}>
                  {k.label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-space-sm">
            <Field label="Harga jual (Rp)" htmlFor="ph">
              <Input id="ph" numeric inputMode="numeric" value={edit.harga} onChange={(e) => setEdit({ ...edit, harga: e.target.value })} />
            </Field>
            <Field label="Satuan" htmlFor="ps">
              <Input id="ps" value={edit.d.satuan} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, satuan: e.target.value } })} placeholder="pcs, tabung, liter" />
            </Field>
          </div>
          <Field label="Kode barang di BOS (opsional)" htmlFor="pk">
            <Input id="pk" value={edit.d.kode} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, kode: e.target.value } })} />
          </Field>
          <label className="flex min-h-12 items-center gap-space-sm text-body-md">
            <input type="checkbox" className="size-5" checked={edit.d.aktif} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, aktif: e.target.checked } })} />
            Aktif dijual di kasir
          </label>
        </>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-variant/50">
          {!produk.length && <li className="py-2 text-body-sm text-on-surface-variant">Belum ada produk.</li>}
          {produk.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => setEdit({ id: p.id, d: { ...produkKosong(), ...p.data }, harga: String(p.data.harga) })}>
                <span className={cn('text-body-md font-semibold', !p.data.aktif && 'text-on-surface-variant line-through')}>{p.data.nama}</span>
                <span className="text-body-sm text-on-surface-variant">
                  {labelKategori(p.data.kategori)} · {p.data.harga ? `${rupiah(p.data.harga)} / ${p.data.satuan}` : 'harga jual belum diisi'}
                  {p.data.hpp ? ` · HPP ${rupiah(p.data.hpp)}` : ''}
                  {p.data.aktif ? '' : ' · nonaktif'}
                </span>
              </button>
              {['abh', 'pengawas'].includes(app.role) && (
                <button type="button" aria-label={`Hapus ${p.data.nama}`} onClick={() => void hapus(p)} className="flex size-11 items-center justify-center rounded-md text-error">
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorBox text={err} />
    </Sheet>
  )
}

function Riwayat({ onUbah }: { onUbah: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const [tgl, setTgl] = useState(currentShift().tanggal)
  const [trx, setTrx] = useState<Trx[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [batal, setBatal] = useState<Trx | null>(null)
  const [alasan, setAlasan] = useState('')
  const muat = useCallback(() => app.backend.listCatatan<TrxNfr>('nfr_trx', tgl, tgl).then(setTrx, (e) => setErr(pesan(e))), [app.backend, tgl])
  useEffect(() => {
    void muat()
  }, [muat])
  async function simpanBatal() {
    if (!batal || !alasan.trim()) return
    try {
      await app.backend.saveCatatan<TrxNfr>('nfr_trx', { ...batal, data: { ...batal.data, batal: { oleh: app.displayName, alasan: alasan.trim(), at: new Date().toISOString() } }, updatedAt: Date.now() })
      toast('Transaksi dibatalkan')
      setBatal(null)
      setAlasan('')
      await muat()
      await onUbah()
    } catch (e) {
      setErr(pesan(e))
    }
  }
  const sah = (trx ?? []).filter((t) => !t.data.batal)
  return (
    <div className="flex flex-col gap-space-md">
      <Field label="Tanggal operasional" htmlFor="tgl">
        <Input id="tgl" type="date" value={tgl} max={todayIso()} onChange={(e) => e.target.value && setTgl(e.target.value)} />
      </Field>
      <ErrorBox text={err} />
      {trx === null ? (
        <Loading />
      ) : (
        <>
          <GlassCard className="grid grid-cols-2 gap-space-sm p-space-md text-body-sm">
            {[1, 2, 3].map((s) => {
              const x = sah.filter((t) => t.shift === s)
              return (
                <div key={s} className="flex flex-col">
                  <span className="text-on-surface-variant">Shift {s} · {x.length} trx</span>
                  <b className="text-body-lg tabular-nums text-on-surface">{rupiah(x.reduce((a, t) => a + t.data.total, 0))}</b>
                </div>
              )
            })}
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Total hari ini</span>
              <b className="text-body-lg tabular-nums text-primary">{rupiah(sah.reduce((a, t) => a + t.data.total, 0))}</b>
            </div>
            {KATEGORI_NFR.map((k) => {
              const n = sah.flatMap((t) => t.data.items).filter((i) => i.kategori === k.key).reduce((a, i) => a + i.qty * i.harga, 0)
              return n ? (
                <span key={k.key} className="col-span-2 text-on-surface-variant">
                  {k.label}: <b className="text-on-surface">{rupiah(n)}</b>
                </span>
              ) : null
            })}
          </GlassCard>
          {!trx.length && <p className="px-space-xs text-body-sm text-on-surface-variant">Belum ada transaksi pada tanggal ini.</p>}
          <ul className="flex flex-col gap-2">
            {[...trx].reverse().map((t) => (
              <li key={t.id} className={cn('rounded-md border border-outline-variant/60 bg-surface-container-lowest p-space-sm text-body-sm', t.data.batal && 'opacity-60')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">
                    Shift {t.shift} · {t.data.jam} · {t.data.kasir}
                  </span>
                  <b className={cn('tabular-nums text-body-md', t.data.batal && 'line-through')}>{rupiah(t.data.total)}</b>
                </div>
                <div className="mt-1 text-on-surface">{t.data.items.map((i) => `${i.nama} × ${angka(i.qty)}`).join(', ')}</div>
                {t.data.batal ? (
                  <div className="mt-1 text-error">
                    Dibatalkan {t.data.batal.oleh}: {t.data.batal.alasan}
                  </div>
                ) : bolehBatal(app.role) ? (
                  <button type="button" onClick={() => setBatal(t)} className="mt-1 flex min-h-10 items-center gap-1 font-semibold text-error">
                    <Ban aria-hidden="true" className="size-4" />
                    Batalkan
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
      {batal && (
        <Sheet
          open
          onOpenChange={(o) => !o && setBatal(null)}
          title="Batalkan transaksi?"
          description={`${rupiah(batal.data.total)} · ${batal.data.items.map((i) => i.nama).join(', ')}. Stok barang dikembalikan.`}
          footer={
            <Button size="lg" className="flex-1" disabled={!alasan.trim()} onClick={() => void simpanBatal()}>
              Batalkan transaksi
            </Button>
          }
        >
          <Field label="Alasan pembatalan (wajib)" htmlFor="alasan">
            <Textarea id="alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} />
          </Field>
        </Sheet>
      )}
    </div>
  )
}

const kunciProduk = (kode: string, nama: string) => (kode ? `k:${kode.toUpperCase()}` : `n:${nama.trim().toUpperCase()}`)

/** Impor daftar barang + stok dari laporan Stock On Hand (SOH) BOS: tambah/perbarui produk, opsional jadi stock opname. */
function LembarImporSoh({ produk, onTutup, onUbah }: { produk: Produk[]; onTutup: () => void; onUbah: () => Promise<void> }) {
  const app = useApp()
  const toast = useToast()
  const [file, setFile] = useState('')
  const [baris, setBaris] = useState<BarisSoh[]>([])
  const [opname, setOpname] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const peta = useMemo(() => {
    const m = new Map<string, Produk>()
    for (const p of produk) {
      if (p.data.kode) m.set(kunciProduk(p.data.kode, ''), p)
      m.set(kunciProduk('', p.data.nama), p)
    }
    return m
  }, [produk])
  const cocok = (b: BarisSoh) => (b.kode ? peta.get(kunciProduk(b.kode, '')) : undefined) ?? peta.get(kunciProduk('', b.nama))
  const baru = baris.filter((b) => !cocok(b)).length
  const totalStok = baris.reduce((s, b) => s + b.stok, 0)
  const nilai = baris.reduce((s, b) => s + b.stok * b.hpp, 0)

  async function pilih(f: File | undefined) {
    if (!f) return
    setErr(null)
    try {
      const ls = await bacaFileTabel(f)
      const hasil = ls.map((l) => {
        try {
          return bacaSoh(l.baris)
        } catch {
          return []
        }
      }).find((x) => x.length)
      if (!hasil) throw new Error('Kolom "Item Name" dan "Stock" tidak ditemukan. Pastikan file adalah laporan Stock On Hand dari BOS.')
      setFile(f.name)
      setBaris(hasil)
    } catch (e) {
      setErr(pesan(e))
      setBaris([])
    }
  }

  async function simpan() {
    if (!baris.length) return
    setBusy(true)
    setErr(null)
    try {
      // Harga jual produk baru: ambil dari sales BOS 120 hari terakhir (nilai ÷ qty) bila ada.
      const d = new Date()
      d.setDate(d.getDate() - 120)
      const bos = await muatRentang<BosHari>(app.backend, 'nfr_bos', todayIso(d), todayIso())
      const hargaBos = new Map<string, number>()
      for (const h of [...bos].sort((a, b) => a.tanggal.localeCompare(b.tanggal))) for (const x of h.data.baris as BarisBos[]) if (x.qty > 0) hargaBos.set(kunciProduk(x.kode, x.nama), Math.round(x.nilai / x.qty))
      const items: ItemNfr[] = []
      for (const b of baris) {
        const lama = cocok(b)
        const harga = lama?.data.harga || hargaBos.get(kunciProduk(b.kode, '')) || hargaBos.get(kunciProduk('', b.nama)) || 0
        const kat = (lama?.data.kategori ?? tebakKategori(b.nama, b.kategoriFile)) as KategoriNfr
        const data: ProdukNfr = lama
          ? { ...lama.data, kode: lama.data.kode || b.kode, satuan: lama.data.satuan || b.satuan, hpp: b.hpp || lama.data.hpp, harga }
          : { nama: b.nama, kategori: kat, kode: b.kode, satuan: b.satuan, harga, aktif: b.stok > 0, hpp: b.hpp }
        const id = lama?.id ?? genId('prd')
        await app.backend.saveCatatan<ProdukNfr>('nfr_produk', { id, tanggal: lama?.tanggal ?? todayIso(), shift: 0, data, createdAt: lama?.createdAt ?? Date.now(), updatedAt: Date.now(), createdBy: null })
        items.push({ produkId: id, nama: data.nama, kategori: data.kategori, qty: Math.max(0, b.stok), harga: 0 })
      }
      if (opname) {
        const k = currentShift()
        await app.backend.saveCatatan<StokNfr>('nfr_stok', { id: genId('opn'), tanggal: k.tanggal, shift: k.shift, data: { jenis: 'opname', items, noDok: file, pemasok: 'BOS (Stock On Hand)', petugas: app.displayName, jam: jamKini(), catatan: `Impor SOH BOS: ${items.length} barang` }, createdAt: Date.now(), updatedAt: Date.now(), createdBy: null })
      }
      toast(`${baris.length} barang diimpor`)
      await onUbah()
      onTutup()
    } catch (e) {
      setErr(pesan(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onTutup()}
      title="Impor produk & stok dari BOS"
      footer={
        <Button size="lg" className="flex-1" disabled={busy || !baris.length} onClick={() => void simpan()}>
          {busy ? 'Mengimpor…' : baris.length ? `Impor ${baris.length} barang` : 'Pilih file dulu'}
        </Button>
      }
    >
      <Field label="File Stock On Hand (SOH) dari BOS" htmlFor="fsoh" hint="Excel .xlsx berisi kolom Item ID, Item Name, CategoryName, Stock, Base UOM, COGS/HPP.">
        <input id="fsoh" type="file" accept=".xlsx,.xlsm,.csv" onChange={(e) => void pilih(e.target.files?.[0])} className="block w-full text-body-md file:mr-3 file:h-11 file:rounded-md file:border-0 file:bg-primary file:px-4 file:font-semibold file:text-on-primary" />
      </Field>
      {baris.length > 0 && (
        <>
          <GlassCard className="grid grid-cols-2 gap-space-sm p-space-md text-body-sm">
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Barang terbaca</span>
              <b className="text-body-lg tabular-nums">{baris.length}</b>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Baru / diperbarui</span>
              <b className="text-body-lg tabular-nums">
                {baru} / {baris.length - baru}
              </b>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Total stok</span>
              <b className="text-body-lg tabular-nums">{angka(totalStok)}</b>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Nilai persediaan (HPP)</span>
              <b className="text-body-lg tabular-nums">{rupiah(nilai)}</b>
            </div>
          </GlassCard>
          <label className="flex min-h-12 items-start gap-space-sm text-body-md">
            <input type="checkbox" className="mt-1 size-5" checked={opname} onChange={(e) => setOpname(e.target.checked)} />
            <span>
              Jadikan stok file ini sebagai stock opname hari ini
              <span className="block text-body-sm text-on-surface-variant">Stok sistem diganti angka Stock dari BOS.</span>
            </span>
          </label>
          <p className="text-body-sm text-on-surface-variant">Produk baru dengan stok 0 disimpan nonaktif. Harga jual diambil dari data sales BOS bila ada; sisanya isi di Kelola produk & harga.</p>
          <ul className="flex max-h-72 flex-col divide-y divide-outline-variant/50 overflow-y-auto rounded-md border border-outline-variant/60">
            {baris.map((b, i) => (
              <li key={`${b.kode}-${i}`} className="flex items-center gap-2 px-space-sm py-1.5 text-body-sm">
                <span className="min-w-0 flex-1 truncate">{b.nama}</span>
                {!cocok(b) && <Pill tone="primary">baru</Pill>}
                <span className="w-12 text-right tabular-nums">{angka(b.stok)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <ErrorBox text={err} />
    </Sheet>
  )
}
