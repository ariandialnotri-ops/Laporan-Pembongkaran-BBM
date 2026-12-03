// Notifikasi email HERMES (Gmail SMTP). Dipanggil pg_cron dengan header x-notif-key (rahasia Vault 'bbm_notif_key').
//   { aksi: 'kirim' }                -> kirim antrean bbm_notif_antrian (maks 40 per panggilan)
//   { aksi: 'ringkasan', jam: 6|7|14|22 } -> susun ringkasan tugas per anggota lalu kirim
//       jam 7  : pengawas, ABH, admin/cashier
//       jam 6/14/22 : kepala shift, security, cleaning service yang jadwal shift-nya mulai sekitar jam itu
//                     (tanpa jadwal: hanya jam 6)
//   { aksi: 'uji', email }           -> kirim email uji ke satu anggota
// Rahasia fungsi: GMAIL_USER, GMAIL_APP_PASSWORD (App Password akun Google), opsional APP_URL.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

const balas = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const APP = (Deno.env.get('APP_URL') ?? 'https://laporan-pembongkaran-bbm.vercel.app').replace(/\/$/, '')
const PERAN_LABEL: Record<string, string> = { abh: 'ABH', pengawas: 'Pengawas', kashift: 'Kepala Shift', security: 'Security', cs: 'Cleaning Service', admin: 'Admin / Cashier', operator: 'Operator' }

/** Jam mulai kode shift Timeshift (cadangan bila jadwal tidak menyimpan tabel kode). */
const MULAI: Record<string, string> = {
  N1: '08:00', I: '06:00', II: '14:00', III: '22:00', '1a': '05:00', '1b': '06:00', '1c': '06:00', '1d': '07:00', '1e': '07:00', '1f': '07:00', '1g': '07:00', '1h': '07:00', '1i': '08:00',
  MS2: '09:00', MS3: '10:00', MS4: '11:00', MS5: '12:00', MS6: '15:00', MS7: '16:00', MS8: '17:00', MS9: '18:00', MS10: '00:00', MS11: '07:30', MS12: '11:00', MS13: '12:00', MS14: '12:00', MS15: '13:00', MS16: '13:00',
  LS1: '06:00', LS2: '07:00', LS3: '08:00', LS4: '09:00', LS5: '18:00', LS6: '19:00', LS7: '06:00', LS8: '06:30', LS9: '11:00', LS10: '22:00', LS11: '06:00', LS12: '07:00', LS13: '06:00', LS14: '07:00', LS15: '07:00',
}
const SELESAI: Record<string, string> = { N1: '16:00', I: '14:00', II: '22:00', III: '06:00', MS2: '17:00', LS1: '18:00', LS5: '06:00' }

/** Waktu WIB sekarang sebagai komponen. */
function wib(offsetHari = 0) {
  const d = new Date(Date.now() + 7 * 3600_000 + offsetHari * 86400_000)
  const iso = d.toISOString().slice(0, 10)
  return { iso, jam: d.getUTCHours(), hari: d.getUTCDate(), bulan: iso.slice(0, 7) }
}
const tgl = (iso: string) => iso.split('-').reverse().join('/')
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

interface Item {
  judul: string
  detail?: string
  ke: string
  penting?: boolean
}

function html(nama: string, pembuka: string, items: Item[], penutup = '') {
  const daftar = items
    .map(
      (i) => `<tr><td style="padding:10px 12px;border-bottom:1px solid #e6ebf3">
<div style="font-weight:700;color:${i.penting ? '#c62828' : '#1b2537'};font-size:14px">${esc(i.judul)}</div>
${i.detail ? `<div style="color:#5a6680;font-size:12px;margin-top:2px">${esc(i.detail)}</div>` : ''}
</td><td style="padding:10px 12px;border-bottom:1px solid #e6ebf3;text-align:right;white-space:nowrap"><a href="${APP}${i.ke}" style="color:#0b3c99;font-weight:700;font-size:13px;text-decoration:none">Buka &rsaquo;</a></td></tr>`,
    )
    .join('')
  return `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fb;padding:20px 0"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #d5ddea">
<tr><td style="background:#0b2a6b;padding:18px 20px;color:#fff"><div style="font-size:11px;letter-spacing:1px;color:#9de65a;font-weight:700">HERMES</div><div style="font-size:18px;font-weight:700">${esc(pembuka)}</div></td></tr>
<tr><td style="padding:16px 20px 4px;color:#1b2537;font-size:14px">Halo ${esc(nama)},</td></tr>
<tr><td style="padding:4px 8px"><table width="100%" cellpadding="0" cellspacing="0">${daftar}</table></td></tr>
<tr><td style="padding:14px 20px;color:#5a6680;font-size:12px">${esc(penutup)}<br>Email otomatis dari aplikasi HERMES. <a href="${APP}" style="color:#0b3c99">Buka aplikasi</a></td></tr>
</table></td></tr></table></body></html>`
}

