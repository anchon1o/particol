-- =====================================================================
--  Particol · modo aula (1.22): fecha límite de la tarea (opcional).
--  Se puede ejecutar más de una vez (sin DROP ni DELETE). Requiere aula.sql.
--  La entrega fuera de plazo se sigue permitiendo: solo se marca («con retraso»).
-- =====================================================================
alter table public.pc_tasks add column if not exists due timestamptz;
