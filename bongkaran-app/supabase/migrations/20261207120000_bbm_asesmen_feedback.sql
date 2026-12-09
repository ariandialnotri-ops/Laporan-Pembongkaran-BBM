-- Asesmen SOP SPBU (25 soal per jabatan, sekali per bulan, lulus >= 80) dan 360 feedback anonim.

-- ---------- Asesmen ----------
-- Bentuk sama dengan catatan lain (id, tanggal, shift, data). id = 'YYYY-MM_<user_id>', tanggal = tanggal 1 bulan itu,
-- shift = 0. Satu percobaan per bulan: tidak ada policy update, jadi nilai pertama yang tersimpan berlaku.
-- Baca: pemilik, ABH, pengawas. Tambah: personil sendiri (bukan ABH). Hapus (reset percobaan): ABH.
create table if not exists public.bbm_asesmen (
  spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
  id text not null,
  tanggal date not null check (extract(day from tanggal) = 1),
  shift smallint not null default 0 check (shift = 0),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid not null default auth.uid(),
  primary key (spbu_id, id),
  unique (spbu_id, tanggal, created_by),
  check (id = to_char(tanggal, 'YYYY-MM') || '_' || created_by::text)
);
create index if not exists bbm_asesmen_spbu_tanggal_idx on public.bbm_asesmen (spbu_id, tanggal desc);
alter table public.bbm_asesmen enable row level security;

drop policy if exists "asesmen baca" on public.bbm_asesmen;
create policy "asesmen baca" on public.bbm_asesmen for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya())
         and (created_by = (select auth.uid()) or bbm_private.bbm_has_role('abh', 'pengawas')));
drop policy if exists "asesmen tambah" on public.bbm_asesmen;
create policy "asesmen tambah" on public.bbm_asesmen for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya())
              and created_by = (select auth.uid())
              and not bbm_private.bbm_has_role('abh'));
drop policy if exists "asesmen hapus" on public.bbm_asesmen;
create policy "asesmen hapus" on public.bbm_asesmen for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh'));

-- ---------- 360 feedback ----------
-- Satu penilaian per penilai -> yang dinilai per bulan. Baris hanya terbaca oleh penilainya sendiri;
-- rekap (tanpa identitas penilai) lewat fungsi bbm_feedback_rekap.
create table if not exists public.bbm_feedback360 (
  spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
  bulan date not null check (extract(day from bulan) = 1),
  penilai uuid not null default auth.uid(),
  dinilai uuid not null,
  hubungan text not null check (hubungan in ('atasan', 'rekan', 'bawahan')),
  skor jsonb not null,
  komentar text not null default '' check (length(komentar) <= 500),
  created_at timestamptz not null default now(),
  primary key (spbu_id, bulan, penilai, dinilai),
  check (penilai <> dinilai)
);
alter table public.bbm_feedback360 enable row level security;

drop policy if exists "feedback baca sendiri" on public.bbm_feedback360;
create policy "feedback baca sendiri" on public.bbm_feedback360 for select to authenticated
  using (penilai = (select auth.uid()));
drop policy if exists "feedback tambah" on public.bbm_feedback360;
create policy "feedback tambah" on public.bbm_feedback360 for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya())
              and penilai = (select auth.uid())
              and exists (select 1 from public.bbm_members m where m.user_id = dinilai and m.spbu_id = bbm_feedback360.spbu_id and m.role <> 'abh'));

-- Rekap rata-rata per kompetensi untuk satu bulan. ABH: semua personil. Lainnya: hanya diri sendiri,
-- dan hanya bila sudah dinilai minimal 2 orang (agar penilai tidak bisa ditebak). Komentar diacak urutannya.
create or replace function public.bbm_feedback_rekap(p_spbu uuid, p_bulan date)
returns table (dinilai uuid, n int, rata jsonb, rata_total numeric, komentar text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  v_abh boolean;
begin
  if p_spbu not in (select bbm_private.bbm_spbu_saya()) then
    raise exception 'Anda tidak berhak melihat rekap SPBU ini.';
  end if;
  v_abh := bbm_private.bbm_has_role('abh');
  return query
  with f as (
    select x.dinilai, x.skor, x.komentar from public.bbm_feedback360 x
    where x.spbu_id = p_spbu and x.bulan = p_bulan and (v_abh or x.dinilai = auth.uid())
  ), k as (
    select f.dinilai, e.key, avg((e.value)::numeric) as r
    from f, jsonb_each_text(f.skor) e
    where e.value ~ '^[1-5]$'
    group by f.dinilai, e.key
  ), agg as (
    select f.dinilai, count(*)::int as n,
           array_remove(array_agg(nullif(btrim(f.komentar), '') order by random()), null) as komentar
    from f group by f.dinilai
  )
  select a.dinilai, a.n,
         coalesce((select jsonb_object_agg(k.key, round(k.r, 2)) from k where k.dinilai = a.dinilai), '{}'::jsonb),
         (select round(avg(k.r), 2) from k where k.dinilai = a.dinilai),
         a.komentar
  from agg a
  where v_abh or a.n >= 2;
end;
$$;
revoke execute on function public.bbm_feedback_rekap(uuid, date) from public, anon;
grant execute on function public.bbm_feedback_rekap(uuid, date) to authenticated;
