// Kelola akun login FLOQ dari menu Profil > Anggota (khusus ABH, per SPBU yang dikendalikannya).
//   { aksi: 'buat', email, password, nama, role, spbuId } -> buat akun (langsung aktif) + daftarkan di SPBU itu
//   { aksi: 'sandi', userId, password }                   -> atur ulang kata sandi anggota SPBU yang dikendalikan
// Pemanggil diverifikasi dari JWT-nya; operasi admin memakai service role yang hanya ada di server.
import { createClient } from 'npm:@supabase/supabase-js@2.49.1'

const PERAN = ['abh', 'pengawas', 'kashift', 'security', 'cs', 'admin', 'operator']
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const balas = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return balas(405, { error: 'Metode tidak didukung' })

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: caller } = await admin.auth.getUser(token)
  if (!caller.user) return balas(401, { error: 'Sesi tidak valid, silakan masuk ulang.' })
  const { data: me } = await admin.from('bbm_members').select('role').eq('user_id', caller.user.id).maybeSingle()
  if (me?.role !== 'abh') return balas(403, { error: 'Hanya ABH yang dapat mengelola akun.' })
  // SPBU yang dikendalikan ABH pemanggil; Super Admin mengendalikan semua SPBU.
  const { data: superadmin } = await admin.rpc('bbm_cek_superadmin', { p_user: caller.user.id })
  const { data: tautan } = superadmin
    ? await admin.from('bbm_spbu').select('spbu_id:id')
    : await admin.from('bbm_abh_spbu').select('spbu_id').eq('user_id', caller.user.id)
  const unit = new Set((tautan ?? []).map((t: { spbu_id: string }) => t.spbu_id))

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return balas(400, { error: 'Data tidak valid' })
  }
  const password = String(body.password ?? '')
  if (password.length < 8) return balas(400, { error: 'Kata sandi minimal 8 karakter.' })

  if (body.aksi === 'sandi') {
    const userId = String(body.userId ?? '')
    const { data: anggota } = await admin.from('bbm_members').select('user_id,spbu_id,role').eq('user_id', userId).maybeSingle()
    if (!anggota) return balas(404, { error: 'Anggota tidak ditemukan.' })
    // Sandi ABH lain tidak boleh diatur: ABH itu bisa mengendalikan SPBU lain yang bukan milik pemanggil. Kecuali Super Admin.
    if (anggota.role === 'abh' && userId !== caller.user.id && !superadmin) return balas(403, { error: 'Kata sandi ABH lain hanya dapat diganti oleh ABH itu sendiri.' })
    const boleh = userId === caller.user.id || !!superadmin || (!!anggota.spbu_id && unit.has(anggota.spbu_id))
    if (!boleh) return balas(403, { error: 'Anggota ini bukan dari SPBU yang Anda kendalikan.' })
    const { error } = await admin.auth.admin.updateUserById(userId, { password })
    if (error) return balas(400, { error: error.message })
    return balas(200, { ok: true })
  }

  if (body.aksi !== 'buat') return balas(400, { error: 'Aksi tidak dikenal' })
  const email = String(body.email ?? '').trim().toLowerCase()
  const nama = String(body.nama ?? '').trim()
  const role = String(body.role ?? '')
  const spbuId = String(body.spbuId ?? '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return balas(400, { error: 'Email tidak valid.' })
  if (!PERAN.includes(role)) return balas(400, { error: 'Peran tidak valid.' })
  if (!unit.has(spbuId)) return balas(403, { error: 'Pilih SPBU yang Anda kendalikan.' })

  const { data: dibuat, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nama } })
  if (error || !dibuat.user) {
    const pesan = /already|registered|exists/i.test(error?.message ?? '') ? `Email ${email} sudah terdaftar. Pakai "Daftarkan akun yang sudah ada".` : (error?.message ?? 'Gagal membuat akun')
    return balas(400, { error: pesan })
  }
  const { error: e2 } = await admin.from('bbm_members').upsert({ user_id: dibuat.user.id, email, nama: nama || null, role, spbu_id: role === 'abh' ? null : spbuId })
  if (e2) return balas(400, { error: e2.message })
  if (role === 'abh') {
    const { error: e3 } = await admin.from('bbm_abh_spbu').upsert({ user_id: dibuat.user.id, spbu_id: spbuId })
    if (e3) return balas(400, { error: e3.message })
  }
  return balas(200, { ok: true, userId: dibuat.user.id })
})
