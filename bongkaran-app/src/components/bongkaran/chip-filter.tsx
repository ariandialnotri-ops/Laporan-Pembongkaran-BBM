import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import { kelasPil } from '@/lib/gaya-pilihan'

/**
 * Saring satu pilihan. Sampai 4 pilihan: pil yang semuanya langsung terlihat; lebih dari itu: satu kolom
 * pilihan "Produk: Semua produk" supaya tidak perlu digeser ke samping.
 */
export function ChipFilter<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  if (options.length > 4)
    return (
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger aria-label={label} pil>
          <span className="text-on-surface-variant">{label}: </span>
          <b className="font-semibold">{options.find((o) => o.value === value)?.label ?? '-'}</b>
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-space-xs">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={kelasPil(value === o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
