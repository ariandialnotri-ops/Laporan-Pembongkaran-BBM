-- Lupa kata sandi: kode 6 angka dikirim ke email (edge function bbm-lupa), berlaku 15 menit, maksimal 5 kali salah.
-- Hanya hash kode yang disimpan. Batas: 1 kode per menit dan 5 kode per 24 jam per akun. Hanya service role yang memanggil.
create table bbm_private.bbm_lupa_sandi (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  hash text not null,
  dibuat timestamptz not null default now(),
  salah int not null default 0,
  dipakai timestamptz
);
create index bbm_lupa_sandi_user on bbm_private.bbm_lupa_sandi (user_id, dibuat desc);
alter table bbm_private.bbm_lupa_sandi enable row level security;
revoke all on bbm_private.bbm_lupa_sandi from public, anon, authenticated;

-- Kode baru untuk anggota dengan email ini; tanpa baris bila email bukan anggota atau batas permintaan tercapai.
create function public.bbm_lupa_minta(p_email text) returns table (kode text, email text, nama text)
language plpgsql security definer set search_path to ''
as $function$
declare
  v_user uuid;
  v_nama text;
  v_email text;
  v_kode text;
begin
  select u.id, u.email, m.nama into v_user, v_email, v_nama
    from auth.users u join public.bbm_members m on m.user_id = u.id
    where lower(u.email) = lower(btrim(p_email)) for update of u;
  if v_user is null then return; end if;
  delete from bbm_private.bbm_lupa_sandi l where l.user_id = v_user and l.dibuat < now() - interval '1 day';
  if (select count(*) >= 5 or coalesce(max(l.dibuat) > now() - interval '1 minute', false) from bbm_private.bbm_lupa_sandi l where l.user_id = v_user) then
    return;
  end if;
  v_kode := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
  insert into bbm_private.bbm_lupa_sandi (user_id, hash) values (v_user, extensions.crypt(v_kode, extensions.gen_salt('bf', 8)));
  return query select v_kode, v_email, coalesce(v_nama, v_email);
end;
$function$;

-- Tukar kode dengan id pengguna (sekali pakai) dan keluarkan semua sesi lama; null bila kode salah/kedaluwarsa.
create function public.bbm_lupa_tukar(p_email text, p_kode text) returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare
  v bbm_private.bbm_lupa_sandi%rowtype;
begin
  select l.* into v from bbm_private.bbm_lupa_sandi l join auth.users u on u.id = l.user_id
    where lower(u.email) = lower(btrim(p_email)) order by l.dibuat desc, l.id desc limit 1 for update of l;
  if v.id is null or v.dipakai is not null or v.salah >= 5 or v.dibuat < now() - interval '15 minutes' then return null; end if;
  if extensions.crypt(coalesce(p_kode, ''), v.hash) <> v.hash then
    update bbm_private.bbm_lupa_sandi set salah = salah + 1 where id = v.id;
    return null;
  end if;
  update bbm_private.bbm_lupa_sandi set dipakai = now() where id = v.id;
  delete from auth.sessions where user_id = v.user_id;
  return v.user_id;
end;
$function$;
revoke execute on function public.bbm_lupa_minta(text) from public, anon, authenticated;
revoke execute on function public.bbm_lupa_tukar(text, text) from public, anon, authenticated;
grant execute on function public.bbm_lupa_minta(text) to service_role;
grant execute on function public.bbm_lupa_tukar(text, text) to service_role;
