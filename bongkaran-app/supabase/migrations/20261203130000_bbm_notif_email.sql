-- Notifikasi email per anggota: antrean email (diisi pemicu kejadian penting & ringkasan per shift),
-- dikirim edge function bbm-notif lewat Gmail SMTP. Jadwal pg_cron:
--   tiap 2 menit  : kirim antrean
--   05.45 WIB     : ringkasan awal shift 1 (kepala shift, security, CS yang terjadwal pagi)
--   07.00 WIB     : ringkasan kantor (pengawas, ABH, admin/cashier)
--   13.45 WIB     : ringkasan awal shift 2
--   21.45 WIB     : ringkasan awal shift 3
-- Anggota dengan email domain .test/.local (akun bersama uji) tidak dikirimi.

alter table public.bbm_members add column if not exists notif_email boolean not null default true;

create table if not exists public.bbm_notif_antrian (
  id bigint generated always as identity primary key,
  spbu_id uuid,
  user_id uuid not null,
  email text not null,
  jenis text not null,
  subjek text not null,
  isi jsonb not null default '{}'::jsonb,
  kunci text not null,
  dibuat timestamptz not null default now(),
  dikirim timestamptz,
  percobaan int not null default 0,
  gagal text,
  unique (user_id, kunci)
);
create index if not exists bbm_notif_antrian_belum on public.bbm_notif_antrian (dibuat) where dikirim is null;
alter table public.bbm_notif_antrian enable row level security;
-- Tanpa policy: hanya service role (edge function) yang membaca/menulis.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'bbm_notif_key') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'bbm_notif_key',
      'Kunci pemanggil edge function bbm-notif dari pg_cron'
    );
  end if;
end;
$$;

create or replace function public.bbm_notif_kunci_cocok(p_key text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'bbm_notif_key' and decrypted_secret = p_key);
$$;
revoke execute on function public.bbm_notif_kunci_cocok(text) from public, anon, authenticated;
grant execute on function public.bbm_notif_kunci_cocok(text) to service_role;

-- Antrekan satu email untuk semua anggota SPBU dengan peran tertentu (ABH lewat bbm_abh_spbu) atau satu user.
create or replace function bbm_private.bbm_notif_antre(
  p_spbu uuid, p_roles text[], p_user uuid, p_jenis text, p_subjek text, p_baris text[], p_ke text, p_kunci text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.bbm_notif_antrian (spbu_id, user_id, email, jenis, subjek, isi, kunci)
  select p_spbu, m.user_id, m.email, p_jenis, p_subjek, jsonb_build_object('baris', to_jsonb(p_baris), 'ke', p_ke, 'nama', coalesce(m.nama, m.email)), p_kunci
  from public.bbm_members m
  where m.notif_email
    and m.email is not null
    and m.email !~* '\.(test|local)$'
    and (
      (p_user is not null and m.user_id = p_user)
      or (p_user is null and m.role = any (p_roles) and (
        m.spbu_id = p_spbu
        or (m.role = 'abh' and m.user_id in (select a.user_id from public.bbm_abh_spbu a where a.spbu_id = p_spbu))
      ))
    )
  on conflict (user_id, kunci) do nothing;
end;
$$;

-- Petty cash: pengajuan baru -> admin/cashier; menunggu ABH -> ABH; disetujui/ditolak -> pengaju.
create or replace function bbm_private.bbm_notif_petty() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_baris text[] := array[
    'No. ' || coalesce(new.no, '-') || ' · ' || to_char(new.tanggal, 'DD/MM/YYYY'),
    'Total Rp ' || to_char(coalesce(new.total, 0), 'FM999G999G999G990'),
    coalesce(nullif(new.data->>'uraian', ''), '') || coalesce(' · diajukan ' || nullif(new.data->>'diajukanNama', ''), '')
  ];
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'Menunggu Admin' then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['admin'], null, 'petty', 'Pengajuan petty cash menunggu persetujuan Anda', v_baris, '/finance/petty/pengajuan/' || new.id, 'petty:' || new.id || ':' || new.status);
    elsif new.status = 'Menunggu ABH' then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['abh'], null, 'petty', 'Pengajuan petty cash menunggu persetujuan ABH', v_baris, '/finance/petty/pengajuan/' || new.id, 'petty:' || new.id || ':' || new.status);
    elsif new.status in ('Disetujui', 'Ditolak') and new.created_by is not null then
      perform bbm_private.bbm_notif_antre(new.spbu_id, null, new.created_by, 'petty', 'Pengajuan petty cash Anda ' || lower(new.status), v_baris, '/finance/petty/pengajuan/' || new.id, 'petty:' || new.id || ':' || new.status);
    end if;
  end if;
  return new;
exception when others then
  return new;
end;
$$;

-- Lapor kejadian & stop penyaluran baru, penetapan PIC.
create or replace function bbm_private.bbm_notif_insiden() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_henti jsonb := new.data->'henti';
  v_ke text := '/laporan/insiden/' || new.id;
