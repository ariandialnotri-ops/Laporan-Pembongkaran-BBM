import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { LoaderCircle, LogOut, RotateCw, TriangleAlert } from 'lucide-react'
import { Field } from '@/components/bongkaran/form-bits'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useApp } from '@/lib/app-state'
import { APP_NAME, NAMA_LENGKAP, TAGLINE } from '@/lib/brand'

/** Gelombang biru di bawah layar, mengikuti splash screen brand HERMES. */
function Waves() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 200" preserveAspectRatio="none" className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-[34vh] w-full">
      <defs>
        <linearGradient id="floq-wave" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a9cf5" />
          <stop offset="1" stopColor="#1f4fd8" />
        </linearGradient>
      </defs>
      <path d="M0 70 C80 30 150 110 240 80 S360 40 400 60 V200 H0 Z" fill="url(#floq-wave)" opacity="0.14" />
      <path d="M0 110 C90 70 170 150 260 115 S370 85 400 100 V200 H0 Z" fill="url(#floq-wave)" opacity="0.2" />
      <path d="M0 150 C100 115 190 185 290 150 S380 130 400 140 V200 H0 Z" fill="url(#floq-wave)" opacity="0.28" />
    </svg>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-margin py-space-xl">
      <Waves />
      <div className="flex w-full max-w-sm flex-col gap-space-lg">
        <h1 className="animate-entrance-1 flex flex-col items-center gap-space-sm">
          <span className="glass-2 flex size-28 items-center justify-center rounded-[32px]">
            <img src="/hermes-mark.svg" alt="" width={80} height={80} className="size-20" />
          </span>
          <span className="text-[2.5rem] font-extrabold leading-none tracking-[0.12em] text-primary">{APP_NAME}</span>
          <span className="text-center text-body-sm text-on-surface-variant">{NAMA_LENGKAP}</span>
          <span className="text-center text-body-md font-semibold text-on-surface">{TAGLINE}</span>
        </h1>
        {children}
      </div>
    </main>
  )
}

type Tahap = 'masuk' | 'lupa' | 'kode'
const JEDA_KIRIM = 60

