import type { useApp } from '@/lib/app-state'

const JABATAN: Record<string, string> = { pengawas: 'Pengawas', kashift: 'Kepala Shift', operator: 'Operator', security: 'Security', cs: 'Cleaning Service', admin: 'Admin / Cashier' }

/** Id pengguna ini sebagai PIC; mode lokal: personil pertama dengan jabatan sesuai peran uji (sama dengan backend lokal). */
export function idSaya(app: ReturnType<typeof useApp>): string | null {
  return app.session.user?.id ?? (app.settings.personil ?? []).find((p) => p.aktif && p.jabatan === JABATAN[app.role ?? ''])?.id ?? null
}