async function kirimAntrean(admin: SupabaseClient) {
  const user = Deno.env.get('GMAIL_USER')
  const pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!user || !pass) return { terkirim: 0, catatan: 'GMAIL_USER / GMAIL_APP_PASSWORD belum diisi' }
  // Email yang menunggu lebih dari 12 jam (mis. sebelum Gmail diatur) tidak dikirim lagi: sudah basi.
  await admin.from('bbm_notif_antrian').update({ percobaan: 3, gagal: 'kedaluwarsa' }).is('dikirim', null).lt('dibuat', new Date(Date.now() - 12 * 3600_000).toISOString())
  const { data: rows, error } = await admin.from('bbm_notif_antrian').select('*').is('dikirim', null).lt('percobaan', 3).order('dibuat').limit(40)
  if (error) throw error
  if (!rows?.length) return { terkirim: 0 }
  const smtp = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } } })
  let terkirim = 0
  try {
    for (const r of rows) {
      const isi = r.isi as { html?: string; baris?: string[]; ke?: string; nama?: string }
      const badan = isi.html ?? html(isi.nama ?? '', r.subjek, [{ judul: r.subjek, detail: (isi.baris ?? []).filter(Boolean).join(' · '), ke: isi.ke ?? '/' }])
      // Klaim baris dulu agar pemanggilan yang berbarengan tidak mengirim email yang sama dua kali.
      const { data: klaim } = await admin.from('bbm_notif_antrian').update({ dikirim: new Date().toISOString(), gagal: null }).eq('id', r.id).is('dikirim', null).select('id')
      if (!klaim?.length) continue
      try {
        await smtp.send({ from: `HERMES <${user}>`, to: r.email, subject: `[HERMES] ${r.subjek}`, html: badan, content: 'auto' })
        terkirim++
      } catch (e) {
        await admin.from('bbm_notif_antrian').update({ dikirim: null, percobaan: r.percobaan + 1, gagal: String(e).slice(0, 300) }).eq('id', r.id)
      }
    }
  } finally {
    await smtp.close()
  }
  return { terkirim }
}

type Anggota = { user_id: string; email: string; nama: string | null; role: string; spbu_id: string | null }

async function susunRingkasan(admin: SupabaseClient, jam: number) {
  const kini = wib()
  // Hari operasional (06:00-05:59): ringkasan jam 22 & 6 tetap memakai tanggal hari itu.
  const hari = kini.iso
  const kemarin = wib(-1).iso
  const kantor = jam === 7
  const peran = kantor ? ['pengawas', 'abh', 'admin'] : ['kashift', 'security', 'cs']

  const { data: semua } = await admin.from('bbm_members').select('user_id,email,nama,role,spbu_id').eq('notif_email', true).in('role', peran)
  const anggota = ((semua ?? []) as Anggota[]).filter((m) => m.email && !/\.(test|local)$/i.test(m.email))
  if (!anggota.length) return 0
  const { data: abhSpbu } = await admin.from('bbm_abh_spbu').select('user_id,spbu_id')
  const spbuDari = (m: Anggota) => (m.role === 'abh' ? (abhSpbu ?? []).filter((a) => a.user_id === m.user_id).map((a) => a.spbu_id as string) : m.spbu_id ? [m.spbu_id] : [])
  const spbuIds = [...new Set(anggota.flatMap(spbuDari))]

  const cache = new Map<string, Awaited<ReturnType<typeof muatSpbu>>>()
  for (const id of spbuIds) cache.set(id, await muatSpbu(admin, id, hari, kemarin))

  let n = 0
  for (const m of anggota) {
    const items: Item[] = []
    let jadwalTeks = ''
    let ikut = kantor
    for (const sid of spbuDari(m)) {
      const d = cache.get(sid)
      if (!d) continue
      const label = spbuDari(m).length > 1 ? `${d.nama}: ` : ''
      // Jadwal hari ini (personil yang ditautkan ke akun ini).
      const p = d.personil.find((x) => x.akunId === m.user_id)
      const kode = p ? d.roster?.[p.id]?.[String(Number(hari.slice(8)))] : undefined
      const mulai = kode ? (d.kodeJam?.[kode]?.mulai ?? MULAI[kode]) : undefined
      if (kode) jadwalTeks = `Jadwal Anda hari ini: ${kode}${mulai ? ` (${mulai.replace(':', '.')}${d.kodeJam?.[kode]?.selesai || SELESAI[kode] ? '-' + (d.kodeJam?.[kode]?.selesai ?? SELESAI[kode]).replace(':', '.') : ''})` : ' (libur)'}`
      if (!kantor) {
        if (mulai) {
          const h = Number(mulai.slice(0, 2))
          const rel = (h - jam + 24) % 24
          ikut = ikut || rel <= 5 || rel === 23
        } else if (!kode && jam === 6) ikut = true
      }
      items.push(...itemPeran(m, d, label, hari, kemarin))
    }
    if (!ikut || !items.length) continue
    const nama = m.nama || m.email
    const judul = kantor ? 'Ringkasan tugas pagi ini' : `Ringkasan sebelum shift (${String(jam).padStart(2, '0')}.00)`
    const isi = { html: html(nama, judul, items, `${jadwalTeks ? jadwalTeks + '. ' : ''}Peran: ${PERAN_LABEL[m.role] ?? m.role}.`), nama }
    const { error } = await admin
      .from('bbm_notif_antrian')
      .upsert({ spbu_id: spbuDari(m)[0] ?? null, user_id: m.user_id, email: m.email, jenis: 'ringkasan', subjek: `${judul}: ${items.length} hal perlu perhatian`, isi, kunci: `ringkasan:${hari}:${jam}` }, { onConflict: 'user_id,kunci', ignoreDuplicates: true })
    if (!error) n++
  }
  return n
}

