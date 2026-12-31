import { useCallback, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ScanSearch } from 'lucide-react'
import { ErrorBox } from '@/components/bongkaran/lo-fields'
import { Field } from '@/components/bongkaran/form-bits'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useApp } from '@/lib/app-state'
import { cekPenjelasan, type Pic, type Verifikasi } from '@/lib/verifikasi'

/** PIC input = akun yang sedang masuk. */
export function usePic() {
  const app = useApp()
  return (): Pic => ({ id: app.session.user?.id ?? null, nama: app.displayName, peran: app.role ?? '', at: new Date().toISOString() })
}

/**
 * Dialog untuk angka yang janggal: petugas memperbaiki angka, atau menyatakan sudah mengukur ulang dan menulis
 * penjelasan. `minta(peringatan)` mengembalikan catatan verifikasi, atau null bila petugas memilih memperbaiki.
 */
export function useVerifikasi() {
  const app = useApp()
  const [peringatan, setPeringatan] = useState<string[]>([])
  const [buka, setBuka] = useState(false)
  const [ulang, setUlang] = useState(false)
  const [penjelasan, setPenjelasan] = useState('')
  const [error, setError] = useState<string | null>(null)
  const jawab = useRef<((v: Verifikasi | null) => void) | null>(null)

  const minta = useCallback((p: string[]) => {
    jawab.current?.(null)
    setPeringatan(p)
    setUlang(false)
    setPenjelasan('')
    setError(null)
    setBuka(true)
    return new Promise<Verifikasi | null>((res) => {
      jawab.current = res
    })
  }, [])
  const selesai = (v: Verifikasi | null) => {
    jawab.current?.(v)
    jawab.current = null
    setBuka(false)
  }
  const kirim = () => {
    if (!ulang) return setError('Centang dulu bahwa pengukuran sudah diulang.')
    const e = cekPenjelasan(penjelasan)
    if (e) return setError(e)
    selesai({ peringatan, penjelasan: penjelasan.trim() })
  }

  const dialog = (
    <Dialog.Root open={buka} onOpenChange={(o) => !o && selesai(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-[90] bg-on-surface/40" />
        <Dialog.Content
          role="alertdialog"
          aria-describedby={undefined}
          className="modal-konfirmasi fixed left-1/2 top-1/2 z-[91] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-space-sm overflow-y-auto rounded-2xl bg-surface-container-lowest p-space-md shadow-2xl focus:outline-none"
        >
          <div className="flex items-center gap-space-sm">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
              <ScanSearch className="size-6" />
            </span>
            <Dialog.Title className="text-headline-md font-bold text-on-surface">Periksa angka ini</Dialog.Title>
          </div>
          <ul className="flex flex-col gap-1.5 rounded-md bg-amber-50 p-space-sm text-body-sm text-amber-950">
            {peringatan.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <label className="flex min-h-11 items-start gap-space-sm py-1 text-body-md text-on-surface">
            <input type="checkbox" checked={ulang} onChange={(e) => (setUlang(e.target.checked), setError(null))} className="mt-0.5 size-6 shrink-0 accent-primary" />
            Saya sudah mengukur ulang dan angkanya benar
          </label>
          <Field label="Penjelasan" htmlFor="verif-penjelasan">
            <Textarea id="verif-penjelasan" rows={2} maxLength={300} value={penjelasan} onChange={(e) => (setPenjelasan(e.target.value), setError(null))} placeholder="Mis. diukur ulang 2 kali, stok lama masih banyak di tangki" />
          </Field>
          <span className="text-body-sm text-on-surface-variant">
            Tercatat atas nama <b className="text-on-surface">{app.displayName}</b> dan dapat dilihat pengawas serta ABH.
          </span>
          <ErrorBox text={error} />
          <div className="grid grid-cols-2 gap-space-sm">
            <Button variant="soft" size="lg" className="bg-surface-container-high text-on-surface" onClick={() => selesai(null)}>
              Perbaiki angka
            </Button>
            <Button size="lg" onClick={kirim}>
              Simpan
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
  return { minta, dialog }
}
