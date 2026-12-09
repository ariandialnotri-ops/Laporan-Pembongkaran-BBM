/** Warna kategori tetap (urutan tidak diputar). */
export const KATEGORI = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
/** Warna produk (identitas tetap per produk, tervalidasi sebagai satu set). */
export const WARNA_PRODUK: Record<string, string> = {
  Pertalite: '#1baf7a',
  Pertamax: '#2a78d6',
  'Pertamax Turbo': '#e34948',
  Biosolar: '#eda100',
  'Pertamina Dex': '#6250d6',
}
export const warnaProduk = (p: string, i: number) => WARNA_PRODUK[p] ?? KATEGORI[i % KATEGORI.length]

const KODE: Record<string, string> = { Pertalite: 'PLT', Pertamax: 'PMX', 'Pertamax Turbo': 'TRB', 'Pertamax Green': 'PMG', Biosolar: 'BSL', 'Pertamina Dex': 'DEX', Dexlite: 'DXL' }
/** Kode singkat produk untuk lencana (mis. PLT). */
export const kodeProduk = (p: string) =>
  KODE[p] ??
  p
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
