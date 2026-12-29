// Lupa kata sandi dari halaman masuk (tanpa login, verify_jwt=false).
//   { aksi: 'minta', email }                -> kirim kode 6 angka ke email anggota (Gmail SMTP)
//   { aksi: 'ganti', email, kode, password } -> tukar kode dengan kata sandi baru
// Jawaban 'minta' selalu sama agar tidak membocorkan email mana yang terdaftar. Batas & masa berlaku kode
// dijaga RPC bbm_lupa_minta / bbm_lupa_tukar. Rahasia fungsi: GMAIL_USER, GMAIL_APP_PASSWORD.
import { createClient } from 'npm:@supabase/supabase-js@2.49.1'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const balas = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const html = (nama: string, kode: string) => `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fb;padding:20px 0"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #d5ddea">
<tr><td style="background:#0b2a6b;padding:18px 20px;color:#fff"><div style="font-size:11px;letter-spacing:1px;color:#9de65a;font-weight:700">HERMES</div><div style="font-size:18px;font-weight:700">Kode lupa password</div></td></tr>
<tr><td style="padding:16px 20px;color:#1b2537;font-size:14px">Halo ${esc(nama)},<br><br>Masukkan kode ini di halaman masuk HERMES untuk membuat password baru:</td></tr>
<tr><td align="center" style="padding:4px 20px 16px"><div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#0b3c99">${kode}</div></td></tr>
<tr><td style="padding:0 20px 18px;color:#5a6680;font-size:12px">Kode berlaku 15 menit dan hanya sekali pakai. Jangan berikan kode ini kepada siapa pun. Bila Anda tidak memintanya, abaikan email ini; password Anda tidak berubah.</td></tr>
</table></td></tr></table></body></html>`

async function kirim(ke: string, nama: string, kode: string) {
  const user = Deno.env.get('GMAIL_USER')
  const pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!user || !pass) throw new Error('GMAIL_USER / GMAIL_APP_PASSWORD belum diisi')
  const smtp = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } } })
  try {
    await smtp.send({ from: `HERMES <${user}>`, to: ke, subject: '[HERMES] Kode lupa password', html: html(nama, kode), content: 'auto' })
  } finally {
    await smtp.close()
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return balas(405, { error: 'Metode tidak didukung' })
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return balas(400, { error: 'Data tidak valid' })
  }
  const email = String(body?.email ?? '').trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return balas(400, { error: 'Email tidak valid.' })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  if (body.aksi === 'minta') {
    // Diproses di latar belakang supaya lama jawaban tidak menunjukkan email terdaftar atau tidak.
    EdgeRuntime.waitUntil(
      (async () => {
        const { data, error } = await admin.rpc('bbm_lupa_minta', { p_email: email })
        if (error) throw error
        const r = (data as { kode: string; email: string; nama: string }[] | null)?.[0]
        if (r) await kirim(r.email, r.nama, r.kode)
      })().catch((e) => console.error('bbm-lupa minta gagal:', String(e))),
    )
    return balas(200, { ok: true })
  }

  if (body.aksi === 'ganti') {
    const password = String(body.password ?? '')
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) return balas(400, { error: 'Password minimal 8 karakter, maksimal 72.' })
    const { data: userId, error } = await admin.rpc('bbm_lupa_tukar', { p_email: email, p_kode: String(body.kode ?? '').replace(/\D/g, '') })
    if (error) return balas(500, { error: 'Server sedang bermasalah. Coba lagi.' })
    if (!userId) return balas(400, { error: 'Kode salah atau sudah tidak berlaku. Periksa email terbaru, atau minta kode baru.' })
    const { error: e2 } = await admin.auth.admin.updateUserById(userId as string, { password })
    if (e2) {
      console.error('bbm-lupa ganti gagal:', e2.message)
      return balas(400, { error: 'Password ditolak server. Minta kode baru lalu pakai password lain.' })
    }
    return balas(200, { ok: true })
  }
  return balas(400, { error: 'Aksi tidak dikenal' })
})
