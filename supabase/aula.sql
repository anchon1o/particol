-- =====================================================================
--  Particol · modo aula (1.20): tareas con copia por alumno, entrega y corrección
--  Solo texto corto. Se puede ejecutar más de una vez (sin DROP ni DELETE).
--  · pc_tasks: la profesora convierte una partitura suya en tarea (enlace ?task=token).
--  · pc_subs: cada alumno que abre el enlace recibe su copia (pc_scores propia, con la
--    profesora como editora) y una fila con el estado: doing → sent → back.
-- =====================================================================
create extension if not exists pgcrypto;

create table if not exists public.pc_tasks (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique default encode(gen_random_bytes(12), 'hex'),
  score_id    uuid not null references public.pc_scores(id) on delete cascade,
  teacher     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  note        text check (note is null or char_length(note) <= 1000),
  open        boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists pc_tasks_score_idx on public.pc_tasks(score_id);

create table if not exists public.pc_subs (
  id            bigint generated always as identity primary key,
  task_id       uuid not null references public.pc_tasks(id) on delete cascade,
  copy_id       uuid not null unique references public.pc_scores(id) on delete cascade,
  student       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  student_name  text check (student_name is null or char_length(student_name) <= 80),
  status        text not null default 'doing' check (status in ('doing','sent','back')),
  sent_at       timestamptz,
  feedback      text check (feedback is null or char_length(feedback) <= 2000),
  grade         text check (grade is null or char_length(grade) <= 20),
  updated_at    timestamptz not null default now(),
  unique (task_id, student)
);
create index if not exists pc_subs_task_idx on public.pc_subs(task_id);

-- Funciones auxiliares (security definer: evitan la recursión entre las políticas de las dos tablas)
create or replace function public.pc_task_teacher(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pc_tasks t where t.id = tid and t.teacher = auth.uid())
$$;
create or replace function public.pc_task_student(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pc_subs s where s.task_id = tid and s.student = auth.uid())
$$;

alter table public.pc_tasks enable row level security;
alter table public.pc_subs  enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_tasks' and policyname='pc_tasks leer') then
    create policy "pc_tasks leer" on public.pc_tasks for select using (
      teacher = auth.uid() or pc_task_student(id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_tasks' and policyname='pc_tasks crear') then
    create policy "pc_tasks crear" on public.pc_tasks for insert with check (teacher = auth.uid() and pc_role(score_id) = 'owner');
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_tasks' and policyname='pc_tasks editar') then
    create policy "pc_tasks editar" on public.pc_tasks for update using (teacher = auth.uid()) with check (teacher = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_tasks' and policyname='pc_tasks borrar') then
    create policy "pc_tasks borrar" on public.pc_tasks for delete using (teacher = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_subs' and policyname='pc_subs leer') then
    create policy "pc_subs leer" on public.pc_subs for select using (
      student = auth.uid() or pc_task_teacher(task_id));
  end if;
  -- la profesora corrige (estado, comentario, nota); el alumno entrega con pc_task_send
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pc_subs' and policyname='pc_subs corregir') then
    create policy "pc_subs corregir" on public.pc_subs for update
      using (pc_task_teacher(task_id)) with check (pc_task_teacher(task_id));
  end if;
end $$;

-- Abrir el enlace de una tarea: crea (una sola vez) la copia del alumno
create or replace function public.pc_task_join(tok text, nm text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t pc_tasks; s pc_subs; src pc_scores; cid uuid; n text;
begin
  if auth.uid() is null then raise exception 'Hay que iniciar sesión'; end if;
  select * into t from pc_tasks where token = tok;
  if not found then raise exception 'Enlace de tarea no válido'; end if;
  if t.teacher = auth.uid() then return t.score_id; end if;
  select * into s from pc_subs where task_id = t.id and student = auth.uid();
  if found then return s.copy_id; end if;
  if not t.open then raise exception 'Esta tarea ya está cerrada'; end if;
  if (select count(*) from pc_subs where task_id = t.id) >= 200 then raise exception 'La tarea ya tiene 200 alumnos'; end if;
  select * into src from pc_scores where id = t.score_id;
  n := left(coalesce(nullif(trim(nm), ''), 'Alumno'), 80);
  insert into pc_scores(owner, title, data) values (auth.uid(), left(t.title || ' · ' || n, 200), src.data) returning id into cid;
  insert into pc_members(score_id, user_id, role) values (cid, t.teacher, 'editor') on conflict (score_id, user_id) do nothing;
  insert into pc_subs(task_id, copy_id, student, student_name) values (t.id, cid, auth.uid(), n);
  return cid;
end $$;

-- Entregar (send = true) o retirar la entrega (send = false) de la copia propia
create or replace function public.pc_task_send(cid uuid, send boolean) returns text
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  update pc_subs set status = case when send then 'sent' else 'doing' end,
    sent_at = case when send then now() else sent_at end, updated_at = now()
    where copy_id = cid and student = auth.uid() returning status into st;
  if st is null then raise exception 'No es una tarea tuya'; end if;
  return st;
end $$;

-- Máximo de 100 tareas por profesora
create or replace function public.pc_cap_tasks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from pc_tasks where teacher = auth.uid()) >= 100 then
    raise exception 'Has llegado al máximo de 100 tareas';
  end if;
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname='pc_tasks_cap') then
    create trigger pc_tasks_cap before insert on public.pc_tasks for each row execute function public.pc_cap_tasks();
  end if;
end $$;

-- las filas de pc_subs solo se crean con pc_task_join; la profesora solo cambia estado, comentario y nota
revoke insert, update, delete on public.pc_subs from anon, authenticated;
grant select, insert, update, delete on public.pc_tasks to authenticated;
grant select on public.pc_subs to authenticated;
grant update (status, feedback, grade, updated_at) on public.pc_subs to authenticated;
grant execute on function public.pc_task_teacher(uuid) to authenticated;
grant execute on function public.pc_task_student(uuid) to authenticated;
grant execute on function public.pc_task_join(text, text) to authenticated;
grant execute on function public.pc_task_send(uuid, boolean) to authenticated;
