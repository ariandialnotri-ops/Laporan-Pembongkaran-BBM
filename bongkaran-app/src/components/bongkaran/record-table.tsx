import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { GlassCard } from '@/components/ui/glass-card'
import { TandaRevisi } from '@/components/ui/tanda-revisi'
import { cn } from '@/lib/utils'

/** Sorotan baris: oranye = perlu perhatian (mis. SO/LO belum terbit), biru = data yang baru dikirim. */
export const BARIS_ORANYE = 'bg-orange-50 shadow-[inset_4px_0_0_#f97316]'
export const BARIS_BARU = 'bg-primary-fixed/50 shadow-[inset_4px_0_0_var(--primary)]'

export type Col<T> = {
  header: string
  cell: (row: T) => ReactNode
  /** Isi pengganti di kartu HP (mis. teks polos untuk judul). */
  mobileCell?: (row: T) => ReactNode
  align?: 'right'
  /** Peran di kartu HP: judul, baris keterangan, lencana kanan, atau disembunyikan. */
  mobile?: 'title' | 'sub' | 'badge' | 'hide'
  /** false: hanya untuk kartu HP (mis. gabungan beberapa kolom). */
  desktop?: boolean
  className?: string
  /** Kolom data utama: diberi latar sorot di judul & sel (mis. Transport Loss, Discharge Loss). */
  sorot?: boolean
}

const SOROT_TH = 'bg-amber-100 text-amber-950'
const SOROT_TD = 'bg-amber-50 font-bold'

/**
 * Arsip dalam bentuk tabel rekap (layar lebar) atau kartu (HP), dari definisi kolom yang sama.
 * Judul dan jumlah baris tampil di atas, seperti lembar rekap transaksi.
 */
