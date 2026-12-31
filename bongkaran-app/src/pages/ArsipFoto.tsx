import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Download, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { Loading } from '@/components/bongkaran/load-state'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { IkonIlustrasi, type NamaIlustrasi } from '@/components/ui/ikon-ilustrasi'
import { InfoHalaman } from '@/components/ui/info-pop'
import { useApp } from '@/lib/app-state'
import type { FotoBulan, FotoRingkas } from '@/lib/backend'
import { formatBulanTahun, formatTanggalIso } from '@/lib/date'
import { ekspor } from '@/lib/ekspor'
import { cn } from '@/lib/utils'

/** Satu ZIP paling besar ±120 MB agar tetap aman dibuat di memori HP; lebih dari itu dipecah per bagian. */
const BATAS_ZIP = 120 * 1048576

const MODUL: Record<string, { label: string; ikon: NamaIlustrasi }> = {
  r_: { label: 'Pembongkaran MT', ikon: 'bongkar' },
  'daily-apar': { label: 'Inspeksi APAR & APAB', ikon: 'apar' },
  'daily-takar': { label: 'Uji Takaran', ikon: 'takaran' },
  'daily-qq': { label: 'Kualitas Harian', ikon: 'kualitas' },
  'daily-insiden': { label: 'Lapor Kejadian & Stop Penyaluran', ikon: 'kejadian' },
  'daily-stok': { label: 'Stok Awal Shift', ikon: 'stok' },
  'totalizer-': { label: 'Totalizer', ikon: 'totalizer' },
  'grounding-': { label: 'Pengukuran Grounding', ikon: 'grounding' },
  'ops-': { label: 'Operasional SPBU', ikon: 'perawatan' },
  'temuan-': { label: 'Temuan & PIC', ikon: 'kejadian' },
  'gts-': { label: 'Sampling Penyaluran Subsidi', ikon: 'patrol' },
  lainnya: { label: 'Lainnya', ikon: 'arsip' },
}

function infoModul(kunci: string) {
  if (MODUL[kunci]) return MODUL[kunci]
  const nama = kunci.replace(/^daily-/, '').replace(/-$/, '')
  return { label: nama ? nama.charAt(0).toUpperCase() + nama.slice(1) : 'Lainnya', ikon: 'arsip' as NamaIlustrasi }
}

const mb = (n: number) => `${(n / 1048576).toLocaleString('id-ID', { maximumFractionDigits: n < 10 * 1048576 ? 1 : 0 })} MB`
const angka = (n: number) => n.toLocaleString('id-ID')
/** Tanggal WIB (YYYY-MM-DD) dari timestamp ISO. */
const tanggalWib = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600000).toISOString().slice(0, 10)
const namaBulan = (bulan: string) => formatBulanTahun(new Date(`${bulan}T00:00:00`))
const aman = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Foto'

/** Pecah daftar foto (urut waktu) menjadi bagian-bagian ZIP ≤ batas. Satu foto melebihi batas tetap jadi satu bagian. */
function pecahBagian<T extends { ukuran: number }>(daftar: T[], batas = BATAS_ZIP): T[][] {
  const out: T[][] = []
  let kini: T[] = []
  let ukuran = 0
  for (const f of daftar) {
    if (kini.length && ukuran + f.ukuran > batas) {
      out.push(kini)
      kini = []
      ukuran = 0
    }
    kini.push(f)
    ukuran += f.ukuran
  }
  if (kini.length) out.push(kini)
  return out
}

// Animasi masuk berurutan; ditulis lengkap agar terbaca Tailwind.
const ENTRANCE = ['animate-entrance-2', 'animate-entrance-3', 'animate-entrance-4']

interface Bulan {
  bulan: string
  jumlah: number
  ukuran: number
  modul: FotoRingkas[]
  /** Foto bulan ini sudah melewati batas simpan: dihapus pada cut-off tanggal 5 berikutnya. */
  akanDihapus: boolean
}

