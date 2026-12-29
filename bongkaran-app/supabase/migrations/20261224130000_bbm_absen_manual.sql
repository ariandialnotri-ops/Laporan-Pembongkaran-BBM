-- Absen manual (HP rusak, GPS gagal, lupa absen): hanya ABH/pengawas, alasan wajib, ditandai manual.
-- Tanpa catatan pada tanggal itu: buat catatan (masuk wajib, keluar opsional, kode jadwal opsional mis. MS2 = Middle 09:00).
-- Catatan ada tetapi belum keluar: hanya jam keluar yang dilengkapi; jam masuk yang sudah tercatat tidak diubah.
create or replace function public.bbm_absen_manual(p_spbu uuid, p_personil text, p_tanggal date, p_masuk timestamptz, p_keluar timestamptz, p_kode text, p_alasan text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_now timestamptz := now();
  v_p jsonb;
  v_nama text;
  v_alasan text := btrim(coalesce(p_alasan, ''));
  v_dasar jsonb;
  v_rec public.bbm_absen%rowtype;
  v_data jsonb;
  v_masuk timestamptz;
  v_n int;
begin
  if p_spbu is null or p_spbu not in (select bbm_private.bbm_spbu_saya()) or not bbm_private.bbm_has_role('abh', 'pengawas') then
    raise exception 'Hanya ABH atau pengawas SPBU ini yang dapat mengisi absen manual';
  end if;
  if p_tanggal is null or p_tanggal > (v_now at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal absen manual tidak boleh lewat dari hari ini';
  end if;
  if length(v_alasan) < 5 or length(v_alasan) > 300 then
    raise exception 'Isi alasan absen manual (5 sampai 300 huruf)';
  end if;
  if length(coalesce(p_kode, '')) > 10 then
    raise exception 'Kode jadwal tidak valid';
  end if;
  select x into v_p
    from public.bbm_settings s, jsonb_array_elements(coalesce(s.value -> 'personil', '[]'::jsonb)) x
    where s.spbu_id = p_spbu and x ->> 'id' = p_personil and coalesce((x ->> 'aktif')::boolean, true) limit 1;
  if v_p is null then
    raise exception 'Personil tidak ditemukan atau tidak aktif';
  end if;
  select nama into v_nama from public.bbm_members where user_id = auth.uid();
  v_dasar := jsonb_build_object('manual', true, 'alasan', v_alasan, 'oleh', auth.uid(), 'olehNama', coalesce(v_nama, ''),
    'dicatat', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));

  select * into v_rec from public.bbm_absen where spbu_id = p_spbu and id = p_tanggal::text || '_' || p_personil for update;
  if found then
    if v_rec.data ? 'keluar' then
      raise exception 'Absensi % tanggal ini sudah lengkap. Hapus dulu di Rekap absensi bila salah.', v_p ->> 'nama';
    end if;
    if p_keluar is null then
      raise exception '% sudah absen masuk. Isi jam keluar untuk melengkapi.', v_p ->> 'nama';
    end if;
    v_data := v_rec.data;
    v_masuk := (v_data -> 'masuk' ->> 'at')::timestamptz;
  else
    if p_masuk is null then
      raise exception 'Isi jam masuk';
    end if;
    if (p_masuk at time zone 'Asia/Jakarta')::date not between p_tanggal - 1 and p_tanggal + 1 or p_masuk > v_now then
      raise exception 'Jam masuk tidak sesuai tanggal atau belum terjadi';
    end if;
    v_masuk := p_masuk;
    v_data := jsonb_build_object('personilId', p_personil, 'nama', v_p ->> 'nama', 'jabatan', coalesce(v_p ->> 'jabatan', ''), 'istirahat', '[]'::jsonb,
      'masuk', v_dasar || jsonb_build_object('at', to_char(p_masuk at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
    if coalesce(p_kode, '') <> '' then
      v_data := v_data || jsonb_build_object('kode', p_kode);
    end if;
  end if;

  if p_keluar is not null then
    if p_keluar <= v_masuk or p_keluar > v_masuk + interval '20 hours' or p_keluar > v_now then
      raise exception 'Jam keluar harus setelah jam masuk (maksimal 20 jam) dan sudah terjadi';
    end if;
    v_dasar := v_dasar || jsonb_build_object('at', to_char(p_keluar at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    v_n := jsonb_array_length(coalesce(v_data -> 'istirahat', '[]'::jsonb));
    if v_n > 0 then
      if p_keluar < (v_data -> 'istirahat' -> (v_n - 1) -> 'mulai' ->> 'at')::timestamptz
         or p_keluar < coalesce((v_data -> 'istirahat' -> (v_n - 1) -> 'selesai' ->> 'at')::timestamptz, p_keluar) then
        raise exception 'Jam keluar harus setelah jam istirahat terakhir';
      end if;
      if not ((v_data -> 'istirahat' -> (v_n - 1)) ? 'selesai') then
        v_data := jsonb_set(v_data, array['istirahat', (v_n - 1)::text, 'selesai'], v_dasar);
      end if;
    end if;
    v_data := v_data || jsonb_build_object('keluar', v_dasar);
  end if;

  if v_rec.id is null then
    insert into public.bbm_absen (spbu_id, id, tanggal, data) values (p_spbu, p_tanggal::text || '_' || p_personil, p_tanggal, v_data);
  else
    update public.bbm_absen set data = v_data, updated_by = auth.uid() where spbu_id = p_spbu and id = v_rec.id;
  end if;
  return v_data;
end;
$function$;
revoke execute on function public.bbm_absen_manual(uuid, text, date, timestamptz, timestamptz, text, text) from public, anon;
grant execute on function public.bbm_absen_manual(uuid, text, date, timestamptz, timestamptz, text, text) to authenticated;
