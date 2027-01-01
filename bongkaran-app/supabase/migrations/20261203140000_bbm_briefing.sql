-- Operation > Briefing Pergantian Shift: satu catatan per tanggal & shift (id 'YYYY-MM-DD_<1-3>').
-- data = {no, dipimpin, dicatat, peserta[], materi, pertaminaWay, operator[], foto[], terkirimAt, fotoTerkirim}.
-- Setelah PDF dikirim ke grup WhatsApp, foto dihapus dari penyimpanan; catatan tetap sebagai bukti di kalender.
-- Baca: ABH, pengawas, kepala shift. Tulis: kepala shift & ABH. Hapus: ABH.
create table if not exists public.bbm_briefing (
  spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
  id text not null check (id ~ '^\d{4}-\d{2}-\d{2}_[1-3]$'),
  tanggal date not null,
  shift smallint not null check (shift between 1 and 3),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  primary key (spbu_id, id),
  unique (spbu_id, tanggal, shift)
);
create index if not exists bbm_briefing_spbu_tanggal_idx on public.bbm_briefing (spbu_id, tanggal desc);
drop trigger if exists bbm_briefing_touch on public.bbm_briefing;
create trigger bbm_briefing_touch before update on public.bbm_briefing for each row execute function public.bbm_touch();
drop trigger if exists bbm_0_revisi_dev on public.bbm_briefing;
create trigger bbm_0_revisi_dev before update on public.bbm_briefing for each row execute function bbm_private.bbm_revisi_dev('data');
alter table public.bbm_briefing enable row level security;

drop policy if exists "briefing baca" on public.bbm_briefing;
create policy "briefing baca" on public.bbm_briefing for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift'));
drop policy if exists "briefing tambah" on public.bbm_briefing;
create policy "briefing tambah" on public.bbm_briefing for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'kashift'));
drop policy if exists "briefing ubah" on public.bbm_briefing;
create policy "briefing ubah" on public.bbm_briefing for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'kashift'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'kashift'));
drop policy if exists "briefing hapus" on public.bbm_briefing;
create policy "briefing hapus" on public.bbm_briefing for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh'));

-- Foto briefing boleh dihapus kepala shift mana pun (dihapus otomatis setelah PDF dikirim ke WA).
alter policy "bbm evidence hapus" on storage.objects using (
  bucket_id = 'bbm-evidence'
  and bbm_private.bbm_foto_boleh(name)
  and (split_part(name, '/', 2) not like 'wbs-%' or bbm_private.bbm_has_role('abh'))
  and (bbm_private.bbm_has_role('abh', 'pengawas') or owner_id = (select auth.uid())::text
       or (split_part(name, '/', 2) like 'briefing-%' and bbm_private.bbm_has_role('kashift')))
  and not bbm_private.bbm_foto_laporan_selesai(name));
