import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Crosshair, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface PosisiGps {
  lat: number
  lng: number
  akurasi: number
  /** Waktu fix (ms). */
  at: number
}

const UBIN = {
  peta: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap', max: 19 },
  satelit: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: '© Esri', max: 19 },
}

/**
 * Peta absensi: titik SPBU + lingkaran radius absensi, posisi saya (titik biru + lingkaran akurasi GPS).
 * Tombol "posisi saya" memusatkan peta ke lokasi saat ini.
 */
export function PetaAbsen({ titik, radius, posisi, dalam, className }: { titik: { lat: number; lng: number }; radius: number; posisi: PosisiGps | null; dalam: boolean | null; className?: string }) {
  const el = useRef<HTMLDivElement>(null)
  const peta = useRef<L.Map | null>(null)
  const ubin = useRef<L.TileLayer | null>(null)
  const saya = useRef<{ titik: L.CircleMarker; akurasi: L.Circle } | null>(null)
  const area = useRef<L.Circle | null>(null)
  const sudahPusat = useRef(false)
  const [lapis, setLapis] = useState<keyof typeof UBIN>('peta')

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([titik.lat, titik.lng], 18)
    L.control.zoom({ position: 'bottomleft' }).addTo(m)
    // Tanpa awalan "Leaflet"; atribusi sumber peta (OpenStreetMap/Esri) tetap tampil sesuai lisensi.
    m.attributionControl.setPrefix(false)
    L.circleMarker([titik.lat, titik.lng], { radius: 6, color: '#ffffff', weight: 2, fillColor: '#dc2626', fillOpacity: 1 }).addTo(m).bindTooltip('Titik absensi SPBU')
    peta.current = m
    // Ukuran kontainer bisa berubah setelah render pertama (kartu dibuka/animasi).
    const t = setTimeout(() => m.invalidateSize(), 250)
    return () => {
      clearTimeout(t)
      m.remove()
      peta.current = null
      saya.current = null
      area.current = null
      ubin.current = null
      sudahPusat.current = false
    }
  }, [titik.lat, titik.lng])

  useEffect(() => {
    const m = peta.current
    if (!m) return
    ubin.current?.remove()
    const u = UBIN[lapis]
    ubin.current = L.tileLayer(u.url, { maxZoom: u.max, attribution: u.attr }).addTo(m)
  }, [lapis, titik.lat, titik.lng])

  useEffect(() => {
    const m = peta.current
    if (!m) return
    area.current?.remove()
    const warna = dalam === false ? '#dc2626' : '#059669'
    area.current = L.circle([titik.lat, titik.lng], { radius, color: warna, weight: 2, fillColor: warna, fillOpacity: 0.12 }).addTo(m)
  }, [radius, dalam, titik.lat, titik.lng])

  useEffect(() => {
    const m = peta.current
    if (!m || !posisi) return
    const ll: L.LatLngExpression = [posisi.lat, posisi.lng]
    if (!saya.current) {
      saya.current = {
        akurasi: L.circle(ll, { radius: posisi.akurasi, color: '#2563eb', weight: 1, fillColor: '#3b82f6', fillOpacity: 0.15 }).addTo(m),
        titik: L.circleMarker(ll, { radius: 8, color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(m).bindTooltip('Posisi Anda'),
      }
    } else {
      saya.current.titik.setLatLng(ll)
      saya.current.akurasi.setLatLng(ll).setRadius(posisi.akurasi)
    }
    if (!sudahPusat.current) {
      sudahPusat.current = true
      m.fitBounds(L.latLngBounds([ll, [titik.lat, titik.lng]]).pad(0.6), { maxZoom: 18 })
    }
  }, [posisi, titik.lat, titik.lng])

  const pusatkan = () => {
    const m = peta.current
    if (m && posisi) m.setView([posisi.lat, posisi.lng], 18)
    else if (m) m.setView([titik.lat, titik.lng], 18)
  }

  return (
    <div className={cn('relative isolate overflow-hidden rounded-md border border-outline-variant/50', className)}>
      <div ref={el} className="h-64 w-full bg-surface-container-high" aria-label="Peta lokasi absensi" role="img" />
      <div className="absolute top-2 right-2 z-[500] flex flex-col gap-1.5">
        <button type="button" onClick={pusatkan} aria-label="Posisi saya" className="flex size-10 items-center justify-center rounded-full bg-white text-primary shadow-md">
          <Crosshair className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setLapis(lapis === 'peta' ? 'satelit' : 'peta')}
          aria-label={lapis === 'peta' ? 'Tampilan satelit' : 'Tampilan peta'}
          className="flex size-10 items-center justify-center rounded-full bg-white text-on-surface-variant shadow-md"
        >
          <Layers className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
