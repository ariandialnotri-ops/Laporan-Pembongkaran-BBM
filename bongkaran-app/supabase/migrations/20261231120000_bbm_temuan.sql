-- Temuan pengawas/ABH dengan PIC tindak lanjut (satu, beberapa, atau seluruh personil yang punya akun).
-- Alur: dikirim -> PIC menindaklanjuti -> semua PIC selesai = menunggu verifikasi -> ditutup atau dikembalikan.
-- Ditulis hanya lewat RPC: nama, akun, dan waktu di riwayat dicatat server.
create table public.bbm_temuan (
  spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
  id text not null check (id ~ '^tm_[a-z0-9_]{6,60}$'),
  tanggal date not null,
  shift smallint not null default 0 check (shift = 0),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  primary key (spbu_id, id)
);
create index bbm_temuan_tanggal on public.bbm_temuan (spbu_id, tanggal);
create trigger bbm_temuan_touch before update on public.bbm_temuan for each row execute function public.bbm_touch();
alter table public.bbm_temuan enable row level security;
revoke insert, update, truncate on public.bbm_temuan from anon, authenticated;
revoke select, delete on public.bbm_temuan from anon;
create policy "temuan baca" on public.bbm_temuan for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and (bbm_private.bbm_has_role('abh', 'pengawas') or (data -> 'pic') ? (select auth.uid())::text));
create policy "temuan hapus" on public.bbm_temuan for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh'));

create function public.bbm_temuan_kirim(p_spbu uuid, p_id text, p_isi jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_nama text;
  v_peran text;
  v_pic uuid[];
  v_sah uuid[];
  v_judul text := btrim(coalesce(p_isi ->> 'judul', ''));
  v_instruksi text := btrim(coalesce(p_isi ->> 'instruksi', ''));
  v_tenggat date := nullif(p_isi ->> 'tenggat', '')::date;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_uid uuid;
begin
  if p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) or not bbm_private.bbm_has_role('abh', 'pengawas') then
    raise exception 'Hanya ABH atau pengawas SPBU ini yang dapat mengirim temuan';
  end if;
  if length(v_judul) not between 5 and 200 then raise exception 'Isi judul temuan (5 sampai 200 huruf)'; end if;
  if length(v_instruksi) not between 10 and 1000 then raise exception 'Isi tindak lanjut yang diminta (10 sampai 1000 huruf)'; end if;
  if v_tenggat is null or v_tenggat < v_hari or v_tenggat > v_hari + 90 then raise exception 'Tenggat harus hari ini sampai 90 hari ke depan'; end if;
  if jsonb_typeof(p_isi -> 'pic') is distinct from 'array' then raise exception 'Pilih minimal satu PIC'; end if;
  select array_agg(distinct x::uuid) into v_pic from jsonb_array_elements_text(p_isi -> 'pic') x;
  select array_agg(m.user_id) into v_sah from public.bbm_members m where m.user_id = any (v_pic) and m.spbu_id = p_spbu and m.role <> 'abh';
  if v_pic is null or v_sah is null or cardinality(v_sah) <> cardinality(v_pic) then raise exception 'PIC harus personil SPBU ini yang punya akun'; end if;
  select nama, role into v_nama, v_peran from public.bbm_members where user_id = auth.uid();
  insert into public.bbm_temuan (spbu_id, id, tanggal, data) values (p_spbu, p_id, v_hari, jsonb_build_object(
    'judul', v_judul, 'detail', left(coalesce(p_isi ->> 'detail', ''), 1000), 'instruksi', v_instruksi, 'kategori', left(coalesce(p_isi ->> 'kategori', 'Lainnya'), 60),
    'tingkat', case when p_isi ->> 'tingkat' = 'tinggi' then 'tinggi' else 'sedang' end, 'tenggat', v_tenggat,
    'sumber', left(coalesce(p_isi ->> 'sumber', ''), 300), 'ke', case when p_isi ->> 'ke' ~ '^/[^/]' then left(p_isi ->> 'ke', 300) else '' end,
    'pic', to_jsonb(v_sah), 'picNama', (select jsonb_object_agg(m.user_id, jsonb_build_object('nama', coalesce(m.nama, m.email), 'peran', m.role)) from public.bbm_members m where m.user_id = any (v_sah)),
    'status', 'terbuka', 'riwayat', jsonb_build_array(jsonb_build_object('jenis', 'kirim', 'id', auth.uid(), 'nama', coalesce(v_nama, ''), 'peran', v_peran, 'at', now(), 'catatan', v_instruksi, 'foto', '[]'::jsonb))))
  on conflict do nothing;
  if not found then return p_id; end if;
  foreach v_uid in array v_sah loop
    if v_uid <> auth.uid() then
      perform bbm_private.bbm_notif_antre(p_spbu, null, v_uid, 'temuan', 'Temuan perlu Anda tindak lanjuti: ' || v_judul,
        array['Dari ' || coalesce(v_nama, 'pengawas'), 'Tindak lanjut: ' || left(v_instruksi, 300), 'Tenggat ' || to_char(v_tenggat, 'DD/MM/YYYY')], '/temuan/' || p_id, 'temuan:' || p_id || ':1');
    end if;
  end loop;
  return p_id;
