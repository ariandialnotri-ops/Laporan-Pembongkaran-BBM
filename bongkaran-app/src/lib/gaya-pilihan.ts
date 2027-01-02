/** Gaya satu-satunya untuk pilihan isian yang diketuk (produk, status, jenis). Kobalt pekat hanya untuk tombol utama. */
export const kelasPilihan = (aktif: boolean) =>
  `flex min-h-11 items-center justify-center gap-1.5 rounded-md border-[1.5px] px-3.5 text-body-md font-semibold transition-colors duration-150 active:scale-[0.98] ${aktif ? 'border-primary bg-primary/10 text-primary' : 'border-outline-variant bg-surface-container-lowest text-on-surface'}`

/** Gaya satu-satunya untuk pil saringan data (rentang waktu, produk, status): aktif arang, lainnya gading timbul. */
export const kelasPil = (aktif: boolean) =>
  `touch-44 flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 text-body-sm font-semibold transition-colors duration-150 active:scale-95 ${aktif ? 'bg-on-surface text-surface shadow-[3px_5px_12px_rgba(43,47,54,0.28)]' : 'glass-1 text-on-surface-variant'}`
