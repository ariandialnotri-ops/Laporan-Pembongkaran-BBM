/** Kobalt HERMES: warna seri tunggal & aksen grafik. */
export const KOBALT = '#1f4fd8'
/** Warna kategori tetap (urutan tidak diputar). */
export const KATEGORI = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
/** Warna produk (identitas tetap per produk, tervalidasi sebagai satu set). */
export const WARNA_PRODUK: Record<string, string> = {
  Pertalite: '#1baf7a',
  Pertamax: '#2a78d6',
  'Pertamax Turbo': '#e34948',
  Biosolar: '#7f858e',
  'Pertamina Dex': '#f2c81e',
}
export const warnaProduk = (p: string, i: number) => WARNA_PRODUK[p] ?? KATEGORI[i % KATEGORI.length]

/** Teks di atas warna produk: gelap bila warnanya terang (mis. kuning Pertamina Dex), selain itu putih. */
export const teksDiAtas = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 165 ? '#2b2f36' : '#ffffff'
}

const KODE: Record<string, string> = { Pertalite: 'PLT', Pertamax: 'PMX', 'Pertamax Turbo': 'TRB', 'Pertamax Green': 'PMG', Biosolar: 'BSL', 'Pertamina Dex': 'DEX', Dexlite: 'DXL' }
/** Kode singkat produk untuk lencana (mis. PLT). */
export const kodeProduk = (p: string) =>
  KODE[p] ??
  p
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