end;
$$;

create function public.bbm_temuan_aksi(p_spbu uuid, p_id text, p_jenis text, p_catatan text, p_foto jsonb default '[]'::jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.bbm_temuan%rowtype;
  v_atas boolean := bbm_private.bbm_has_role('abh', 'pengawas');
  v_catatan text := btrim(coalesce(p_catatan, ''));
  v_nama text;
  v_peran text;
  v_riwayat jsonb;
  v_putaran int;
  v_status text;
  v_uid text;
  v_n int;
begin
  if p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) then raise exception 'Anda bukan anggota SPBU ini'; end if;
  select * into v from public.bbm_temuan where spbu_id = p_spbu and id = p_id for update;
  if not found or not (v_atas or (v.data -> 'pic') ? auth.uid()::text) then raise exception 'Temuan tidak ditemukan'; end if;
  if v.data ->> 'status' = 'ditutup' then raise exception 'Temuan sudah ditutup'; end if;
  if jsonb_typeof(coalesce(p_foto, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_foto, '[]'::jsonb)) > 6 then raise exception 'Maksimal 6 foto'; end if;
  if length(v_catatan) > 1000 then raise exception 'Catatan maksimal 1000 huruf'; end if;
  if p_jenis = 'tindak' then
    if not (v.data -> 'pic') ? auth.uid()::text then raise exception 'Hanya PIC yang mengisi tindak lanjut'; end if;
    if length(v_catatan) < 10 then raise exception 'Tulis tindak lanjut yang dilakukan (minimal 10 huruf)'; end if;
  elsif p_jenis in ('kembali', 'tutup') then
    if not v_atas then raise exception 'Hanya ABH atau pengawas yang dapat memverifikasi temuan'; end if;
    if length(v_catatan) < 5 then raise exception 'Tulis catatan verifikasi (minimal 5 huruf)'; end if;
  else
    raise exception 'Aksi tidak dikenal';
  end if;
  select nama, role into v_nama, v_peran from public.bbm_members where user_id = auth.uid();
  v_riwayat := (v.data -> 'riwayat') || jsonb_build_array(jsonb_build_object('jenis', p_jenis, 'id', auth.uid(), 'nama', coalesce(v_nama, ''), 'peran', v_peran, 'at', now(), 'catatan', v_catatan, 'foto', coalesce(p_foto, '[]'::jsonb)));
  -- Putaran tindak lanjut dihitung sejak terakhir dikembalikan.
  select coalesce(max(n), 0) into v_putaran from jsonb_array_elements(v_riwayat) with ordinality e(x, n) where x ->> 'jenis' = 'kembali';
  if p_jenis = 'tutup' then v_status := 'ditutup';
  elsif p_jenis = 'kembali' then v_status := 'dikembalikan';
  elsif not exists (select 1 from jsonb_array_elements_text(v.data -> 'pic') p where not exists (
      select 1 from jsonb_array_elements(v_riwayat) with ordinality e(x, n) where n > v_putaran and x ->> 'jenis' = 'tindak' and x ->> 'id' = p)) then v_status := 'menunggu';
  else v_status := 'dikerjakan';
  end if;
  update public.bbm_temuan set data = v.data || jsonb_build_object('riwayat', v_riwayat, 'status', v_status) where spbu_id = p_spbu and id = p_id;
  v_n := jsonb_array_length(v_riwayat);
  if v_status = 'menunggu' and v.data #>> '{riwayat,0,id}' <> auth.uid()::text then
    perform bbm_private.bbm_notif_antre(p_spbu, null, (v.data #>> '{riwayat,0,id}')::uuid, 'temuan', 'Temuan menunggu verifikasi Anda: ' || (v.data ->> 'judul'),
      array['Semua PIC sudah menindaklanjuti', 'Terakhir oleh ' || coalesce(v_nama, ''), left(v_catatan, 300)], '/temuan/' || p_id, 'temuan:' || p_id || ':' || v_n);
  elsif p_jenis = 'kembali' then
    for v_uid in select jsonb_array_elements_text(v.data -> 'pic') loop
      perform bbm_private.bbm_notif_antre(p_spbu, null, v_uid::uuid, 'temuan', 'Tindak lanjut dikembalikan: ' || (v.data ->> 'judul'),
        array['Oleh ' || coalesce(v_nama, ''), 'Catatan: ' || left(v_catatan, 300)], '/temuan/' || p_id, 'temuan:' || p_id || ':' || v_n);
    end loop;
  end if;
  return v_status;
end;
$$;
revoke execute on function public.bbm_temuan_kirim(uuid, text, jsonb) from public, anon;
revoke execute on function public.bbm_temuan_aksi(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.bbm_temuan_kirim(uuid, text, jsonb) to authenticated;
grant execute on function public.bbm_temuan_aksi(uuid, text, text, text, jsonb) to authenticated;
