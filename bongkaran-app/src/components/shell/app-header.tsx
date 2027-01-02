import { Link, useLocation } from 'react-router-dom'
import { ChevronLeft, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useApp } from '@/lib/app-state'
import { roleLabel } from '@/lib/roles'
import { titleFor } from '@/lib/nav'
import { useKembali } from './kembali'
import { PemilihSpbu } from './pemilih-spbu'
import { useSidebar } from './sidebar-ctx'
import { cn } from '@/lib/utils'

export function AppHeader() {
  const { pathname } = useLocation()
  const app = useApp()
  const kembali = useKembali()
  const sidebar = useSidebar()
  if (pathname === '/') return <HeaderBeranda />

  return (
    <header data-glass-bar className={cn('fixed inset-x-0 top-0 z-40 transition-[left] duration-300 motion-reduce:transition-none', !sidebar.tertutup && 'lg:left-72', 'print:hidden bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl')}>
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-space-sm px-margin">
        <div className="flex min-w-0 items-center gap-space-sm">
          {/* Menu: HP = buka laci sidebar; layar lebar = sembunyikan/tampilkan sidebar. */}
          <button
            type="button"
            onClick={sidebar.toggle}
            aria-label={sidebar.tertutup ? 'Buka menu' : 'Menu'}
            aria-expanded={sidebar.laci}
            className="glass-1 flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface transition-transform duration-200 active:scale-95"
          >
            <Menu aria-hidden="true" className="size-5 lg:hidden" />
            {sidebar.tertutup ? <PanelLeftOpen aria-hidden="true" className="hidden size-5 lg:block" /> : <PanelLeftClose aria-hidden="true" className="hidden size-5 lg:block" />}
          </button>
          {/* Panah kembali hanya di sub menu; menu utama (Dashboard, Operation, ..., Profil) tanpa panah. */}
          {kembali && (
            <button
              type="button"
              aria-label="Kembali"
              onClick={kembali}
              className="glass-1 flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface transition-transform duration-200 active:scale-95"
            >
              <ChevronLeft aria-hidden="true" className="size-6" />
            </button>
          )}
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-[19px] font-bold leading-6 text-on-surface">{titleFor(pathname, app.role)}</h1>
            <PemilihSpbu />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-space-sm">
          {/* Tempat tombol "?" halaman (InfoHalaman). */}
          <span id="bantuan-halaman" className="contents" />
          {/* Di sub menu HP profil ada di laci menu, supaya judul tidak terpotong. */}
          <Link to="/profil" className={cn('kobalt size-11 items-center justify-center rounded-full transition-transform duration-200 active:scale-95', kembali ? 'hidden sm:flex' : 'flex')}>
            <span aria-hidden="true" className="tabular text-body-sm font-bold text-on-primary">
              {app.initials}
            </span>
            <span className="sr-only">Buka profil {app.displayName}</span>
          </Link>
        </div>
      </div>
    </header>
  )
}

/** Header Dashboard: tombol menu di kiri; nama, jabatan & SPBU, dan inisial profil di kanan. */
function HeaderBeranda() {
  const app = useApp()
  const sidebar = useSidebar()
  const nama = app.settings.namaSpbu || app.spbu?.nama || 'SPBU'
  return (
    <header data-glass-bar className={cn('fixed inset-x-0 top-0 z-40 bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl transition-[left] duration-300 motion-reduce:transition-none print:hidden', !sidebar.tertutup && 'lg:left-72')}>
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-space-sm px-margin">
        <button type="button" onClick={sidebar.toggle} aria-label={sidebar.tertutup ? 'Buka menu' : 'Menu'} aria-expanded={sidebar.laci} className="glass-1 flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface transition-transform duration-200 active:scale-95">
          <Menu aria-hidden="true" className="size-5 lg:hidden" />
          {sidebar.tertutup ? <PanelLeftOpen aria-hidden="true" className="hidden size-5 lg:block" /> : <PanelLeftClose aria-hidden="true" className="hidden size-5 lg:block" />}
        </button>
        <Link to="/profil" aria-label={`Profil ${app.displayName}, ${roleLabel(app.role)}, ${nama}`} className="flex min-w-0 items-center gap-space-sm rounded-full transition-transform duration-200 active:scale-[0.98]">
          <span className="flex min-w-0 flex-col items-end text-right">
            <span className="max-w-full truncate text-body-lg font-bold leading-tight text-on-surface">{app.displayName}</span>
            <span className="max-w-full truncate text-xs text-on-surface-variant">
              {roleLabel(app.role)} · {nama}
            </span>
          </span>
          <span aria-hidden="true" className="kobalt tabular flex size-11 shrink-0 items-center justify-center rounded-full text-body-md font-bold text-on-primary">
            {app.initials}
          </span>
        </Link>
      </div>
    </header>
  )
}
