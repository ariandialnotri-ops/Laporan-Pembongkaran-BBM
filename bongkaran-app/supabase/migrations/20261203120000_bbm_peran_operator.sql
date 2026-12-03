-- Peran baru: operator (absensi, jadwal, laporan insiden & stop penyaluran).
alter table public.bbm_members drop constraint bbm_members_role_check;
alter table public.bbm_members add constraint bbm_members_role_check
  check (role = any (array['abh', 'pengawas', 'kashift', 'security', 'cs', 'admin', 'operator']));

create or replace function public.bbm_add_member(p_email text, p_nama text, p_role text, p_spbu uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id uuid;
  v_email text;
  v_lama uuid;
  v_peran text;
begin
  if not bbm_private.bbm_is_pengawas() or p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) then
    raise exception 'Hanya ABH SPBU ini yang dapat menambah anggota';
  end if;
  if p_role not in ('abh', 'pengawas', 'kashift', 'security', 'cs', 'admin', 'operator') then
    raise exception 'Peran tidak valid';
  end if;
  select id, email into v_id, v_email from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'Akun dengan email % belum dibuat', p_email;
  end if;
  select spbu_id, role into v_lama, v_peran from public.bbm_members where user_id = v_id;
  if v_peran = 'abh' and v_id <> auth.uid() and p_role <> 'abh' and not bbm_private.bbm_is_superadmin() then
    raise exception 'Akun % adalah ABH; perannya tidak dapat diubah dari sini', v_email;
  end if;
  if exists (select 1 from bbm_private.bbm_superadmin where user_id = v_id) and v_id <> auth.uid() and p_role <> 'abh' then
    raise exception 'Akun % adalah Super Admin; perannya tidak dapat diubah', v_email;
  end if;
  if v_lama is not null and v_lama <> p_spbu and v_lama not in (select bbm_private.bbm_spbu_saya()) then
    raise exception 'Akun % sudah terdaftar di SPBU lain', v_email;
  end if;
  if v_peran = 'abh' and p_role = 'abh' then
    insert into public.bbm_abh_spbu (user_id, spbu_id) values (v_id, p_spbu) on conflict do nothing;
    return;
  end if;
  insert into public.bbm_members (user_id, email, nama, role, spbu_id)
  values (v_id, v_email, nullif(trim(p_nama), ''), p_role, case when p_role = 'abh' then null else p_spbu end)
  on conflict (user_id) do update set nama = excluded.nama, role = excluded.role, spbu_id = excluded.spbu_id;
  if p_role = 'abh' then
    insert into public.bbm_abh_spbu (user_id, spbu_id) values (v_id, p_spbu) on conflict do nothing;
  end if;
end;
$function$;
