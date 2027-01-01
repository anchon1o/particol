-- =====================================================================
--  Particol · modo aula (1.23): solución para comparar (opcional).
--  Se puede ejecutar más de una vez (sin DROP ni DELETE). Requiere aula.sql.
--  sol_id = otra partitura de la nube (de la profesora) con la solución;
--  sin ella, las entregas se comparan con el original de la tarea.
-- =====================================================================
alter table public.pc_tasks add column if not exists sol_id uuid references public.pc_scores(id) on delete set null;