export function Login() {
  const app = useApp()
  const [tahap, setTahap] = useState<Tahap>('masuk')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [kode, setKode] = useState('')
  const [baru, setBaru] = useState('')
  const [ulang, setUlang] = useState('')
  const [jeda, setJeda] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (jeda <= 0) return
    const t = setTimeout(() => setJeda((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [jeda])

  const ke = (t: Tahap) => {
    setTahap(t)
    setError(null)
    setKode('')
    setBaru('')
    setUlang('')
  }
  const mintaKode = async () => {
    await app.backend.lupaSandi(email)
    setJeda(JEDA_KIRIM)
  }
  const jalankan = async (f: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await f()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal. Coba lagi.')
    }
    setBusy(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void jalankan(async () => {
      if (tahap === 'masuk') return app.signIn(email, password)
      if (tahap === 'lupa') {
        if (jeda <= 0) await mintaKode()
        return ke('kode')
      }
      if (kode.length !== 6) throw new Error('Isi 6 angka kode dari email.')
      if (baru.length < 8) throw new Error('Password minimal 8 karakter.')
      if (baru !== ulang) throw new Error('Ulangi password belum sama.')
      await app.backend.gantiSandiKode(email, kode, baru)
      // Password sudah berganti: bila masuk otomatis gagal, pengguna cukup masuk seperti biasa.
      setPassword(baru)
      ke('masuk')
      await app.signIn(email, baru)
    })
  }

  return (
    <Shell>
      <GlassCard level={2} className="animate-entrance-2 p-space-md">
        <form onSubmit={submit} className="flex flex-col gap-space-md">
          {tahap !== 'masuk' && (
            <div className="flex flex-col gap-1">
              <h2 className="text-headline-md font-bold text-on-surface">{tahap === 'lupa' ? 'Lupa password' : 'Buat password baru'}</h2>
              <p className="text-body-sm text-on-surface-variant">
                {tahap === 'lupa' ? (
                  'Masukkan email akun HERMES Anda. Kode 6 angka akan dikirim ke email itu.'
                ) : (
                  <>
                    Bila <b className="break-all">{email}</b> terdaftar, kode sudah dikirim dan berlaku 15 menit. Periksa juga folder Spam.
                  </>
                )}
              </p>
            </div>
          )}
          {tahap !== 'kode' && (
            <Field label="Email" htmlFor="login-email">
              <Input id="login-email" type="email" autoComplete="username" required value={email} onChange={(e) => (setEmail(e.target.value), setJeda(0))} />
            </Field>
          )}
          {tahap === 'masuk' && (
            <Field label="Password" htmlFor="login-pass">
              <PasswordInput id="login-pass" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {tahap === 'kode' && (
            <>
              <Field label="Kode dari email" htmlFor="lupa-kode">
                <Input id="lupa-kode" inputMode="numeric" autoComplete="one-time-code" placeholder="6 angka" value={kode} onChange={(e) => setKode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              </Field>
              <Field label="Password baru (min. 8 karakter)" htmlFor="lupa-baru">
                <PasswordInput id="lupa-baru" autoComplete="new-password" value={baru} onChange={(e) => setBaru(e.target.value)} />
              </Field>
              <Field label="Ulangi password baru" htmlFor="lupa-ulang">
                <PasswordInput id="lupa-ulang" autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} />
              </Field>
            </>
          )}
          {error && (
            <div role="alert" className="flex items-start gap-space-sm rounded-md bg-error-container/70 p-space-sm">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
              <span className="text-body-sm font-semibold text-on-error-container">{error}</span>
            </div>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy && <LoaderCircle aria-hidden="true" className="animate-spin" />}
            {tahap === 'masuk' ? 'Masuk' : tahap === 'lupa' ? 'Kirim kode' : 'Simpan dan masuk'}
          </Button>
          {tahap === 'masuk' ? (
            <button type="button" className="min-h-11 text-body-sm font-semibold text-primary" onClick={() => ke('lupa')}>
              Lupa password?
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button type="button" className="min-h-11 text-body-sm font-semibold text-primary" onClick={() => ke('masuk')}>
                Kembali ke halaman masuk
              </button>
              {tahap === 'kode' && (
                <button type="button" disabled={busy || jeda > 0} className="min-h-11 text-body-sm font-semibold text-primary disabled:text-on-surface-variant" onClick={() => void jalankan(mintaKode)}>
                  {jeda > 0 ? `Kirim ulang (${jeda} dtk)` : 'Kirim ulang kode'}
                </button>
              )}
            </div>
          )}
        </form>
      </GlassCard>
      <p className="animate-entrance-3 text-center text-body-sm text-on-surface-variant">&copy; {new Date().getFullYear()} HERMES · Created by Ariandi Alnotri</p>
    </Shell>
  )
}

export function NotMember() {
  const app = useApp()
  return (
    <Shell>
      <GlassCard level={2} className="animate-entrance-2 flex flex-col gap-space-md p-space-md text-center">
        <span className="text-body-md text-on-surface">
          Akun <b>{app.session.user?.email}</b> belum terdaftar sebagai anggota SPBU. Minta pengawas menambahkan email ini di <b>Profil → Anggota SPBU</b>.
        </span>
        <Button variant="glass" size="lg" onClick={() => void app.signOut()}>
          <LogOut aria-hidden="true" />
          Keluar
        </Button>
      </GlassCard>
    </Shell>
  )
}

export function SessionState() {
  const app = useApp()
  return (
    <Shell>
      {app.status === 'error' ? (
        <GlassCard level={2} className="flex flex-col items-center gap-space-sm bg-error-container/60 p-space-lg text-center">
          <TriangleAlert aria-hidden="true" className="size-6 text-error" />
          <span className="text-body-sm font-semibold text-on-error-container">{app.statusMessage}</span>
          <Button variant="glass" size="pill" onClick={app.retrySession}>
            <RotateCw aria-hidden="true" />
            Coba lagi
          </Button>
        </GlassCard>
      ) : (
        <GlassCard level={1} role="status" className="flex items-center justify-center gap-space-sm p-space-lg text-body-sm text-on-surface-variant">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-primary" />
          Memuat…
        </GlassCard>
      )}
    </Shell>
  )
}
