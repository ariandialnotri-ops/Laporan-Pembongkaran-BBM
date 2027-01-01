-- Pengingat izin: juga untuk tanggal berakhir dokumen pasangan (data.berakhirLain: BAK pada izin prinsip,
-- izin prinsip pada BAK), H-90/60/30 ke ABH & Admin. Nama brand ikut di baris pertama email.
create or replace function bbm_private.bbm_izin_pengingat() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_tgl date;
  v_sisa integer;
  v_jenis text;
  n integer := 0;
begin
  for r in
    select i.spbu_id, i.id, i.tanggal, i.data, false as pasangan
    from public.bbm_izin i
    where i.tanggal - v_hari in (90, 60, 30)
      and coalesce(i.data->>'status', '') <> 'disetujui'
    union all
    select i.spbu_id, i.id, (i.data->>'berakhirLain')::date, i.data, true
    from public.bbm_izin i
    where coalesce(i.data->>'berakhirLain', '') ~ '^\d{4}-\d{2}-\d{2}$'
      and (i.data->>'berakhirLain')::date - v_hari in (90, 60, 30)
  loop
    v_tgl := r.tanggal;
    v_sisa := v_tgl - v_hari;
    v_jenis := case when (r.data->>'jenis' = 'bak') <> r.pasangan then 'BAK' else 'Izin prinsip tenant' end;
    perform bbm_private.bbm_notif_antre(
      r.spbu_id, array['abh', 'admin'], null, 'izin',
      v_jenis || ' berakhir ' || v_sisa || ' hari lagi',
      array[
        coalesce(nullif(r.data->>'tenant', ''), '-') || coalesce(' · ' || nullif(r.data->>'brand', ''), '') || coalesce(' · ' || nullif(r.data->>'usaha', ''), ''),
        'Berakhir ' || to_char(v_tgl, 'DD/MM/YYYY') || case when r.pasangan then '' else coalesce(' · No. ' || nullif(r.data->>'nomor', ''), '') end,
        case when r.pasangan then 'Perbarui tanggal di aplikasi bila sudah diperpanjang.' else 'Status pengajuan: ' || coalesce(nullif(r.data->>'status', ''), 'belum diajukan') end
      ],
      '/nfr/izin', 'izin:' || r.id || ':' || v_tgl || ':h' || v_sisa || case when r.pasangan then ':p' else '' end);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function bbm_private.bbm_izin_pengingat() from public, anon, authenticated;
