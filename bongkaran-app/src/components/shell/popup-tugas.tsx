import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, ChevronRight, Inbox as InboxIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useApp } from '@/lib/app-state'
import { todayIso } from '@/lib/date'
import { useInbox, type ItemInbox } from '@/lib/use-inbox'
import { cn } from '@/lib/utils'

const kunci = (uid: string, spbu: string | null) => `floq-popup-tugas:${uid}:${spbu ?? '-'}:${todayIso()}`
const sudahTampil = (k: string) => {
  try {
    return sessionStorage.getItem(k) === '1'
  } catch {
    return false
  }
}
const tandai = (k: string) => {
  try {
    sessionStorage.setItem(k, '1')
  } catch {
    /* penyimpanan sesi tidak tersedia: pop up bisa muncul lagi saat dimuat ulang */
  }
}

/**
 * Pop up saat user masuk/membuka aplikasi: daftar pekerjaan yang belum diisi sesuai perannya (sama dengan
 * Inbox: stok awal, kualitas, totalizer, pasca penerimaan, APAR, petty cash, dll.). Muncul sekali per sesi
 * per hari per SPBU; isi daftar dibekukan saat pop up dibuka.
 */
export function PopupTugas() {
  const app = useApp()
  const items = useInbox()
  const [daftar, setDaftar] = useState<ItemInbox[] | null>(null)
  const latest = useRef(items)
  useEffect(() => {
    latest.current = items
  })
  const uid = app.session.user?.id ?? 'lokal'
  const k = kunci(uid, app.spbuId)
  const siap = app.status === 'ready' && app.loaded && app.spbuSiap

  useEffect(() => {
    if (!siap || sudahTampil(k)) return
    // Tunggu sebentar agar data modul (ops, petty, dll.) selesai dimuat sebelum daftar dihitung.
    const t = setTimeout(() => {
      tandai(k)
      const tugas = latest.current.filter((x) => x.jenis === 'tugas' || x.tingkat === 'lewat')
      if (tugas.length) setDaftar(tugas)
    }, 2500)
    return () => clearTimeout(t)
  }, [siap, k])

  const tutup = () => setDaftar(null)
  if (!daftar) return null
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && tutup()}
      title={`${daftar.length} pekerjaan belum diisi`}
      description="Ketuk salah satu untuk langsung mengisi."
      footer={
        <>
          <button type="button" onClick={tutup} className={cn(buttonVariants({ variant: 'glass', size: 'lg' }), 'flex-1')}>
            Nanti
          </button>
          <Link to="/inbox" onClick={tutup} className={cn(buttonVariants({ size: 'lg' }), 'flex-1')}>
            <InboxIcon aria-hidden="true" />
            Buka Inbox
          </Link>
        </>
      }
    >
      <ul className="flex flex-col gap-space-xs">
        {daftar.map((x) => (
          <li key={x.id}>
            <Link
              to={x.to}
              onClick={tutup}
              className={cn(
                'flex min-h-14 items-center gap-space-sm rounded-md border px-space-sm py-space-xs active:scale-[0.99]',
                x.tingkat === 'lewat' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50',
              )}
            >
              <BellRing aria-hidden="true" className={cn('size-5 shrink-0', x.tingkat === 'lewat' ? 'text-red-700' : 'text-amber-700')} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-md font-semibold text-on-surface">{x.judul}</span>
                <span className="line-clamp-2 text-body-sm text-on-surface-variant">
                  {x.grup} · {x.detail}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
