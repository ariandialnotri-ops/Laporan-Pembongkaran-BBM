-- Lapor kejadian: ABH, pengawas, kepala shift, dan security menindaklanjuti & menutup laporan. Fitur pilih PIC dihapus.

-- 1. Notifikasi laporan baru tetap; notifikasi penetapan PIC dihapus.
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
  end if;
  return new;
exception when others then
  return new;
end;
$$;

-- 2. Status dan riwayat lapor kejadian hanya diubah oleh peran yang menindaklanjuti; stop penyaluran tetap dapat
--    ditutup semua anggota. Kirim ulang laporan yang sama oleh pelapor (mis. sinyal putus) tetap diterima karena
--    status dan riwayatnya tidak berubah.
create or replace function bbm_private.bbm_jaga_insiden() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null
     and ((new.data->'status') is distinct from (old.data->'status') or (new.data->'riwayat') is distinct from (old.data->'riwayat') or (new.data->'henti') is distinct from (old.data->'henti'))
     and not bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'security') then
    raise exception 'Laporan ini hanya dapat ditindaklanjuti atau ditutup oleh security, kepala shift, pengawas, atau ABH.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function bbm_private.bbm_jaga_insiden() from public, anon, authenticated;

drop trigger if exists bbm_jaga_insiden on public.bbm_daily;
create trigger bbm_jaga_insiden before update on public.bbm_daily for each row when (old.kind = 'insiden' and old.data->>'jenis' is distinct from 'henti') execute function bbm_private.bbm_jaga_insiden();