begin
  if new.kind <> 'insiden' then return new; end if;
  if tg_op = 'INSERT' then
    if v_henti is not null then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas', 'kashift', 'abh'], null, 'henti',
        'Stop penyaluran: ' || coalesce((select string_agg(x, ', ') from jsonb_array_elements_text(v_henti->'produk') x), '-'),
        array['Mulai ' || replace(coalesce(v_henti->>'mulai', ''), 'T', ' '), 'Nozzle ' || coalesce((select string_agg(x, ', ') from jsonb_array_elements_text(v_henti->'nozzle') x), '-'), 'Alasan: ' || coalesce(new.data->>'kategori', '-')],
        v_ke, 'insiden:' || new.id || ':baru');
    else
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas', 'abh'], null, 'insiden',
        'Laporan kejadian baru: ' || coalesce(new.data->>'kategori', '-'),
        array['Tanggal ' || to_char(new.tanggal, 'DD/MM/YYYY') || ' ' || coalesce(new.data->>'jam', ''), 'Lokasi: ' || coalesce(new.data->>'lokasi', '-'), coalesce(left(new.data->>'uraian', 200), '')],
        v_ke, 'insiden:' || new.id || ':baru');
    end if;
  elsif (new.data->>'picId') is not null and (new.data->>'picId') is distinct from (old.data->>'picId') then
    perform bbm_private.bbm_notif_antre(new.spbu_id, null, (new.data->>'picId')::uuid, 'pic',
      'Anda ditetapkan sebagai PIC tindak lanjut: ' || coalesce(new.data->>'kategori', 'lapor kejadian'),
      array['Tanggal ' || to_char(new.tanggal, 'DD/MM/YYYY'), 'Lokasi: ' || coalesce(new.data->>'lokasi', '-'), coalesce(left(new.data->>'uraian', 200), '')],
      v_ke, 'insiden:' || new.id || ':pic:' || (new.data->>'picId'));
  end if;
  return new;
exception when others then
  return new;
end;
$$;

-- Bongkaran ditutup: dengan temuan -> pengawas & ABH; BA belum lengkap -> penanda tangan yang kurang.
create or replace function bbm_private.bbm_notif_bongkar() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_s jsonb := new.summary;
  v_info text[] := array[
    coalesce(v_s->>'produk', '-') || ' · ' || coalesce(v_s->>'nopol', '-'),
    'LO ' || coalesce((select string_agg(x, ', ') from jsonb_array_elements_text(v_s->'noLOs') x), '-'),
    'Tanggal ' || coalesce(v_s->>'tanggal', '-') || ' ' || coalesce(v_s->>'jam', '')
  ];
  v_ttd text;
  v_peran text;
begin
  if new.status is not distinct from old.status or new.status not in ('selesai', 'anomali') then return new; end if;
  if new.status = 'anomali' then
    perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas', 'abh'], null, 'bongkar', 'Bongkaran ditutup dengan temuan', v_info, '/input/' || new.id, 'bongkar:' || new.id || ':anomali');
  end if;
  for v_ttd in select jsonb_array_elements_text(coalesce(v_s->'ttdKurang', '[]'::jsonb)) loop
    v_peran := case v_ttd when 'penerima' then 'kashift' when 'security' then 'security' when 'pengawas' then 'pengawas' when 'abh' then 'abh' else null end;
    if v_peran is not null then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array[v_peran], null, 'ttd', 'Berita Acara bongkaran menunggu tanda tangan Anda', v_info, '/input/' || new.id, 'bongkar:' || new.id || ':ttd:' || v_ttd);
    end if;
  end loop;
  return new;
exception when others then
  return new;
end;
$$;

drop trigger if exists bbm_notif_petty on public.bbm_petty;
create trigger bbm_notif_petty after insert or update of status on public.bbm_petty for each row execute function bbm_private.bbm_notif_petty();
drop trigger if exists bbm_notif_insiden on public.bbm_daily;
create trigger bbm_notif_insiden after insert or update on public.bbm_daily for each row execute function bbm_private.bbm_notif_insiden();
drop trigger if exists bbm_notif_bongkar on public.bbm_reports;
create trigger bbm_notif_bongkar after update of status on public.bbm_reports for each row execute function bbm_private.bbm_notif_bongkar();

-- Jadwal pg_cron (UTC). Body {aksi, jam}: jam = jam WIB ringkasan.
do $$
declare
  v_url text := 'https://tpkxekmcrzavcyazkuzn.supabase.co/functions/v1/bbm-notif';
  v_cmd text := $c$select net.http_post(url := '%s', headers := jsonb_build_object('Content-Type', 'application/json', 'x-notif-key', (select decrypted_secret from vault.decrypted_secrets where name = 'bbm_notif_key')), body := '%s'::jsonb, timeout_milliseconds := 120000);$c$;
begin
  perform cron.schedule('bbm-notif-kirim', '*/2 * * * *', format(v_cmd, v_url, '{"aksi":"kirim"}'));
  perform cron.schedule('bbm-notif-shift1', '45 22 * * *', format(v_cmd, v_url, '{"aksi":"ringkasan","jam":6}'));
  perform cron.schedule('bbm-notif-kantor', '0 0 * * *', format(v_cmd, v_url, '{"aksi":"ringkasan","jam":7}'));
  perform cron.schedule('bbm-notif-shift2', '45 6 * * *', format(v_cmd, v_url, '{"aksi":"ringkasan","jam":14}'));
  perform cron.schedule('bbm-notif-shift3', '45 14 * * *', format(v_cmd, v_url, '{"aksi":"ringkasan","jam":22}'));
end;
$$;
