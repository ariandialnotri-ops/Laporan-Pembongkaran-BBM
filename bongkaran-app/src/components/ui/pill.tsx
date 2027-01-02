import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const pillVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-body-sm font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        /* The fill carries the hue, the text carries the contrast: text
           colours are the AA-verified role tokens, never the bright fills. */
        neutral: 'bg-surface-container-high text-on-surface-variant',
        primary: 'bg-primary-fixed text-on-primary-fixed',
        info: 'bg-surface-container text-on-surface-variant',
        success: 'bg-emerald-100 text-emerald-900',
        warning: 'bg-amber-100 text-amber-900',
        error: 'bg-error-container text-on-error-container',
        cyan: 'bg-primary/10 text-primary',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

export function Pill({ className, tone, ...props }: React.ComponentProps<'span'> & VariantProps<typeof pillVariants>) {
  return <span data-slot="pill" className={cn(pillVariants({ tone }), className)} {...props} />
}
