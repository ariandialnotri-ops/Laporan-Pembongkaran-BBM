-- Persetujuan BA bongkaran: Pengawas lalu ABH, terpisah dari form bongkaran.
-- Status: Berjalan (draft) -> Selesai · Menunggu Pengawas -> Diverifikasi Pengawas · Menunggu ABH -> Closed.
-- Closed = tanda tangan pengawas DAN ABH ada. Pengawas/ABH dapat mengembalikan BA ke kepala shift (draft) dengan alasan.

-- 1) Kunci laporan.
create or replace function bbm_private.bbm_reports_kunci()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_lama jsonb := old.data -> 'sample2Jam';
  v_ttd_baru jsonb := coalesce(new.data -> 'ttd', '{}'::jsonb);
  v_ttd_lama jsonb := coalesce(old.data -> 'ttd', '{}'::jsonb);
  v_img_baru text;
  v_img_lama text;
  k text;
begin
  if old.status = 'draft' then
    -- Draft (termasuk BA yang dikembalikan): tanda tangan pengawas/ABH dan data persetujuan tidak diisi dari form.
    foreach k in array array['pengawas', 'abh'] loop
      v_img_baru := coalesce(v_ttd_baru -> k ->> 'img', '');
      if v_img_baru <> '' and v_img_baru is distinct from coalesce(v_ttd_lama -> k ->> 'img', '') then
        raise exception 'Tanda tangan % hanya melalui halaman Persetujuan BA', k;
      end if;
    end loop;
    if new.data -> 'persetujuan' is distinct from old.data -> 'persetujuan' then
      raise exception 'Data persetujuan BA tidak dapat diubah dari form bongkaran';
    end if;
    return new;
  end if;

  -- Dikembalikan ke kepala shift oleh pengawas/ABH: hanya catatan persetujuan yang bertambah,
  -- tanda tangan pengawas & ABH dikosongkan, data bongkaran tidak berubah.
  if new.status = 'draft' then
    if bbm_private.bbm_has_role('abh', 'pengawas')
       and (new.data - 'revisiDev' - 'persetujuan' - 'ttd') = (old.data - 'revisiDev' - 'persetujuan' - 'ttd')
       and (v_ttd_baru - 'pengawas' - 'abh') = (v_ttd_lama - 'pengawas' - 'abh')
       and coalesce(v_ttd_baru -> 'pengawas' ->> 'img', '') = ''
       and coalesce(v_ttd_baru -> 'abh' ->> 'img', '') = ''
       and jsonb_array_length(coalesce(new.data -> 'persetujuan' -> 'kembali', '[]'::jsonb)) > jsonb_array_length(coalesce(old.data -> 'persetujuan' -> 'kembali', '[]'::jsonb))
       and new.photos is not distinct from old.photos then
      return new;
    end if;
    raise exception 'Laporan sudah ditutup (%) dan hanya dapat dikembalikan oleh pengawas atau ABH dengan alasan', old.status;
  end if;

  if new.status is distinct from old.status
     or new.photos is distinct from old.photos
     or new.finished_at is distinct from old.finished_at
     or (new.data - 'noSO' - 'sample2Jam' - 'revisiDev' - 'ttd' - 'persetujuan') is distinct from (old.data - 'noSO' - 'sample2Jam' - 'revisiDev' - 'ttd' - 'persetujuan')
     or (v_ttd_baru - 'pengawas' - 'abh') is distinct from (v_ttd_lama - 'pengawas' - 'abh')
     or (coalesce(new.summary, '{}'::jsonb) - 'noSO' - 'sample2Jam' - 'updatedAt' - 'revisiDev' - 'ttdKurang' - 'persetujuan') is distinct from (coalesce(old.summary, '{}'::jsonb) - 'noSO' - 'sample2Jam' - 'updatedAt' - 'revisiDev' - 'ttdKurang' - 'persetujuan') then
    raise exception 'Laporan sudah ditutup (%) dan terkunci', old.status;
  end if;

  if new.data -> 'persetujuan' is distinct from old.data -> 'persetujuan' and not bbm_private.bbm_has_role('abh', 'pengawas') then
    raise exception 'Persetujuan BA hanya oleh pengawas atau ABH';
  end if;

  foreach k in array array['pengawas', 'abh'] loop
    if v_ttd_baru -> k is distinct from v_ttd_lama -> k then
      v_img_lama := coalesce(v_ttd_lama -> k ->> 'img', '');
      v_img_baru := coalesce(v_ttd_baru -> k ->> 'img', '');
      if v_img_lama <> '' then
        raise exception 'Tanda tangan % sudah disubmit dan terkunci', k;
      end if;
      if v_img_baru = '' then
        raise exception 'Tanda tangan % kosong', k;
      end if;
      if not bbm_private.bbm_has_role(k) then
        raise exception 'Tanda tangan % hanya oleh akun %', k, k;
      end if;
      if k = 'abh' and coalesce(v_ttd_baru -> 'pengawas' ->> 'img', '') = '' then
        raise exception 'ABH menandatangani setelah pengawas submit verifikasi';
      end if;
    end if;
  end loop;

  if v_lama is not null and jsonb_typeof(v_lama) <> 'null' and new.data -> 'sample2Jam' is distinct from v_lama then
    raise exception 'Uji pasca penerimaan sudah tercatat dan terkunci';
  end if;
  if new.data -> 'noSO' is distinct from old.data -> 'noSO' then
    if not bbm_private.bbm_has_role('abh', 'pengawas') then
      raise exception 'Nomor SO laporan yang sudah ditutup hanya dapat diubah pengawas atau ABH';
    end if;
    if new.summary -> 'noSO' is distinct from new.data -> 'noSO' then
      raise exception 'Nomor SO ringkasan tidak sesuai laporan';
    end if;
  end if;
  return new;
