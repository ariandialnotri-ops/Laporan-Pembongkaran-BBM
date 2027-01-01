import { useLayoutEffect, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { rapikanLiter, tampilLiter } from '@/lib/ketik-liter'

/** Kolom liter dengan titik ribuan otomatis; `value`/`onChange` memakai bentuk tanpa titik ("1255550,25"). */
export function InputLiter({ value, onChange, ...props }: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  // Posisi kursor dihitung dari kanan supaya tidak melompat saat titik bertambah.
  const kanan = useRef<number | null>(null)
  const tampil = tampilLiter(value)
  useLayoutEffect(() => {
    if (kanan.current === null || !ref.current) return
    const p = Math.max(0, ref.current.value.length - kanan.current)
    ref.current.setSelectionRange(p, p)
    kanan.current = null
  })
  return (
    <Input
      ref={ref}
      numeric
      inputMode="decimal"
      autoComplete="off"
      suffix="L"
      {...props}
      value={tampil}
      onChange={(e) => {
        kanan.current = e.target.value.length - (e.target.selectionEnd ?? e.target.value.length)
        onChange(rapikanLiter(e.target.value, tampil))
      }}
    />
  )
}
