-- =====================================================================
--  Particol 1.30 · persoas con acceso: nome e data de entrada
--  Idempotente: pódese executar máis dunha vez. Non borra datos.
-- =====================================================================

alter table public.pc_members add column if not exists name text;
alter table public.pc_members add column if not exists joined_at timestamptz;
alter table public.pc_members alter column joined_at set default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pc_members_name_len') then
    alter table public.pc_members add constraint pc_members_name_len check (name is null or char_length(name) <= 40);
  end if;
end $$;

-- Cada persoa pon o seu nome na súa fila (sen poder cambiar o seu permiso)
create or replace function public.pc_member_hello(sid uuid, nm text) returns void
language sql security definer set search_path = public as $$
  update pc_members set name = nullif(left(btrim(coalesce(nm,'')), 40), '')
   where score_id = sid and user_id = auth.uid()
     and name is distinct from nullif(left(btrim(coalesce(nm,'')), 40), '');
$$;

revoke all on function public.pc_member_hello(uuid, text) from public;
grant execute on function public.pc_member_hello(uuid, text) to authenticated;
