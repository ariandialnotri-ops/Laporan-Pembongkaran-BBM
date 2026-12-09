-- Notifikasi email ke pengawas & ABH saat pembongkaran BBM sedang berlangsung: dikirim sekali per laporan,
-- begitu laporan draf sudah berisi nopol MT (tahap 1). Kunci unik mencegah kiriman ganda.
create or replace function bbm_private.bbm_notif_bongkar_mulai() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_s jsonb := new.summary;
begin
  if new.status <> 'draft' or coalesce(v_s->>'nopol', '') = '' then return new; end if;
  -- Hanya saat laporan baru mulai (nopol pertama kali terisi); laporan yang dibuka ulang untuk koreksi tidak dikirimi.
  if tg_op = 'UPDATE' and (coalesce(old.summary->>'nopol', '') <> '' or old.status <> 'draft') then return new; end if;
  perform bbm_private.bbm_notif_antre(new.spbu_id, array['pengawas', 'abh'], null, 'bongkar',
    'Pembongkaran BBM sedang berlangsung: ' || coalesce(nullif(v_s->>'produk', ''), 'produk belum diisi') || ' · ' || (v_s->>'nopol'),
    array[
      'MT ' || (v_s->>'nopol') || coalesce(' · ' || nullif(v_s->>'produk', ''), ''),
      'Mulai input ' || to_char(new.created_at at time zone 'Asia/Jakarta', 'DD/MM/YYYY HH24:MI') || ' WIB',
      'Penyaluran produk ini dihentikan sementara selama bongkar; guard tour/sampling subsidi dijeda.'
    ],
    '/input/' || new.id, 'bongkar:' || new.id || ':mulai');
  return new;
exception when others then
  return new;
end;
$$;

drop trigger if exists bbm_notif_bongkar_mulai on public.bbm_reports;
create trigger bbm_notif_bongkar_mulai after insert or update of summary, status on public.bbm_reports
  for each row execute function bbm_private.bbm_notif_bongkar_mulai();
