import { useEffect, useRef } from 'react'
import { useApp } from '@/lib/app-state'
import { bolehDrive, driveStore, jalankanDrive, type JenisDrive } from '@/lib/drive'

const JENIS: JenisDrive[] = ['ba', 'closing', 'so']

/**
 * Pengirim laporan ke Google Drive di latar belakang (tanpa tampilan): sekali beberapa detik setelah aplikasi
 * dibuka, saat koneksi kembali, dan segera setelah laporan final dikirim dari HP ini.
 */
export function SinkronDrive() {
  const app = useApp()
  const ref = useRef(app)
  useEffect(() => {
    ref.current = app
  })
  const aktif = app.loaded && app.backend.mode === 'supabase' && !!app.spbuId && JENIS.some((j) => bolehDrive(app.role, j))
  useEffect(() => {
    if (!aktif) return
    let t = 0
    const jadwalkan = (ms: number) => {
      window.clearTimeout(t)
      t = window.setTimeout(() => void (navigator.onLine && jalankanDrive(() => ref.current).catch(() => {})), ms)
    }
    jadwalkan(8000)
    const online = () => jadwalkan(3000)
    window.addEventListener('online', online)
    const lepas = driveStore.saatDiminta(() => jadwalkan(1500))
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('online', online)
      lepas()
    }
  }, [aktif, app.spbuId])
  return null
}
