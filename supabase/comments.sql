-- =====================================================================
--  Particol · comentarios anclados a compases (1.19)
--  Solo texto corto. Se puede ejecutar más de una vez (sin DROP ni DELETE).
-- =====================================================================
create table if not exists public.pc_comments (
  id           bigint generated always as identity primary key,
  score_id     uuid not null references public.pc_scores(id) on delete cascade,
  m            int  not null check (m >= 0),                       -- índice del compás (0 = primero)
  mid          text check (mid is null or char_length(mid) <= 16), -- id estable del compás (P.meas[m].cid)
  p            int  check (p is null or p >= 0),                   -- pentagrama (opcional)
  body         text not null check (char_length(body) between 1 and 1000),
  author       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name  text check (author_name is null or char_length(author_name) <= 80),
  resolved     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists pc_comments_score_idx on public.pc_comments(score_id, created_at);

alter table public.pc_comments enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_comments' and policyname='pc_comments leer') then
    create policy "pc_comments leer" on public.pc_comments for select using (pc_role(score_id) is not null);
  end if;
  -- también quien solo puede leer la partitura puede comentar (coro, aula)
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_comments' and policyname='pc_comments crear') then
    create policy "pc_comments crear" on public.pc_comments for insert with check (pc_role(score_id) is not null and author = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_comments' and policyname='pc_comments editar') then
    create policy "pc_comments editar" on public.pc_comments for update
      using (author = auth.uid() or pc_role(score_id) in ('owner','editor'))
      with check (pc_role(score_id) is not null);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_comments' and policyname='pc_comments borrar') then
    create policy "pc_comments borrar" on public.pc_comments for delete using (author = auth.uid() or pc_role(score_id) = 'owner');
  end if;
end $$;

-- Máximo de 500 comentarios por partitura
create or replace function public.pc_cap_comments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from pc_comments where score_id = new.score_id) >= 500 then
    raise exception 'Esta partitura ya tiene 500 comentarios';
  end if;
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname='pc_comments_cap') then
    create trigger pc_comments_cap before insert on public.pc_comments for each row execute function public.pc_cap_comments();
  end if;
end $$;

grant select, insert, update, delete on public.pc_comments to authenticated;
