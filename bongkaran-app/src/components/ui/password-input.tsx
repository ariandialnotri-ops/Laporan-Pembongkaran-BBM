import { useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'

/** Kolom password dengan ikon mata untuk melihat/menyembunyikan isinya (bawaan: tersembunyi). */
export function PasswordInput(props: Omit<ComponentProps<typeof Input>, 'type' | 'akhir'>) {
  const [lihat, setLihat] = useState(false)
  const Ikon = lihat ? EyeOff : Eye
  return (
    <Input
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      {...props}
      type={lihat ? 'text' : 'password'}
      akhir={
        <button type="button" aria-label={lihat ? 'Sembunyikan password' : 'Lihat password'} aria-pressed={lihat} onClick={() => setLihat((x) => !x)} className="-mr-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant">
          <Ikon aria-hidden="true" className="size-5" />
        </button>
      }
    />
  )
}