end $function$;

-- 2) Notifikasi email: ke Persetujuan BA (bukan form bongkaran).
create or replace function bbm_private.bbm_notif_bongkar()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_s jsonb := new.summary;
  v_ttd jsonb := coalesce(new.data -> 'ttd', '{}'::jsonb);
  v_ttd_lama jsonb := coalesce(old.data -> 'ttd', '{}'::jsonb);
  v_info text[] := array[
    'No. BA ' || coalesce(nullif(new.data ->> 'noBA', ''), '-'),
    coalesce(v_s->>'produk', '-') || ' · ' || coalesce(v_s->>'nopol', '-'),
    'LO ' || coalesce((select string_agg(x, ', ') from jsonb_array_elements_text(v_s->'noLOs') x), '-'),
    'Tanggal ' || coalesce(v_s->>'tanggal', '-') || ' ' || coalesce(v_s->>'jam', '')
  ];
  v_ke text := '/persetujuan/ba/' || new.id;
  v_tanda text := coalesce(extract(epoch from new.finished_at)::bigint::text, '0');
  v_pg boolean := coalesce(v_ttd -> 'pengawas' ->> 'img', '') <> '';
  v_abh boolean := coalesce(v_ttd -> 'abh' ->> 'img', '') <> '';
  v_kembali jsonb;
  v_n int;
  v_k text;