/**
 * Report > Arsip Foto (ABH & pengawas): semua foto bukti yang masih tersimpan di server, per bulan
 * dan per modul. Unduh ZIP kapan saja; bulan yang melewati batas simpan ditandai karena akan
 * dihapus otomatis pada cut-off tanggal 5.
 */
export function ArsipFoto() {
  const app = useApp()
  const [ulang, setUlang] = useState(0)
  const [hasil, setHasil] = useState<{ kunci: string; data?: FotoRingkas[]; galat?: string } | null>(null)
  /** undefined = belum dipilih (buka bulan terbaru); null = semua ditutup. */
  const [buka, setBuka] = useState<string | null | undefined>(undefined)
  const [proses, setProses] = useState<string | null>(null)
  const [pesan, setPesan] = useState<{ kunci: string; teks: string; galat?: boolean } | null>(null)
  const supabase = app.backend.mode === 'supabase'
  const kunciMuat = `${app.spbuId ?? '-'}:${ulang}`

  useEffect(() => {
    if (!supabase) return
    let hidup = true
    app.backend.fotoRingkas().then(
      (d) => hidup && setHasil({ kunci: kunciMuat, data: d }),
      (e: unknown) => hidup && setHasil({ kunci: kunciMuat, galat: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      hidup = false
    }
  }, [app.backend, supabase, kunciMuat])

  const kini = hasil?.kunci === kunciMuat ? hasil : null
  const data = kini?.data ?? null
  const galat = kini?.galat ?? null
  const muat = () => setUlang((n) => n + 1)

  const bulan = useMemo<Bulan[]>(() => {
    if (!data?.length) return []
    const batas = tanggalWib(data[0].batas)
    const peta = new Map<string, Bulan>()
    for (const r of data) {
      const b = peta.get(r.bulan) ?? { bulan: r.bulan, jumlah: 0, ukuran: 0, modul: [], akanDihapus: r.bulan < batas }
      b.jumlah += r.jumlah
      b.ukuran += r.ukuran
      b.modul.push(r)
      peta.set(r.bulan, b)
    }
    const out = [...peta.values()].sort((a, b) => b.bulan.localeCompare(a.bulan))
    out.forEach((b) => b.modul.sort((x, y) => y.ukuran - x.ukuran))
    return out
  }, [data])

  if (!app.loaded) return <Loading />

  if (!supabase)
    return (
      <GlassCard level={1} className="p-space-md text-body-md text-on-surface-variant">
        Arsip foto tersedia saat aplikasi terhubung ke server. Pada mode lokal, foto tersimpan di perangkat ini.
      </GlassCard>
    )

  const bukaEfektif = buka === undefined || (buka !== null && !bulan.some((b) => b.bulan === buka)) ? (bulan[0]?.bulan ?? null) : buka
  const batasTampil = data?.length ? tanggalWib(data[0].batas) : null
  const total = bulan.reduce((n, b) => n + b.jumlah, 0)
  const totalUkuran = bulan.reduce((n, b) => n + b.ukuran, 0)
  const sibuk = !!proses

  const unduh = async (b: Bulan, modul: string | null) => {
    const kunci = `${b.bulan}|${modul ?? '*'}`
    setPesan(null)
    setProses(kunci)
    const kode = aman(app.spbu?.kode || app.spbu?.nama || 'SPBU')
    const namaModul = modul ? infoModul(modul).label : 'Semua'
    let berkas = 0
    let hilang = 0
    try {
      await ekspor(`Arsip foto ${namaBulan(b.bulan)}${modul ? ` · ${namaModul}` : ''}`, async (lapor) => {
        lapor(3, 'Mengambil daftar foto')
        const daftar: FotoBulan[] = await app.backend.fotoBulan(b.bulan, modul)
        if (!daftar.length) throw new Error('Tidak ada foto pada bulan ini.')
        lapor(6, 'Memuat modul ZIP')
        const { default: JSZip } = await import('jszip')
        const bagian = pecahBagian(daftar)
        let selesai = 0
        for (const [i, isi] of bagian.entries()) {
          const zip = new JSZip()
          const antre = [...isi]
          // Empat unduhan sekaligus.
          await Promise.all(
            Array.from({ length: 4 }, async () => {
              for (let f = antre.shift(); f; f = antre.shift()) {
                const blob = await app.backend.unduhFoto(f.path)
                const seg = f.path.split('/')
                const nama = seg.slice(1).join('_') || seg[0]
                if (blob) zip.file(`${infoModul(f.modul).label}/${tanggalWib(f.dibuat)}/${nama}`, blob)
                else hilang++
                selesai++
                lapor(8 + (82 * selesai) / daftar.length, `Mengunduh foto ${angka(selesai)}/${angka(daftar.length)}${bagian.length > 1 ? ` · bagian ${i + 1}/${bagian.length}` : ''}`)
              }
            }),
          )
          if (!Object.keys(zip.files).length) continue
          lapor(90, bagian.length > 1 ? `Menyusun ZIP bagian ${i + 1}/${bagian.length}` : 'Menyusun file ZIP')
          const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `Arsip_Foto_${kode}_${b.bulan.slice(0, 7)}_${aman(namaModul)}${bagian.length > 1 ? `_bagian-${i + 1}-dari-${bagian.length}` : ''}.zip`
          document.body.appendChild(a)
          a.click()
          a.remove()
          setTimeout(() => URL.revokeObjectURL(url), 10000)
          berkas++
          // Beri jeda antar-file agar browser tidak menggabungkan/menolak unduhan beruntun.
          if (i < bagian.length - 1) await new Promise((r) => setTimeout(r, 800))
        }
        if (!berkas) throw new Error('Semua foto bulan ini sudah tidak ada di server.')
      })
      const teks = [berkas > 1 ? `${berkas} file ZIP diunduh (dipecah agar tidak terlalu besar).` : 'File ZIP diunduh.', hilang ? `${angka(hilang)} foto sudah tidak ada di server dan tidak ikut diarsipkan.` : ''].filter(Boolean).join(' ')
      setPesan({ kunci, teks })
    } catch (e) {
      setPesan({ kunci, teks: `Gagal membuat arsip: ${e instanceof Error ? e.message : String(e)}`, galat: true })
    } finally {
      setProses(null)
    }
  }

  const Pesan = ({ kunci }: { kunci: string }) =>
    pesan?.kunci === kunci ? (
      <span role="status" className={cn('text-body-sm', pesan.galat ? 'text-error' : 'text-on-surface-variant')}>
        {pesan.teks}
      </span>
    ) : null

  return (
    <div className="flex flex-col gap-space-md">
      <InfoHalaman judul="Arsip Foto">
        <p>Semua foto bukti yang masih tersimpan di server, dikelompokkan per bulan dan per modul. Unduh sebagai ZIP kapan saja.</p>
        <p>Foto yang lebih lama dari masa simpan (Pengaturan) dihapus otomatis pada cut-off tanggal 5 pukul 01.00 WIB. Data laporan tetap tersimpan, hanya fotonya yang dihapus.</p>
        <p>Foto WBS dan petty cash tidak termasuk arsip ini.</p>
      </InfoHalaman>

      <GlassCard level={2} className="animate-entrance-1 flex items-center gap-space-sm p-space-md">
        <IkonIlustrasi nama="arsip" className="size-16" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-md font-bold text-on-surface">{data ? `${angka(total)} foto · ${mb(totalUkuran)}` : 'Memuat arsip…'}</span>
          <span className="text-body-sm text-on-surface-variant">
            {batasTampil ? `Foto sebelum ${formatTanggalIso(batasTampil)} dihapus otomatis pada cut-off tanggal 5.` : 'Foto bukti per bulan & per modul.'}
          </span>
        </div>
        <Button variant="ghost" size="icon" aria-label="Muat ulang arsip" disabled={sibuk || (!data && !galat)} onClick={() => muat()}>
          <RefreshCw aria-hidden="true" />
        </Button>
      </GlassCard>

      {galat && (
        <GlassCard level={1} className="flex flex-col gap-space-sm p-space-md">
          <span className="text-body-md text-error">Gagal memuat arsip: {galat}</span>
          <Button variant="soft" size="pill" className="self-start" onClick={() => muat()}>
            <RefreshCw aria-hidden="true" />
            Coba lagi
          </Button>
        </GlassCard>
      )}

      {!data && !galat && <Loading label="Memuat arsip foto…" />}

      {data && !bulan.length && (
        <GlassCard level={1} className="p-space-md text-body-md text-on-surface-variant">
          Belum ada foto bukti tersimpan untuk SPBU ini.
        </GlassCard>
      )}

      {bulan.map((b, idx) => {
        const terbuka = bukaEfektif === b.bulan
        const kunciSemua = `${b.bulan}|*`
        return (
          <GlassCard key={b.bulan} level={2} className={cn('overflow-hidden', ENTRANCE[idx])}>
            <button
              type="button"
              className="flex min-h-16 w-full items-center gap-space-sm px-space-md py-space-sm text-left active:bg-surface-container-low"
              aria-expanded={terbuka}
              onClick={() => setBuka(terbuka ? null : b.bulan)}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-md font-bold text-on-surface">{namaBulan(b.bulan)}</span>
                <span className="text-body-sm text-on-surface-variant">
                  {angka(b.jumlah)} foto · {mb(b.ukuran)} · {b.modul.length} modul
                </span>
              </span>
              {b.akanDihapus && (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-error-container px-2 py-1 text-body-sm font-semibold text-on-error-container">
                  <TriangleAlert aria-hidden="true" className="size-4" />
                  Akan dihapus
                </span>
              )}
              <ChevronDown aria-hidden="true" className={cn('size-5 shrink-0 text-on-surface-variant transition-transform', terbuka && 'rotate-180')} />
            </button>

            {terbuka && (
              <div className="flex flex-col border-t border-outline-variant/40">
                {b.akanDihapus && (
                  <p className="bg-error-container/60 px-space-md py-space-sm text-body-sm text-on-error-container">
                    Foto bulan ini melewati masa simpan dan akan dihapus pada cut-off tanggal 5. Unduh arsipnya bila masih diperlukan.
                  </p>
                )}
                <ul className="flex flex-col divide-y divide-outline-variant/40">
                  {b.modul.map((m) => {
                    const info = infoModul(m.modul)
                    const kunci = `${b.bulan}|${m.modul}`
                    const jalan = proses === kunci
                    return (
                      <li key={m.modul} className="flex flex-col gap-1 px-space-md py-space-sm">
                        <div className="flex items-center gap-space-sm">
                          <IkonIlustrasi nama={info.ikon} className="size-11" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="text-body-md font-semibold text-on-surface">{info.label}</span>
                            <span className="text-body-sm text-on-surface-variant">
                              {angka(m.jumlah)} foto · {mb(m.ukuran)}
                              {m.ukuran > BATAS_ZIP ? ` · ${Math.ceil(m.ukuran / BATAS_ZIP)}+ file ZIP` : ''}
                            </span>
                          </span>
                          <Button variant="soft" size="sm" disabled={sibuk} aria-label={`Unduh ZIP ${info.label} ${namaBulan(b.bulan)}`} onClick={() => void unduh(b, m.modul)}>
                            {jalan ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
                            ZIP
                          </Button>
                        </div>
                        <Pesan kunci={kunci} />
                      </li>
                    )
                  })}
                </ul>
                <div className="flex flex-col gap-1 border-t border-outline-variant/40 px-space-md py-space-sm">
                  <Button variant={b.akanDihapus ? 'danger' : 'primary'} size="pill" className="self-start" disabled={sibuk} onClick={() => void unduh(b, null)}>
                    {proses === kunciSemua ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
                    Unduh semua {namaBulan(b.bulan)}
                  </Button>
                  {b.ukuran > BATAS_ZIP && <span className="text-body-sm text-on-surface-variant">Ukuran besar: ZIP dipecah menjadi beberapa file (±120 MB per file). Izinkan unduhan beberapa file bila browser bertanya.</span>}
                  <Pesan kunci={kunciSemua} />
                </div>
              </div>
            )}
          </GlassCard>
        )
      })}
    </div>
  )
}