async function muatSpbu(admin: SupabaseClient, id: string, hari: string, kemarin: string) {
  const bulan = hari.slice(0, 7)
  const tigaPuluh = new Date(Date.now() - 30 * 86400_000).toISOString()
  const [spbu, set, jadwal, reports, insiden, petty, stok, apar, gts] = await Promise.all([
    admin.from('bbm_spbu').select('nama').eq('id', id).maybeSingle(),
    admin.from('bbm_settings').select('value').eq('spbu_id', id).maybeSingle(),
    admin.from('bbm_jadwal').select('data').eq('spbu_id', id).eq('id', bulan).maybeSingle(),
    admin.from('bbm_reports').select('id,status,summary,created_at').eq('spbu_id', id).gte('created_at', tigaPuluh),
    admin.from('bbm_daily').select('id,tanggal,data').eq('spbu_id', id).eq('kind', 'insiden').gte('tanggal', new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10)),
    admin.from('bbm_petty').select('id,no,status,total,data,created_by').eq('spbu_id', id).gte('tanggal', new Date(Date.now() - 92 * 86400_000).toISOString().slice(0, 10)),
    admin.from('bbm_daily').select('shift').eq('spbu_id', id).eq('kind', 'stok').eq('tanggal', kemarin),
    admin.from('bbm_daily').select('data').eq('spbu_id', id).eq('kind', 'apar').gte('tanggal', `${bulan}-01`),
    admin.from('bbm_gts').select('slot,jenis').eq('spbu_id', id).eq('tanggal', kemarin),
  ])
  const s = (set.data?.value ?? {}) as Record<string, unknown>
  const unit = [...((s.apar as { id: string; kode: string; kedaluwarsa?: string; periksaInstansi?: string; cadangan?: boolean }[]) ?? []), ...((s.apab as { id: string; kode: string; kedaluwarsa?: string; periksaInstansi?: string; cadangan?: boolean }[]) ?? [])]
  const diperiksa = new Set((apar.data ?? []).flatMap((r) => ((r.data as { units?: { unitId: string }[] }).units ?? []).map((u) => u.unitId)))
  const slotLengkap = new Set<number>()
  for (let sl = 0; sl < 12; sl++) {
    const xs = (gts.data ?? []).filter((g) => g.slot === sl)
    if (xs.some((g) => g.jenis === 'JBT') && xs.some((g) => g.jenis === 'JBKP')) slotLengkap.add(sl)
  }
  return {
    nama: (spbu.data?.nama as string) ?? 'SPBU',
    personil: ((s.personil as { id: string; akunId?: string }[]) ?? []).filter((p) => p.akunId),
    roster: (jadwal.data?.data as { roster?: Record<string, Record<string, string>> })?.roster,
    kodeJam: (jadwal.data?.data as { kode?: Record<string, { mulai?: string; selesai?: string }> })?.kode,
    nozzles: ((s.nozzles as { nama: string; teraTanggal?: string }[]) ?? []),
    unit,
    belumApar: unit.filter((u) => !u.cadangan && !diperiksa.has(u.id)),
    reports: (reports.data ?? []) as { id: string; status: string; summary: Record<string, unknown>; created_at: string }[],
    insiden: (insiden.data ?? []) as { id: string; tanggal: string; data: Record<string, unknown> }[],
    petty: (petty.data ?? []) as { id: string; no: string; status: string; total: number; data: Record<string, unknown>; created_by: string }[],
    stokKemarin: new Set((stok.data ?? []).map((r) => r.shift as number)),
    slotTerlewat: 12 - slotLengkap.size,
  }
}

