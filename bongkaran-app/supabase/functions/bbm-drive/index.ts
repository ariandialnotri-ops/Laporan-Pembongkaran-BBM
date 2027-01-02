// Arsip laporan ke Google Drive milik ABH lewat Google Apps Script (skrip ada di akun Google ABH).
//   Pengaturan (khusus ABH), body JSON:
//     { aksi: 'siapkan', spbuId }                                  -> { skrip } (kunci dibuat & disimpan di server)
//     { aksi: 'sambung', spbuId, url, sejak, foto, semua }          -> tes sambungan lalu aktifkan (semua = semua SPBU saya)
//     { aksi: 'ubah', spbuId, foto, sejak }   { aksi: 'putus', spbuId }
//   Kirim file: body = isi file base64 (text/plain), keterangan di header x-hermes-file (JSON ter-encode):
//     { spbuId, kunci: 'ba:<id>' | 'closing:<id>' | 'so:<YYYY-MM>', ext: 'pdf' | 'xlsx', nama, terakhir, simpanLama }
// Alamat skrip & kunci tidak pernah dikirim ke aplikasi selain di dalam skrip yang disalin ABH saat pemasangan.
import { createClient } from 'npm:@supabase/supabase-js@2.49.1'
import { buatSkrip } from './skrip.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hermes-file',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const balas = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const URL_SKRIP = /^https:\/\/script\.google\.com\/(a\/macros\/[a-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,200}\/exec$/
const KUNCI = /^(ba|closing|so):([A-Za-z0-9_-]{4,80})$/
const MAKS_BASE64 = 28 * 1024 * 1024 // ±20 MB file
const MIME: Record<string, string> = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const FOLDER: Record<string, string> = { ba: 'Berita Acara Pembongkaran', closing: 'Closing Shift', so: 'Stock Opname' }
const PERAN: Record<string, string[]> = { ba: ['abh', 'pengawas'], closing: ['abh', 'pengawas', 'kashift'], so: ['abh', 'pengawas', 'admin'] }
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const aman = (s: string, maks = 120) => s.replace(/[\\/:*?"<>|]|\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, maks)
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/

/** Panggil skrip Google. Jawaban selain JSON berarti skrip belum dibuka untuk "Siapa saja" atau alamatnya salah. */
async function panggil(url: string, isi: string): Promise<Record<string, unknown>> {
  let r: Response
  try {
    r = await fetch(url, { method: 'POST', body: isi, headers: { 'Content-Type': 'application/json' }, redirect: 'follow', signal: AbortSignal.timeout(110_000) })
  } catch {
    throw new Error('Google tidak menjawab. Coba lagi beberapa saat.')
  }
  const teks = await r.text()
  let j: Record<string, unknown>
  try {
    j = JSON.parse(teks)
  } catch {
    throw new Error('Skrip belum bisa dibuka HERMES. Pastikan akses deployment diatur ke "Siapa saja" (Anyone) dan alamatnya berakhiran /exec.')
  }
  if (j.ok !== true) throw new Error(String(j.error ?? 'Skrip Google menolak permintaan.').slice(0, 300))
  return j
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return balas(405, { error: 'Metode tidak didukung' })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: caller } = await admin.auth.getUser(token)
  const uid = caller.user?.id
  if (!uid) return balas(401, { error: 'Sesi tidak valid, silakan masuk ulang.' })
  const { data: saya } = await admin.from('bbm_members').select('role,spbu_id').eq('user_id', uid).maybeSingle()
  if (!saya) return balas(403, { error: 'Akun belum terdaftar sebagai anggota SPBU.' })
  /** SPBU yang boleh diakses pemanggil. */
  const unit = async (): Promise<Set<string>> => {
    if (saya.role !== 'abh') return new Set(saya.spbu_id ? [saya.spbu_id] : [])
    const { data: superadmin } = await admin.rpc('bbm_cek_superadmin', { p_user: uid })
    const { data } = superadmin ? await admin.from('bbm_spbu').select('spbu_id:id') : await admin.from('bbm_abh_spbu').select('spbu_id').eq('user_id', uid)
    return new Set([...(data ?? []).map((t: { spbu_id: string }) => t.spbu_id), ...(saya.spbu_id ? [saya.spbu_id] : [])])
  }

  // ---------------------------------------------------------------- kirim file
  const keterangan = req.headers.get('x-hermes-file')
  if (keterangan) {
    let k: { spbuId?: string; kunci?: string; ext?: string; nama?: string; terakhir?: boolean; simpanLama?: boolean }
    try {
      k = JSON.parse(decodeURIComponent(keterangan))
    } catch {
      return balas(400, { error: 'Keterangan file tidak valid' })
    }
    const spbuId = String(k.spbuId ?? '')
    const kunci = String(k.kunci ?? '')
    const ext = String(k.ext ?? '')
    const m = KUNCI.exec(kunci)
    if (!m || !MIME[ext]) return balas(400, { error: 'Jenis laporan tidak dikenal' })
    const [, jenis, id] = m
    if (!PERAN[jenis].includes(saya.role) || !(await unit()).has(spbuId)) return balas(403, { error: 'Anda tidak dapat mengirim laporan ini.' })

    const [{ data: d }, { data: arsip }, { data: spbu }] = await Promise.all([
      admin.from('bbm_drive').select('url,kunci,aktif').eq('spbu_id', spbuId).maybeSingle(),
      admin.from('bbm_drive_arsip').select('status,oleh,file').eq('spbu_id', spbuId).eq('kunci', kunci).maybeSingle(),
      admin.from('bbm_spbu').select('nama,kode').eq('id', spbuId).maybeSingle(),
    ])
    if (!d?.aktif || !d.url) return balas(409, { error: 'Google Drive belum tersambung.' })
    if (arsip?.status !== 'proses' || arsip.oleh !== uid) return balas(409, { error: 'Giliran kirim sudah habis, coba lagi.' })

    // Laporan sumber harus ada dan sudah final (BA: disetujui pengawas & ABH).
    let tanggal = ''
    if (jenis === 'ba') {
      const { data: r } = await admin.from('bbm_reports').select('status,data').eq('spbu_id', spbuId).eq('id', id).maybeSingle()
      const ttd = (r?.data?.ttd ?? {}) as Record<string, { img?: string } | undefined>
      if (!r || r.status === 'draft' || !ttd.pengawas?.img || !ttd.abh?.img) return balas(409, { error: 'BA ini belum disetujui ABH.' })
      tanggal = String(r.data?.tanggalDatang ?? '')
    } else {
      const { data: r } = await admin.from(jenis === 'so' ? 'bbm_so' : 'bbm_closing').select('tanggal').eq('spbu_id', spbuId).eq('id', id).maybeSingle()
      if (!r) return balas(409, { error: 'Laporan tidak ditemukan.' })
      tanggal = String(r.tanggal)
    }
    if (!TANGGAL.test(tanggal)) tanggal = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)

    const isi = await req.text()
    if (!isi || isi.length > MAKS_BASE64) return balas(413, { error: 'File terlalu besar untuk dikirim (maks. ±20 MB).' })
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(isi)) return balas(400, { error: 'Isi file tidak valid' })

    const nama = aman(String(k.nama ?? ''), 140).replace(new RegExp(`(\\.${ext})?$`, 'i'), '') || kunci.replace(':', ' ')
    const lama = (arsip.file ?? {}) as Record<string, { id?: string }>
    const kepala = {
      kunci: d.kunci,
      aksi: 'simpan',
      folder: [aman([spbu?.nama, spbu?.kode].filter(Boolean).join(' ') || 'SPBU'), `${tanggal.slice(0, 7)} ${BULAN[Number(tanggal.slice(5, 7)) - 1]}`, FOLDER[jenis]],
      nama: `${nama}.${ext}`,
      mime: MIME[ext],
      lama: k.simpanLama ? '' : (lama[ext]?.id ?? ''),
    }
    try {
      // Isi base64 disisipkan apa adanya (sudah diperiksa) supaya file besar tidak diurai ulang.
      const j = await panggil(d.url, `${JSON.stringify(kepala).slice(0, -1)},"isi":"${isi}"}`)
      const file = { ...lama, [ext]: { id: String(j.id ?? ''), nama: kepala.nama, url: String(j.url ?? '') } }
      const { error } = await admin
        .from('bbm_drive_arsip')
        .update({ file, tanggal, ...(k.terakhir ? { status: 'terkirim', galat: '' } : {}), updated_at: new Date().toISOString() })
        .eq('spbu_id', spbuId)
        .eq('kunci', kunci)
      if (error) throw new Error(error.message)
      return balas(200, { ok: true, url: j.url })
    } catch (e) {
      const galat = e instanceof Error ? e.message : String(e)
      await admin.from('bbm_drive_arsip').update({ status: 'gagal', galat: galat.slice(0, 300), updated_at: new Date().toISOString() }).eq('spbu_id', spbuId).eq('kunci', kunci)
      return balas(502, { error: galat })
    }
  }

  // ---------------------------------------------------------------- pengaturan (ABH)
  if (saya.role !== 'abh') return balas(403, { error: 'Hanya ABH yang dapat mengatur Google Drive.' })
  let b: Record<string, unknown>
  try {
    b = await req.json()
  } catch {
    return balas(400, { error: 'Data tidak valid' })
  }
  const spbuId = String(b.spbuId ?? '')
  const punya = await unit()
  if (!punya.has(spbuId)) return balas(403, { error: 'SPBU ini bukan unit Anda.' })
  const { data: kini } = await admin.from('bbm_drive').select('*').eq('spbu_id', spbuId).maybeSingle()
  const sejak = TANGGAL.test(String(b.sejak ?? '')) ? String(b.sejak) : null

  if (b.aksi === 'siapkan') {
    let kunci = kini?.kunci as string | undefined
    if (!kunci) {
      kunci = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('')
      const { error } = await admin.from('bbm_drive').insert({ spbu_id: spbuId, kunci, updated_by: uid })
      if (error) return balas(500, { error: error.message })
    }
    return balas(200, { ok: true, skrip: buatSkrip(kunci) })
  }

  if (b.aksi === 'sambung') {
    const url = String(b.url ?? '').trim()
    if (!URL_SKRIP.test(url)) return balas(400, { error: 'Alamat tidak cocok. Salin "URL aplikasi web" dari Google, diawali https://script.google.com/ dan diakhiri /exec.' })
    if (!kini?.kunci) return balas(400, { error: 'Salin skripnya dulu, baru tempel alamatnya.' })
    let j: Record<string, unknown>
    try {
      j = await panggil(url, JSON.stringify({ kunci: kini.kunci, aksi: 'tes' }))
    } catch (e) {
      return balas(400, { error: e instanceof Error ? e.message : String(e) })
    }
    const folder = /^https:\/\/drive\.google\.com\//.test(String(j.folderUrl ?? '')) ? String(j.folderUrl) : ''
    const isi = { url, kunci: kini.kunci, aktif: true, foto: b.foto !== false, folder_url: folder, terhubung_at: new Date().toISOString(), updated_at: new Date().toISOString(), updated_by: uid, ...(sejak ? { sejak } : {}) }
    const target = b.semua === true ? [...punya] : [spbuId]
    // SPBU lain yang sudah tersambung ke Drive lain tidak ditimpa.
    const { data: ada } = await admin.from('bbm_drive').select('spbu_id,aktif,url').in('spbu_id', target)
    const lewati = new Set((ada ?? []).filter((x: { spbu_id: string; aktif: boolean; url: string }) => x.spbu_id !== spbuId && x.aktif && x.url !== url).map((x: { spbu_id: string }) => x.spbu_id))
    const baris = target.filter((id) => !lewati.has(id)).map((id) => ({ spbu_id: id, ...isi }))
    const { error } = await admin.from('bbm_drive').upsert(baris, { onConflict: 'spbu_id' })
    if (error) return balas(500, { error: error.message })
    return balas(200, { ok: true, jumlah: baris.length, folderUrl: folder })
  }

  if (b.aksi === 'ubah') {
    const { error } = await admin.from('bbm_drive').update({ ...(typeof b.foto === 'boolean' ? { foto: b.foto } : {}), ...(sejak ? { sejak } : {}), updated_at: new Date().toISOString(), updated_by: uid }).eq('spbu_id', spbuId)
    return error ? balas(500, { error: error.message }) : balas(200, { ok: true })
  }

  if (b.aksi === 'putus') {
    // Kunci lama dibuang: skrip lama tidak bisa dipakai lagi dari HERMES. File di Drive tidak disentuh.
    const { error } = await admin.from('bbm_drive').delete().eq('spbu_id', spbuId)
    return error ? balas(500, { error: error.message }) : balas(200, { ok: true })
  }
  return balas(400, { error: 'Aksi tidak dikenal' })
})
