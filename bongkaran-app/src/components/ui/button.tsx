import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'relative inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        /* Putih di atas kobalt #1f4fd8 = 6,6:1. */
        primary:
          'kobalt bg-primary text-on-primary hover:brightness-110 active:scale-[0.97]',
        /* Gading timbul, teks kobalt. */
        glass: 'glass-1 text-primary hover:brightness-[1.02] active:scale-[0.97]',
        soft: 'bg-primary/10 text-primary hover:bg-primary/15 active:scale-95',
        ghost: 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface active:scale-95',
        /* WhatsApp: hijau, hanya untuk tombol kirim ke WA. */
        wa: 'bg-emerald-700 text-white shadow-[4px_7px_16px_rgba(4,120,87,0.26)] hover:bg-emerald-800 active:scale-[0.97]',
        danger: 'bg-error text-on-error shadow-[4px_7px_16px_rgba(179,38,30,0.26)] hover:bg-error/90 active:scale-[0.97]',
      },
      size: {
        /* 44px minimum touch target throughout. */
        default: 'h-11 rounded-full px-5 text-body-md [&_svg]:size-[18px]',
        lg: 'h-14 rounded-full px-6 text-body-md [&_svg]:size-6',
        sm: 'h-11 rounded-full px-3 text-body-sm [&_svg]:size-4',
        pill: 'h-11 rounded-full px-5 text-body-md [&_svg]:size-[18px]',
        icon: 'size-11 rounded-full [&_svg]:size-[18px]',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
)

export function Button({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  const kelas = cn(buttonVariants({ variant, size, className }))
  // Warna latar khusus (mis. merah untuk hapus, abu untuk belum lengkap) menggantikan gradien kobalt.
  const khusus = /(^|\s)bg-/.test(className ?? '')
  return <button data-slot="button" className={khusus ? kelas.replace(/(^|\s)kobalt(?=\s|$)/, '') : kelas} {...props} />
}

export { buttonVariants }
