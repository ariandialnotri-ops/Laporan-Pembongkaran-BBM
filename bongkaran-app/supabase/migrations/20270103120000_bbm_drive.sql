-- Arsip laporan (BA pembongkaran, closing shift, stock opname) ke Google Drive ABH lewat skrip Google Apps Script.
-- bbm_drive: sambungan per SPBU. Alamat skrip & kuncinya hanya terbaca service role (fungsi server bbm-drive).
create table public.bbm_drive (
  spbu_id uuid primary key references public.bbm_spbu (id) on delete cascade,
  url text not null default '' check (url = '' or url ~ '^https://script\.google\.com/(a/macros/[a-z0-9.-]+|macros)/s/[A-Za-z0-9_-]{20,200}/exec$'),
  kunci text not null check (length(kunci) >= 32),
  aktif boolean not null default false,
  sejak date not null default (now() at time zone 'Asia/Jakarta')::date,
  foto boolean not null default true,
  folder_url text not null default '',
  terhubung_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.bbm_drive enable row level security;
revoke all on public.bbm_drive from anon, authenticated;

-- bbm_drive_arsip: satu baris per laporan yang dikirim (PDF & Excel).
create table public.bbm_drive_arsip (
  spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
  kunci text not null check (kunci ~ '^(ba|closing|so):[A-Za-z0-9_-]{4,80}$'),
  jenis text not null check (jenis in ('ba', 'closing', 'so')),
  tanggal date,
  versi bigint not null,
  status text not null check (status in ('proses', 'terkirim', 'gagal')),
  -- { "pdf": { "id", "nama", "url" }, "xlsx": { ... } }
  file jsonb not null default '{}',
  galat text not null default '',
  percobaan int not null default 0,
  mulai timestamptz not null default now(),
  oleh uuid,
  updated_at timestamptz not null default now(),
  primary key (spbu_id, kunci)
);
create index bbm_drive_arsip_baru on public.bbm_drive_arsip (spbu_id, updated_at desc);
alter table public.bbm_drive_arsip enable row level security;
revoke all on public.bbm_drive_arsip from anon, authenticated;
grant select on public.bbm_drive_arsip to authenticated;
create policy "drive arsip baca" on public.bbm_drive_arsip for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin', 'kashift'));

-- Status sambungan tanpa alamat skrip & kunci.
create function public.bbm_drive_status(p_spbu uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('aktif', d.aktif, 'sejak', d.sejak, 'foto', d.foto, 'folderUrl', d.folder_url, 'terhubungAt', d.terhubung_at)
  from public.bbm_drive d
  where d.spbu_id = p_spbu and p_spbu in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin', 'kashift');
$$;

-- Ambil giliran mengirim satu laporan. false = versi ini sudah terkirim atau sedang dikirim HP lain (maks. 5 menit).
create function public.bbm_drive_klaim(p_spbu uuid, p_kunci text, p_versi bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_jenis text := split_part(p_kunci, ':', 1);
  v_boleh boolean;
  v_n int;
begin
  v_boleh := case v_jenis
    when 'ba' then bbm_private.bbm_has_role('abh', 'pengawas')
    when 'closing' then bbm_private.bbm_has_role('abh', 'pengawas', 'kashift')
    when 'so' then bbm_private.bbm_has_role('abh', 'pengawas', 'admin')
    else false end;
  if p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) or not v_boleh then
    raise exception 'Anda tidak dapat mengirim laporan ini ke Google Drive';
  end if;
  if not exists (select 1 from public.bbm_drive where spbu_id = p_spbu and aktif) then return false; end if;
  insert into public.bbm_drive_arsip as a (spbu_id, kunci, jenis, versi, status, oleh, percobaan)
  values (p_spbu, p_kunci, v_jenis, p_versi, 'proses', auth.uid(), 1)
  on conflict (spbu_id, kunci) do update
    set versi = excluded.versi, status = 'proses', oleh = excluded.oleh, galat = '', mulai = now(), updated_at = now(),
        percobaan = case when a.versi = excluded.versi then a.percobaan + 1 else 1 end
    where not (a.status = 'terkirim' and a.versi >= excluded.versi)
      and not (a.status = 'proses' and a.mulai > now() - interval '5 minutes');
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

-- Pengirim melaporkan gagal (mis. sinyal putus saat memuat foto) supaya bisa dicoba lagi.
create function public.bbm_drive_gagal(p_spbu uuid, p_kunci text, p_galat text) returns void
language sql security definer set search_path = '' as $$
  update public.bbm_drive_arsip set status = 'gagal', galat = left(coalesce(p_galat, ''), 300), updated_at = now()
  where spbu_id = p_spbu and kunci = p_kunci and status = 'proses' and oleh = auth.uid()
    and p_spbu in (select bbm_private.bbm_spbu_saya());
$$;

revoke all on function public.bbm_drive_status(uuid), public.bbm_drive_klaim(uuid, text, bigint), public.bbm_drive_gagal(uuid, text, text) from public, anon;
grant execute on function public.bbm_drive_status(uuid), public.bbm_drive_klaim(uuid, text, bigint), public.bbm_drive_gagal(uuid, text, text) to authenticated, service_role;
