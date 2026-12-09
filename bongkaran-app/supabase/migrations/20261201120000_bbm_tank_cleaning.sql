-- Tanggal tank cleaning terakhir per tangki (ditampilkan di Executive Summary).
alter table public.bbm_tanks add column if not exists tanggal_cleaning date;