begin
  -- Kepala shift selesai (draft -> selesai/anomali).
  if old.status = 'draft' and new.status in ('selesai', 'anomali') then
    if new.status = 'anomali' then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas', 'abh'], null, 'bongkar', 'Bongkaran ditutup dengan temuan', v_info, v_ke, 'bongkar:' || new.id || ':anomali:' || v_tanda);
    end if;
    foreach v_k in array array['penerima', 'security'] loop
      if coalesce(v_ttd -> v_k ->> 'img', '') = '' then
        perform bbm_private.bbm_notif_antre(new.spbu_id, array[case v_k when 'penerima' then 'kashift' else 'security' end], null, 'ttd', 'Berita Acara bongkaran menunggu tanda tangan Anda', v_info, '/input/' || new.id, 'bongkar:' || new.id || ':ttd:' || v_k);
      end if;
    end loop;
    if not v_pg then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas'], null, 'ttd', 'BA bongkaran menunggu verifikasi Pengawas', v_info || array['Status: Selesai · Menunggu Pengawas'], v_ke, 'bongkar:' || new.id || ':verif:pengawas:' || v_tanda);
    elsif not v_abh then
      perform bbm_private.bbm_notif_antre(new.spbu_id, array['abh'], null, 'ttd', 'BA bongkaran menunggu persetujuan ABH', v_info || array['Status: Diverifikasi Pengawas · Menunggu ABH'], v_ke, 'bongkar:' || new.id || ':verif:abh:' || v_tanda);
    end if;
    return new;
  end if;

  -- Pengawas submit -> ABH.
  if new.status in ('selesai', 'anomali') and v_pg and coalesce(v_ttd_lama -> 'pengawas' ->> 'img', '') = '' and not v_abh then
    perform bbm_private.bbm_notif_antre(new.spbu_id, array['abh'], null, 'ttd', 'BA bongkaran menunggu persetujuan ABH',
      v_info || array['Diverifikasi Pengawas: ' || coalesce(v_ttd -> 'pengawas' ->> 'nama', '-')] || case when coalesce(new.data -> 'persetujuan' -> 'pengawas' ->> 'catatan', '') <> '' then array['Catatan pengawas: ' || (new.data -> 'persetujuan' -> 'pengawas' ->> 'catatan')] else '{}'::text[] end,
      v_ke, 'bongkar:' || new.id || ':verif:abh:' || v_tanda);
    return new;
  end if;

  -- Dikembalikan ke kepala shift.
  if old.status <> 'draft' and new.status = 'draft' then
    v_n := jsonb_array_length(coalesce(new.data -> 'persetujuan' -> 'kembali', '[]'::jsonb));
    v_kembali := new.data -> 'persetujuan' -> 'kembali' -> (v_n - 1);
    perform bbm_private.bbm_notif_antre(new.spbu_id, array['kashift'], null, 'bongkar', 'BA bongkaran dikembalikan, perlu revisi',
      v_info || array['Dikembalikan oleh: ' || coalesce(v_kembali ->> 'nama', '-'), 'Alasan: ' || coalesce(v_kembali ->> 'alasan', '-')],
      '/input/' || new.id, 'bongkar:' || new.id || ':kembali:' || v_n);
  end if;
  return new;
exception when others then
  return new;
end;
$function$;

drop trigger if exists bbm_notif_bongkar on public.bbm_reports;
create trigger bbm_notif_bongkar after update on public.bbm_reports for each row execute function bbm_private.bbm_notif_bongkar();

-- 3) Pengingat harian bila belum submit lebih dari 24 jam (hanya BA yang selesai sejak fitur ini berlaku).
create or replace function bbm_private.bbm_persetujuan_pengingat()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r record;
  v_peran text;
  v_sejak timestamptz;
  v_hari int;
begin
  for r in
    select id, spbu_id, data, summary, finished_at from public.bbm_reports
    where status in ('selesai', 'anomali') and finished_at >= timestamptz '2026-12-20 00:00+07'
      and (coalesce(data -> 'ttd' -> 'pengawas' ->> 'img', '') = '' or coalesce(data -> 'ttd' -> 'abh' ->> 'img', '') = '')
  loop
    if coalesce(r.data -> 'ttd' -> 'pengawas' ->> 'img', '') = '' then
      v_peran := 'pengawas';
      v_sejak := r.finished_at;
    else
      v_peran := 'abh';
      v_sejak := coalesce((r.data -> 'persetujuan' -> 'pengawas' ->> 'at')::timestamptz, (r.data -> 'ttd' -> 'pengawas' ->> 'at')::timestamptz, r.finished_at);
    end if;
    v_hari := floor(extract(epoch from now() - v_sejak) / 86400)::int;
    if v_hari >= 1 then
      perform bbm_private.bbm_notif_antre(r.spbu_id, array[v_peran], null, 'ttd',
        'Pengingat: BA bongkaran menunggu ' || case v_peran when 'pengawas' then 'verifikasi Pengawas' else 'persetujuan ABH' end || ' (' || v_hari || ' hari)',
        array['No. BA ' || coalesce(nullif(r.data ->> 'noBA', ''), '-'), coalesce(r.summary ->> 'produk', '-') || ' · ' || coalesce(r.summary ->> 'nopol', '-'), 'Tanggal ' || coalesce(r.summary ->> 'tanggal', '-')],
        '/persetujuan/ba/' || r.id,
        'bongkar:' || r.id || ':ingat:' || v_peran || ':' || extract(epoch from v_sejak)::bigint || ':' || v_hari);
    end if;
  end loop;
end;
$function$;
revoke execute on function bbm_private.bbm_persetujuan_pengingat() from public, anon, authenticated;

select cron.unschedule('bbm-persetujuan-pengingat') where exists (select 1 from cron.job where jobname = 'bbm-persetujuan-pengingat');
select cron.schedule('bbm-persetujuan-pengingat', '17 * * * *', 'select bbm_private.bbm_persetujuan_pengingat()');
