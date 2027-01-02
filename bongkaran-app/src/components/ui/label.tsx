import * as React from 'react'
import * as LabelPrimitive from '@radix-ui/react-label'
import { cn } from '@/lib/utils'

/** Label isian: huruf biasa, tebal, warna teks utama (sama di semua form). */
export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn('text-body-md font-semibold text-on-surface', className)} {...props} />
}