const tambahBulan = (iso: string | undefined, n: number) => {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 10)
}

function itemPeran(m: Anggota, d: Awaited<ReturnType<typeof muatSpbu>>, label: string, hari: string, kemarin: string): Item[] {
  const out: Item[] = []
  const r = m.role
  const ttdKey: Record<string, string> = { kashift: 'penerima', security: 'security', pengawas: 'pengawas', abh: 'abh' }
  // Berita Acara yang menunggu tanda tangan peran ini.
  if (ttdKey[r]) {
    const ba = d.reports.filter((x) => x.status !== 'draft' && ((x.summary?.ttdKurang as string[]) ?? []).includes(ttdKey[r]))
    if (ba.length) out.push({ judul: `${label}Tanda tangan Berita Acara bongkaran (${ba.length})`, detail: ba.slice(0, 3).map((x) => `${x.summary?.produk ?? '-'} ${x.summary?.nopol ?? ''}`).join('; '), ke: '/laporan/bongkaran', penting: true })
  }
  // Stop penyaluran manual yang masih berjalan.
  const henti = d.insiden.filter((x) => x.data.henti && !(x.data.henti as { selesai?: string }).selesai)
  if (henti.length && r !== 'admin') out.push({ judul: `${label}Stop penyaluran masih berjalan (${henti.length})`, detail: henti.map((x) => ((x.data.henti as { produk?: string[] }).produk ?? []).join(', ')).join('; '), ke: '/stop-penyaluran', penting: true })
  // Tindak lanjut lapor kejadian sebagai PIC.
  const pic = d.insiden.filter((x) => x.data.picId === m.user_id && x.data.status !== 'selesai')
  if (pic.length) out.push({ judul: `${label}Tindak lanjut lapor kejadian sebagai PIC (${pic.length})`, detail: pic.slice(0, 3).map((x) => String(x.data.kategori ?? '-')).join('; '), ke: '/laporan/insiden', penting: true })

  if (r === 'kashift' || r === 'pengawas' || r === 'abh') {
    const draf = d.reports.filter((x) => x.status === 'draft' && Date.now() - Date.parse(x.created_at) < 3 * 86400_000)
    if (draf.length) out.push({ judul: `${label}Form bongkaran belum ditutup (${draf.length})`, detail: draf.slice(0, 3).map((x) => `${x.summary?.produk ?? '-'} ${x.summary?.nopol ?? ''}`).join('; '), ke: '/input/bongkar' })
    const kurang = [1, 2, 3].filter((s) => !d.stokKemarin.has(s))
    if (kurang.length) out.push({ judul: `${label}Stok awal shift kemarin belum diisi`, detail: `${tgl(kemarin)}: shift ${kurang.join(', ')}`, ke: '/stok' })
  }
  if (r === 'pengawas' || r === 'abh') {
    const tanpaPic = d.insiden.filter((x) => !x.data.henti && !x.data.picId && x.data.status !== 'selesai')
    if (tanpaPic.length) out.push({ judul: `${label}Lapor kejadian belum punya PIC (${tanpaPic.length})`, ke: '/laporan/insiden' })
    const temuan = d.reports.filter((x) => x.status === 'anomali' && Date.now() - Date.parse(x.created_at) < 2 * 86400_000)
    if (temuan.length) out.push({ judul: `${label}Bongkaran ditutup dengan temuan (${temuan.length})`, detail: temuan.map((x) => `${x.summary?.produk ?? '-'} ${x.summary?.nopol ?? ''}`).join('; '), ke: '/laporan/bongkaran', penting: true })
    const batas = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10)
    const tera = d.nozzles.filter((n) => { const s = tambahBulan(n.teraTanggal, 12); return !s || s <= batas })
    if (tera.length) out.push({ judul: `${label}Tera metrologi nozzle habis / ≤ 30 hari (${tera.length})`, detail: tera.map((n) => `Nozzle ${n.nama}`).join(', '), ke: '/pengaturan/nozzle' })
    const isi = d.unit.filter((u) => u.kedaluwarsa && u.kedaluwarsa <= batas)
    if (isi.length) out.push({ judul: `${label}Isi ulang APAR/APAB lewat / ≤ 30 hari (${isi.length})`, detail: isi.map((u) => u.kode).join(', '), ke: '/apar' })
    const ins = d.unit.filter((u) => { const s = tambahBulan(u.periksaInstansi, 12); return !s || s <= batas })
    if (ins.length) out.push({ judul: `${label}Sertifikat pemeriksaan APAR/APAB lewat / ≤ 30 hari (${ins.length})`, detail: ins.map((u) => u.kode).join(', '), ke: '/apar' })
  }
  if ((r === 'security' || r === 'pengawas' || r === 'abh' || r === 'kashift') && d.belumApar.length && Number(hari.slice(8)) >= 20)
    out.push({ judul: `${label}APAR/APAB belum diperiksa bulan ini (${d.belumApar.length})`, detail: d.belumApar.slice(0, 6).map((u) => u.kode).join(', '), ke: '/apar' })
  if (r === 'security' && d.slotTerlewat > 0) out.push({ judul: `${label}Sampling subsidi kemarin belum lengkap`, detail: `${tgl(kemarin)}: ${d.slotTerlewat} dari 12 slot tanpa JBT & JBKP lengkap`, ke: '/gts' })
  if (r === 'cs') out.push({ judul: `${label}Checklist housekeeping hari ini`, detail: `${tgl(hari)}: isi checklist kebersihan sesuai jadwal`, ke: '/ops?kategori=hk' })
  if (r === 'admin') {
    const tunggu = d.petty.filter((x) => x.status === 'Menunggu Admin')
    if (tunggu.length) out.push({ judul: `${label}Petty cash menunggu persetujuan Anda (${tunggu.length})`, detail: tunggu.slice(0, 3).map((x) => x.no).join(', '), ke: '/finance/petty/pengajuan', penting: true })
    const real = d.petty.filter((x) => x.status === 'Disetujui' && !x.data.realisasi)
    if (real.length) out.push({ judul: `${label}Petty cash disetujui belum direalisasi (${real.length})`, detail: real.slice(0, 3).map((x) => x.no).join(', '), ke: '/finance/petty/realisasi' })
  }
  if (r === 'abh') {
    const tunggu = d.petty.filter((x) => x.status === 'Menunggu ABH')
    if (tunggu.length) out.push({ judul: `${label}Petty cash menunggu persetujuan ABH (${tunggu.length})`, detail: tunggu.slice(0, 3).map((x) => x.no).join(', '), ke: '/finance/petty/pengajuan', penting: true })
  }
  const settle = d.petty.filter((x) => x.created_by === m.user_id && x.status === 'Disetujui' && (x.data.jenis ?? 'pengadaan') === 'pengadaan' && !x.data.settlement && !x.data.realisasi)
  if (settle.length) out.push({ judul: `${label}Settlement petty cash Anda (${settle.length})`, detail: settle.slice(0, 3).map((x) => x.no).join(', '), ke: '/finance/petty/pengajuan' })
  return out
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return balas(405, { error: 'Metode tidak didukung' })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: cocok } = await admin.rpc('bbm_notif_kunci_cocok', { p_key: req.headers.get('x-notif-key') ?? '' })
  if (cocok !== true) return balas(401, { error: 'Tidak diizinkan' })
  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    /* body kosong */
  }
  try {
    if (body.aksi === 'ringkasan') {
      const jam = Number(body.jam)
      if (![6, 7, 14, 22].includes(jam)) return balas(400, { error: 'jam tidak valid' })
      const disusun = await susunRingkasan(admin, jam)
      return balas(200, { disusun, ...(await kirimAntrean(admin)) })
    }
    if (body.aksi === 'uji') {
      const email = String(body.email ?? '').toLowerCase()
      const { data: m } = await admin.from('bbm_members').select('user_id,email,nama,spbu_id').ilike('email', email).maybeSingle()
      if (!m) return balas(404, { error: 'Anggota tidak ditemukan' })
      await admin.from('bbm_notif_antrian').insert({
        spbu_id: m.spbu_id,
        user_id: m.user_id,
        email: m.email,
        jenis: 'uji',
        subjek: 'Uji notifikasi email',
        isi: { nama: m.nama, html: html(m.nama || m.email, 'Uji notifikasi email', [{ judul: 'Notifikasi email HERMES sudah aktif', detail: 'Anda akan menerima ringkasan tugas dan pemberitahuan kejadian penting di email ini.', ke: '/' }]) },
        kunci: `uji:${Date.now()}`,
      })
    }
    return balas(200, await kirimAntrean(admin))
  } catch (e) {
    return balas(500, { error: String(e) })
  }
})
