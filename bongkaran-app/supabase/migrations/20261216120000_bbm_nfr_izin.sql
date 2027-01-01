-- NFR (Non Fuel Retail): POS pelumas/LPG, stok & penerimaan, sales dari BOS; tracking izin prinsip tenant & BAK.
-- Semua tabel berbentuk "catatan" (id, tanggal, shift, data jsonb) seperti bbm_briefing.
--   bbm_nfr_produk : master produk (id = id produk, tanggal = dibuat, shift 0). data = {nama, kategori, satuan, harga, aktif, kode}
--   bbm_nfr_trx    : transaksi penjualan POS (tanggal & shift operasional). data = {items[], total, bayar, kasir, batal?}
--   bbm_nfr_stok   : penerimaan barang & stock opname (data.jenis 'terima' | 'opname').
--   bbm_nfr_bos    : sales NFR hasil unggah file BOS, satu baris per tanggal (id = YYYY-MM-DD, shift 0).
--   bbm_izin       : izin prinsip tenant NFR & BAK (tanggal = tanggal berakhir, shift 0).

do $$
declare
  t text;
begin
  foreach t in array array['bbm_nfr_produk', 'bbm_nfr_trx', 'bbm_nfr_stok', 'bbm_nfr_bos', 'bbm_izin'] loop
    execute format($f$
      create table if not exists public.%1$I (
        spbu_id uuid not null references public.bbm_spbu (id) on delete cascade,
        id text not null check (length(id) between 1 and 80),
        tanggal date not null,
        shift smallint not null default 0 check (shift between 0 and 3),
        data jsonb not null default '{}'::jsonb,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        created_by uuid default auth.uid(),
        updated_by uuid default auth.uid(),
        primary key (spbu_id, id)
      );
      create index if not exists %1$s_spbu_tanggal_idx on public.%1$I (spbu_id, tanggal desc);
      drop trigger if exists %1$s_touch on public.%1$I;
      create trigger %1$s_touch before update on public.%1$I for each row execute function public.bbm_touch();
      alter table public.%1$I enable row level security;
    $f$, t);
  end loop;
end;
$$;

-- Master produk: dibaca semua peran yang memakai POS; diubah ABH, pengawas, admin.
drop policy if exists "nfr produk baca" on public.bbm_nfr_produk;
create policy "nfr produk baca" on public.bbm_nfr_produk for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin', 'operator'));
drop policy if exists "nfr produk tulis" on public.bbm_nfr_produk;
create policy "nfr produk tulis" on public.bbm_nfr_produk for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "nfr produk ubah" on public.bbm_nfr_produk;
create policy "nfr produk ubah" on public.bbm_nfr_produk for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "nfr produk hapus" on public.bbm_nfr_produk;
create policy "nfr produk hapus" on public.bbm_nfr_produk for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas'));

-- Transaksi POS: dicatat kasir (operator, kepala shift, admin, pengawas, ABH) atas nama sendiri.
-- Pembatalan (data.batal) lewat update oleh ABH, pengawas, kepala shift; hapus permanen hanya ABH.
drop policy if exists "nfr trx baca" on public.bbm_nfr_trx;
create policy "nfr trx baca" on public.bbm_nfr_trx for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin', 'operator'));
drop policy if exists "nfr trx tambah" on public.bbm_nfr_trx;
create policy "nfr trx tambah" on public.bbm_nfr_trx for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin', 'operator')
              and created_by = (select auth.uid()));
drop policy if exists "nfr trx ubah" on public.bbm_nfr_trx;
create policy "nfr trx ubah" on public.bbm_nfr_trx for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift'));
drop policy if exists "nfr trx hapus" on public.bbm_nfr_trx;
create policy "nfr trx hapus" on public.bbm_nfr_trx for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh'));