export function RecordTable<T>({
  title,
  rows,
  total,
  cols,
  rowKey,
  to,
  onRow,
  empty,
  rowClass,
  revisi = (row) => row,
  tabelDiHp = false,
}: {
  title: string
  rows: T[]
  /** Jumlah sebelum disaring, untuk "n dari total". */
  total: number
  cols: Col<T>[]
  rowKey: (row: T) => string
  to?: (row: T) => string
  /** Klik baris membuka pop up (mis. ubah data) alih-alih pindah halaman. */
  onRow?: (row: T) => void
  empty: string
  /** Sorotan per baris, mis. oranye untuk SO/LO belum terbit atau biru untuk data yang baru dikirim. */
  rowClass?: (row: T) => string | undefined
  /** Objek yang membawa tanda revisi developer (bawaan: baris itu sendiri; lihat `revisiDari`). */
  revisi?: (row: T) => unknown
  /** Tampilkan tabel (geser ke samping) juga di HP, bukan kartu. */
  tabelDiHp?: boolean
}) {
  const navigate = useNavigate()
  const idTabel = `tabel-${title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}`
  const titleCols = cols.filter((c) => c.mobile === 'title')
  const subCols = cols.filter((c) => c.mobile === 'sub')
  const badgeCol = cols.find((c) => c.mobile === 'badge')
  const tableCols = cols.filter((c) => c.desktop !== false)

  return (
    <GlassCard level={1} className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-space-sm border-b border-outline-variant/50 px-space-md py-space-sm">
        <h2 className={tabelDiHp ? 'text-body-lg font-bold text-on-surface' : 'text-body-md font-bold uppercase tracking-wide text-on-surface'}>{title}</h2>
        <span className="tabular rounded-full border border-primary/30 bg-primary-fixed/60 px-3 py-0.5 text-body-sm font-semibold text-primary">
          {rows.length} dari {total}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="p-space-md text-center text-body-sm text-on-surface-variant">{empty}</p>
      ) : (
        <>
          {/* HP */}
          <ul className={cn('divide-y divide-outline-variant/40 md:hidden', tabelDiHp && 'hidden')}>
            {rows.map((row) => {
              const body = (
                <div className="flex items-center gap-space-sm px-space-sm py-space-sm">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-body-md font-semibold text-on-surface">
                      {titleCols.map((c, i) => (
                        <span key={c.header}>
                          {i > 0 && ', '}
                          {(c.mobileCell ?? c.cell)(row)}
                        </span>
                      ))}
                    </span>
                    {subCols.map((c) => (
                      <span key={c.header} className="tabular truncate text-body-sm text-on-surface-variant">
                        <span className="sr-only">{c.header}: </span>
                        {c.cell(row)}
                      </span>
                    ))}
                    <TandaRevisi dari={revisi(row)} ringkas className="self-start" />
                  </div>
                  {badgeCol && <span className="shrink-0">{badgeCol.cell(row)}</span>}
                  {(to || onRow) && <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />}
                </div>
              )
              return (
                <li key={rowKey(row)} className={rowClass?.(row)}>
                  {to ? (
                    <Link to={to(row)}>{body}</Link>
                  ) : onRow ? (
                    <button type="button" onClick={() => onRow(row)} className="w-full text-left">
                      {body}
                    </button>
                  ) : (
                    body
                  )}
                </li>
              )
            })}
          </ul>

          {/* Layar lebar */}
          {tabelDiHp ? (
            <WadahGeser id={idTabel}>
  <table className="w-full text-left text-body-sm">
                <thead className={tabelDiHp ? '' : 'bg-surface-container-low/70'}>
                  <tr className={tabelDiHp ? 'text-body-sm font-bold text-on-surface' : 'text-tag uppercase text-on-surface-variant'}>
                    {tableCols.map((c) => (
                      <th key={c.header} scope="col" className={cn('whitespace-nowrap px-space-sm py-space-sm font-semibold first:pl-space-md', c.align === 'right' && 'text-right', c.sorot && SOROT_TH)}>
                        {c.header}
                      </th>
                    ))}
                    {(to || onRow) && (
                      <th scope="col" className="px-space-md py-space-sm text-right font-semibold">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {rows.map((row) => (
                    <tr
                      key={rowKey(row)}
                      onClick={to ? () => navigate(to(row)) : onRow ? () => onRow(row) : undefined}
                      className={cn((to || onRow) && 'cursor-pointer transition-colors hover:bg-primary-fixed/30', rowClass?.(row))}
                    >
                      {tableCols.map((c, i) => (
                        <td key={c.header} className={cn('px-space-sm py-space-sm text-on-surface first:pl-space-md', c.align === 'right' && 'tabular text-right', c.sorot && SOROT_TD, c.className)}>
                          {c.cell(row)}
                          {i === 0 && <TandaRevisi dari={revisi(row)} ringkas className="mt-1 flex w-max" />}
                        </td>
                      ))}
                      {to && (
                        <td className="px-space-md py-space-sm text-right">
                          <Link
                            to={to(row)}
                            aria-label="Buka"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex size-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-lowest hover:text-primary"
                          >
                            <ChevronRight aria-hidden="true" className="size-5" />
                          </Link>
                        </td>
                      )}
                      {!to && onRow && (
                        <td className="px-space-md py-space-sm text-right">
                          <button
                            type="button"
                            aria-label="Ubah"
                            onClick={(e) => {
                              e.stopPropagation()
                              onRow(row)
                            }}
                            className="inline-flex size-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-lowest hover:text-primary"
                          >
                            <ChevronRight aria-hidden="true" className="size-5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </WadahGeser>
          ) : (
            <div className="hidden overflow-x-auto md:block">
  <table className="w-full text-left text-body-sm">
                <thead className={tabelDiHp ? '' : 'bg-surface-container-low/70'}>
                  <tr className={tabelDiHp ? 'text-body-sm font-bold text-on-surface' : 'text-tag uppercase text-on-surface-variant'}>
                    {tableCols.map((c) => (
                      <th key={c.header} scope="col" className={cn('whitespace-nowrap px-space-sm py-space-sm font-semibold first:pl-space-md', c.align === 'right' && 'text-right', c.sorot && SOROT_TH)}>
                        {c.header}
                      </th>
                    ))}
                    {(to || onRow) && (
                      <th scope="col" className="px-space-md py-space-sm text-right font-semibold">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {rows.map((row) => (
                    <tr
                      key={rowKey(row)}
                      onClick={to ? () => navigate(to(row)) : onRow ? () => onRow(row) : undefined}
                      className={cn((to || onRow) && 'cursor-pointer transition-colors hover:bg-primary-fixed/30', rowClass?.(row))}
                    >
                      {tableCols.map((c, i) => (
                        <td key={c.header} className={cn('px-space-sm py-space-sm text-on-surface first:pl-space-md', c.align === 'right' && 'tabular text-right', c.sorot && SOROT_TD, c.className)}>
                          {c.cell(row)}
                          {i === 0 && <TandaRevisi dari={revisi(row)} ringkas className="mt-1 flex w-max" />}
                        </td>
                      ))}
                      {to && (
                        <td className="px-space-md py-space-sm text-right">
                          <Link
                            to={to(row)}
                            aria-label="Buka"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex size-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-lowest hover:text-primary"
                          >
                            <ChevronRight aria-hidden="true" className="size-5" />
                          </Link>
                        </td>
                      )}
                      {!to && onRow && (
                        <td className="px-space-md py-space-sm text-right">
                          <button
                            type="button"
                            aria-label="Ubah"
                            onClick={(e) => {
                              e.stopPropagation()
                              onRow(row)
                            }}
                            className="inline-flex size-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-lowest hover:text-primary"
                          >
                            <ChevronRight aria-hidden="true" className="size-5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </GlassCard>
  )
}

/** Chip produk seperti kolom BBM pada lembar rekap. */
export function ProdukChip({ produk }: { produk: string }) {
  return <span className="whitespace-nowrap rounded-sm bg-surface-container-lowest px-2 py-1 text-body-sm font-semibold text-on-surface shadow-sm">{produk || '-'}</span>
}

/**
 * Wadah tabel yang bisa digeser ke samping, dengan slider tebal di bawahnya: posisi & lebar pegangan
 * mengikuti posisi tabel, bisa diseret atau diketuk untuk melompat. Slider hanya tampil bila tabel
 * lebih lebar dari layar.
 */
function WadahGeser({ id, children }: { id: string; children: ReactNode }) {
  const wadah = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const geser = useRef<{ x: number; awal: number } | null>(null)
  const [ukur, setUkur] = useState({ lebar: 1, posisi: 0, perlu: false })

  useEffect(() => {
    const el = wadah.current
    if (!el) return
    const hitung = () => {
      const maks = Math.max(1, el.scrollWidth - el.clientWidth)
      setUkur({ lebar: el.clientWidth / Math.max(1, el.scrollWidth), posisi: el.scrollLeft / maks, perlu: el.scrollWidth > el.clientWidth + 2 })
    }
    el.addEventListener('scroll', hitung, { passive: true })
    // ResizeObserver juga langsung memanggil hitung sekali saat mulai diamati.
    const ro = new ResizeObserver(hitung)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', hitung)
      ro.disconnect()
    }
  }, [])

  const lebarPersen = Math.max(18, ukur.lebar * 100)
  const kiriPersen = (100 - lebarPersen) * ukur.posisi

  const lompat = (clientX: number) => {
    const el = wadah.current
    const t = track.current
    if (!el || !t) return
    const r = t.getBoundingClientRect()
    const rasio = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    el.scrollLeft = rasio * (el.scrollWidth - el.clientWidth)
  }

  return (
    <>
      <div ref={wadah} id={id} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {ukur.perlu && (
        <div className="px-space-md pb-space-md pt-space-xs">
          <div
            ref={track}
            role="scrollbar"
            aria-controls={id}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(ukur.posisi * 100)}
            aria-label="Geser tabel"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') wadah.current?.scrollBy({ left: 120, behavior: 'smooth' })
              if (e.key === 'ArrowLeft') wadah.current?.scrollBy({ left: -120, behavior: 'smooth' })
            }}
            onPointerDown={(e) => {
              const el = wadah.current
              if (!el) return
              e.currentTarget.setPointerCapture(e.pointerId)
              const r = e.currentTarget.getBoundingClientRect()
              const kiri = r.left + (r.width * kiriPersen) / 100
              const diPegangan = e.clientX >= kiri && e.clientX <= kiri + (r.width * lebarPersen) / 100
              if (!diPegangan) lompat(e.clientX)
              geser.current = { x: e.clientX, awal: el.scrollLeft }
            }}
            onPointerMove={(e) => {
              const el = wadah.current
              const t = track.current
              if (!geser.current || !el || !t) return
              const ruang = t.getBoundingClientRect().width * (1 - lebarPersen / 100)
              el.scrollLeft = geser.current.awal + ((e.clientX - geser.current.x) / Math.max(1, ruang)) * (el.scrollWidth - el.clientWidth)
            }}
            onPointerUp={() => (geser.current = null)}
            onPointerCancel={() => (geser.current = null)}
            className="relative h-3.5 cursor-pointer touch-none rounded-full bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span aria-hidden="true" className="absolute inset-y-0 rounded-full bg-on-surface/85" style={{ left: `${kiriPersen}%`, width: `${lebarPersen}%` }} />
          </div>
        </div>
      )}
    </>
  )
}
