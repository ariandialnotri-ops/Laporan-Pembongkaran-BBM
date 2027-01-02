import { ShieldCheck } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { SignaturePad } from '@/components/bongkaran/signature-pad'
import { Input } from '@/components/ui/input'
import { Pill } from '@/components/ui/pill'
import { cekTtdUji, type TtdUjiForm } from '@/lib/ttd-uji'
import { InfoPop } from '@/components/ui/info-pop'

/**
 * Tanda tangan di akhir uji: petugas uji dan security SPBU sebagai saksi bahwa BBM pump test
 * sudah dikembalikan ke tangki. Keduanya tercetak di Berita Acara.
 */
export function TtdUjiFields({ value, onChange, petugas, disabled, idPrefix }: { value: TtdUjiForm; onChange: (v: TtdUjiForm) => void; petugas: string; disabled?: boolean; idPrefix: string }) {
  const lengkap = !cekTtdUji(value)
  return (
    <div className="flex flex-col gap-space-sm rounded-lg bg-surface-container-low p-space-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-body-sm font-semibold text-on-surface-variant">
          <ShieldCheck aria-hidden="true" className="size-4" />
          Tanda tangan BA (wajib)
        </span>
        <span className="ml-auto" />
        {lengkap ? <Pill tone="success">Lengkap</Pill> : <Pill tone="warning">Belum</Pill>}
        <InfoPop judul="Tanda tangan BA">
          <p>Security menyaksikan BBM pump test dituang kembali ke tangki, lalu tanda tangan di sini.</p>
          <p>Tanda tangan petugas dan security tercetak di Berita Acara.</p>
        </InfoPop>
      </div>
      <Field label={`Petugas uji · ${petugas.trim() || '-'}`}>
        <SignaturePad label="petugas uji" value={value.petugasImg} disabled={disabled} onChange={(img) => onChange({ ...value, petugasImg: img })} />
      </Field>
      <Field label="Nama security SPBU" htmlFor={`${idPrefix}-sec-nama`}>
        <Input id={`${idPrefix}-sec-nama`} autoComplete="off" disabled={disabled} value={value.securityNama} onChange={(e) => onChange({ ...value, securityNama: e.target.value })} />
      </Field>
      <Field label="Tanda tangan security">
        <SignaturePad label="security SPBU" value={value.securityImg} disabled={disabled} onChange={(img) => onChange({ ...value, securityImg: img })} />
      </Field>
    </div>
  )
}
