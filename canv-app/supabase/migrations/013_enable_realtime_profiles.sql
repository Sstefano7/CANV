-- ============================================================
-- CANV — Migración 013: Habilitar Realtime para tabla profiles
-- Ejecutar en: Supabase Dashboard > SQL Editor
-- ============================================================

-- Necesario para que Supabase pueda enviar el "antes" y "después"
-- de cada UPDATE, no solo las columnas cambiadas.
ALTER TABLE public.profiles REPLICA IDENTITY FULL;

-- Agregar profiles a la publicación de Realtime de Supabase
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
