-- Arsip Foto (Report > Arsip Foto): ringkasan foto bukti per bulan & per modul, dan daftar file
-- satu bulan untuk diunduh sebagai ZIP. Hanya ABH / pengawas SPBU itu. Foto WBS & petty cash
-- dikecualikan (rahasia / punya alur sendiri), sama seperti bbm_foto_arsip.

create or replace function bbm_private.bbm_foto_modul(p_name text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(substring(split_part(p_name, '/', 2) from '^(r_|daily-[a-z]+|[a-z]+-)'), 'lainnya');
$$;

create or replace function public.bbm_foto_ringkas(p_spbu uuid)
returns table (bulan date, modul text, jumlah bigint, ukuran bigint, batas timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_batas timestamptz;
begin
  if not bbm_private.bbm_has_role('abh', 'pengawas') or p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) then
    raise exception 'Hanya ABH atau pengawas SPBU ini';
  end if;
  v_batas := bbm_private.bbm_batas_foto(p_spbu);
  return query
    select date_trunc('month', o.created_at at time zone 'Asia/Jakarta')::date,
           bbm_private.bbm_foto_modul(o.name),
           count(*),
           coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint,
           v_batas
    from storage.objects o
    where o.bucket_id = 'bbm-evidence' and bbm_private.bbm_foto_spbu(o.name) = p_spbu
      and split_part(o.name, '/', 2) not like 'wbs-%' and split_part(o.name, '/', 2) not like 'petty-%'
    group by 1, 2
    order by 1 desc, 2;
end;
$$;

create or replace function public.bbm_foto_bulan(p_spbu uuid, p_bulan date, p_modul text default null)
returns table (name text, modul text, ukuran bigint, dibuat timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not bbm_private.bbm_has_role('abh', 'pengawas') or p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) then
    raise exception 'Hanya ABH atau pengawas SPBU ini';
  end if;
  if p_bulan is null then
    raise exception 'Bulan wajib diisi';
  end if;
  return query
    select o.name, bbm_private.bbm_foto_modul(o.name), coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at
    from storage.objects o
    where o.bucket_id = 'bbm-evidence' and bbm_private.bbm_foto_spbu(o.name) = p_spbu
      and o.created_at >= (date_trunc('month', p_bulan::timestamp) at time zone 'Asia/Jakarta')
      and o.created_at < ((date_trunc('month', p_bulan::timestamp) + interval '1 month') at time zone 'Asia/Jakarta')
      and split_part(o.name, '/', 2) not like 'wbs-%' and split_part(o.name, '/', 2) not like 'petty-%'
      and (p_modul is null or bbm_private.bbm_foto_modul(o.name) = p_modul)
    order by o.created_at;
end;
$$;

revoke execute on function bbm_private.bbm_foto_modul(text) from public, anon;
revoke execute on function public.bbm_foto_ringkas(uuid) from public, anon;
revoke execute on function public.bbm_foto_bulan(uuid, date, text) from public, anon;
grant execute on function bbm_private.bbm_foto_modul(text) to authenticated;
grant execute on function public.bbm_foto_ringkas(uuid) to authenticated;
grant execute on function public.bbm_foto_bulan(uuid, date, text) to authenticated;
