/**
 * Status Berita Acara bongkaran berdasarkan persetujuan: kepala shift selesai -> Pengawas verifikasi (submit)
 * -> ABH setujui (submit) -> Closed. Pengawas/ABH dapat mengembalikan BA ke kepala shift dengan alasan.
 */
import type { Pill } from '@/components/ui/pill'
import type { ComponentProps } from 'react'
import type { KembaliBa, ReportSummary, SignerKey } from '@/lib/sop'

export type StatusBa = 'berjalan' | 'dikembalikan' | 'menunggu-pengawas' | 'menunggu-abh' | 'closed'
type Tone = NonNullable<ComponentProps<typeof Pill>['tone']>

type Ringkas = Pick<ReportSummary, 'status' | 'ttdKurang' | 'persetujuan'>

export function statusBa(r: Ringkas): StatusBa {
  if (r.status === 'draft') return r.persetujuan?.kembali ? 'dikembalikan' : 'berjalan'
  const kurang = r.ttdKurang ?? ['pengawas', 'abh']
  if (kurang.includes('pengawas')) return 'menunggu-pengawas'
  if (kurang.includes('abh')) return 'menunggu-abh'
  return 'closed'
}

export function labelStatusBa(r: Ringkas): string {
  const anomali = r.status === 'anomali'
  switch (statusBa(r)) {
    case 'berjalan':
      return 'Berjalan'
    case 'dikembalikan':
      return 'Dikembalikan · Perlu revisi'
    case 'menunggu-pengawas':
      return anomali ? 'Selesai (Anomali) · Menunggu Pengawas' : 'Selesai · Menunggu Pengawas'
    case 'menunggu-abh':
      return 'Diverifikasi Pengawas · Menunggu ABH'
    case 'closed':
      return anomali ? 'Closed (Anomali)' : 'Closed'
  }
}

export const TONE_STATUS_BA: Record<StatusBa, Tone> = {
  berjalan: 'neutral',
  dikembalikan: 'error',
  'menunggu-pengawas': 'cyan',
  'menunggu-abh': 'info',
  closed: 'success',
}

/** Slot tanda tangan yang menunggu peran ini (urut: pengawas dulu, lalu ABH). */
export function giliranPeran(role: string | null | undefined): SignerKey | null {
  return role === 'pengawas' ? 'pengawas' : role === 'abh' ? 'abh' : null
}

export const menungguPeran = (r: Ringkas, role: string | null | undefined) => {
  const s = statusBa(r)
  return (role === 'pengawas' && s === 'menunggu-pengawas') || (role === 'abh' && s === 'menunggu-abh')
}

/** Ringkasan status dari laporan lengkap (tanpa perlu summary tersimpan). */
export function ringkasReport(report: { status: ReportSummary['status']; data: { ttd?: Partial<Record<SignerKey, { img?: string }>>; persetujuan?: { kembali?: KembaliBa[] } } }): Ringkas {
  const kurang = (['penerima', 'security', 'supir', 'pengawas', 'abh'] as SignerKey[]).filter((k) => !report.data.ttd?.[k]?.img)
  const kembali = report.data.persetujuan?.kembali
  return { status: report.status, ttdKurang: kurang, persetujuan: { kembali: kembali?.[kembali.length - 1] } }
}
