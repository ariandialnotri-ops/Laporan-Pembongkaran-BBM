/** "Kurang: density, suhu +1" */
export const teksKurang = (k: string[]) => `Kurang: ${k.slice(0, 2).join(', ')}${k.length > 2 ? ` +${k.length - 2}` : ''}`
/** Tombol utama yang belum bisa dipakai: tetap bisa diketuk untuk menuju isian yang kurang. */
export const KELAS_BELUM = 'bg-surface-container-high text-on-surface shadow-none hover:bg-surface-container-high active:bg-surface-container-high'
/** Bawa pengguna ke isian yang kurang. */
export function keIsian(id: string) {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el?.focus({ preventScroll: true })
}
