-- Cadangan sebelum koreksi A1: ringkasan 3 laporan bongkaran dengan transport loss salah
-- (kepekaan buku tera bertitik pernah dibaca sebagai ribuan). Disimpan di skema privat, tidak terbuka ke API.
-- Koreksi (dijalankan terpisah, satu transaksi): summary.transportLoss 7986 -> 7.986, 734 -> 0.734,
-- 10998 -> 10.998 L, dengan tanda revisiDev "Developer" pada data & summary.
create table if not exists bbm_private.backup_a1_transport_loss (
  id text primary key,
  spbu_id uuid,
  summary jsonb not null,
  data_revisi_dev jsonb,
  updated_at timestamptz,
  dicadangkan_at timestamptz not null default now()
);
revoke all on bbm_private.backup_a1_transport_loss from public, anon, authenticated;
insert into bbm_private.backup_a1_transport_loss (id, spbu_id, summary, data_revisi_dev, updated_at)
select id, spbu_id, summary, data->'revisiDev', updated_at from public.bbm_reports
where id in ('r_1792854197528_nzku4', 'r_1792917012716_cm8pf', 'r_1792921097373_u5yq2')
on conflict (id) do nothing;