-- Penerimaan & opname stok: ABH, pengawas, kepala shift, admin.
drop policy if exists "nfr stok baca" on public.bbm_nfr_stok;
create policy "nfr stok baca" on public.bbm_nfr_stok for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin', 'operator'));
drop policy if exists "nfr stok tambah" on public.bbm_nfr_stok;
create policy "nfr stok tambah" on public.bbm_nfr_stok for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin'));
drop policy if exists "nfr stok ubah" on public.bbm_nfr_stok;
create policy "nfr stok ubah" on public.bbm_nfr_stok for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas'));
drop policy if exists "nfr stok hapus" on public.bbm_nfr_stok;
create policy "nfr stok hapus" on public.bbm_nfr_stok for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas'));

-- Sales BOS: unggah ABH, pengawas, admin; dibaca juga kepala shift.
drop policy if exists "nfr bos baca" on public.bbm_nfr_bos;
create policy "nfr bos baca" on public.bbm_nfr_bos for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'kashift', 'admin'));
drop policy if exists "nfr bos tambah" on public.bbm_nfr_bos;
create policy "nfr bos tambah" on public.bbm_nfr_bos for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "nfr bos ubah" on public.bbm_nfr_bos;
create policy "nfr bos ubah" on public.bbm_nfr_bos for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "nfr bos hapus" on public.bbm_nfr_bos;
create policy "nfr bos hapus" on public.bbm_nfr_bos for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));

-- Izin tenant & BAK: ABH, pengawas, admin.
drop policy if exists "izin baca" on public.bbm_izin;
create policy "izin baca" on public.bbm_izin for select to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "izin tambah" on public.bbm_izin;
create policy "izin tambah" on public.bbm_izin for insert to authenticated
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "izin ubah" on public.bbm_izin;
create policy "izin ubah" on public.bbm_izin for update to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'))
  with check (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas', 'admin'));
drop policy if exists "izin hapus" on public.bbm_izin;
create policy "izin hapus" on public.bbm_izin for delete to authenticated
  using (spbu_id in (select bbm_private.bbm_spbu_saya()) and bbm_private.bbm_has_role('abh', 'pengawas'));

-- Pengingat email izin berakhir H-90, H-60, H-30 ke ABH & Admin (lewat antrean bbm_notif_antrian).
-- Izin yang perpanjangannya sudah disetujui tidak diingatkan lagi.
create or replace function bbm_private.bbm_izin_pengingat() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_sisa integer;
  n integer := 0;
begin
  for r in
    select i.spbu_id, i.id, i.tanggal, i.data
    from public.bbm_izin i
    where i.tanggal - v_hari in (90, 60, 30)
      and coalesce(i.data->>'status', '') <> 'disetujui'
  loop
    v_sisa := r.tanggal - v_hari;
    perform bbm_private.bbm_notif_antre(
      r.spbu_id, array['abh', 'admin'], null, 'izin',
      (case when r.data->>'jenis' = 'bak' then 'BAK' else 'Izin prinsip tenant' end) || ' berakhir ' || v_sisa || ' hari lagi',
      array[
        coalesce(nullif(r.data->>'tenant', ''), '-') || coalesce(' · ' || nullif(r.data->>'usaha', ''), ''),
        'Berakhir ' || to_char(r.tanggal, 'DD/MM/YYYY') || coalesce(' · No. ' || nullif(r.data->>'nomor', ''), ''),
        'Status pengajuan: ' || coalesce(nullif(r.data->>'status', ''), 'belum diajukan')
      ],
      '/nfr/izin', 'izin:' || r.id || ':' || r.tanggal || ':h' || v_sisa);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function bbm_private.bbm_izin_pengingat() from public, anon, authenticated;

-- Setiap hari 07:10 WIB (00:10 UTC); email dikirim job bbm-notif-kirim (tiap 2 menit).
select cron.unschedule('bbm-izin-pengingat') where exists (select 1 from cron.job where jobname = 'bbm-izin-pengingat');
select cron.schedule('bbm-izin-pengingat', '10 0 * * *', 'select bbm_private.bbm_izin_pengingat()');
