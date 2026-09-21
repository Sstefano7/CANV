-- ============================================================
-- CANV — Migración 010: Posiciones por disciplina + Vóley masculino
-- ============================================================

-- 1. Agregar columna positions (array de textos) a disciplinas
ALTER TABLE public.disciplinas
  ADD COLUMN IF NOT EXISTS positions TEXT[];

-- 2. Agregar nuevas disciplinas de Vóley
INSERT INTO public.disciplinas (name, category, sort_order, schedules, monto_mensual, positions) VALUES
  ('Vóley', 'Primera Masculino', 7, 'Mar y Jue 20:00hs', 15000.00, ARRAY['Armador', 'Central', 'Opuesto', 'Líbero', 'Punta Receptor']),
  ('Vóley', 'Cadetes Masculino', 8, 'Mié y Vie 17:00hs', 10000.00, ARRAY['Armador', 'Central', 'Opuesto', 'Líbero', 'Punta Receptor'])
ON CONFLICT DO NOTHING;

-- 3. Actualizar posiciones de disciplinas existentes
UPDATE public.disciplinas SET positions = ARRAY['Arquero', 'Defensor', 'Mediocampista', 'Delantero']
WHERE name = 'Fútbol' AND positions IS NULL;

UPDATE public.disciplinas SET positions = ARRAY['Base', 'Escolta', 'Alero', 'Ala Pívot', 'Pívot']
WHERE name = 'Básquet' AND positions IS NULL;

UPDATE public.disciplinas SET positions = ARRAY['Armadora', 'Central', 'Opuesta', 'Líbera', 'Punta Receptora']
WHERE name = 'Vóley' AND category = 'Primera Femenino' AND positions IS NULL;

UPDATE public.disciplinas SET positions = ARRAY['Arquero', 'Defensor', 'Extremo', 'Central', 'Delantero']
WHERE name = 'Handball' AND positions IS NULL;

UPDATE public.disciplinas SET positions = ARRAY['Delantero', 'Medio', 'Defensor']
WHERE name = 'Hockey sobre césped' AND positions IS NULL;

-- 4. Actualizar sort_order de disciplinas existentes para orden correcto
UPDATE public.disciplinas SET sort_order = 9 WHERE name = 'Handball' AND sort_order = 7;
UPDATE public.disciplinas SET sort_order = 10 WHERE name = 'Patín' AND sort_order = 8;
UPDATE public.disciplinas SET sort_order = 11 WHERE name = 'Hockey sobre césped' AND sort_order = 9;
UPDATE public.disciplinas SET sort_order = 6 WHERE name = 'Vóley' AND category = 'Primera Femenino' AND sort_order = 6;

-- 5. Actualizar horario de Vóley Femenino para distinguirlo
UPDATE public.disciplinas SET schedules = 'Lun y Mié 20:00hs'
WHERE name = 'Vóley' AND category = 'Primera Femenino';
