-- Pengawas boleh menghapus anggota SPBU-nya sendiri (kepala shift, security, CS, admin, operator).
-- Tidak boleh menghapus dirinya sendiri, pengawas lain, atau ABH. ABH tetap lewat policy "pengawas hapus anggota".
drop policy if exists "pengawas spbu hapus anggota" on public.bbm_members;
create policy "pengawas spbu hapus anggota" on public.bbm_members for delete to authenticated
  using (
    user_id <> auth.uid()
    and role not in ('abh', 'pengawas')
    and bbm_private.bbm_has_role('pengawas')
    and spbu_id is not null
    and spbu_id in (select bbm_private.bbm_spbu_saya())
  );
