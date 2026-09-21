-- ============================================================
-- CANV — Crear Buckets faltantes (jugadores y tienda)
-- Ejecutar en: Supabase Dashboard > SQL Editor
-- ============================================================



-- 1. Crear el bucket de jugadores
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('jugadores', 'jugadores', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Políticas para jugadores
CREATE POLICY "jugadores_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'jugadores');

CREATE POLICY "jugadores_admin_write" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'jugadores')
  WITH CHECK (bucket_id = 'jugadores');


-- 2. Crear el bucket de tienda
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tienda', 'tienda', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Políticas para tienda
CREATE POLICY "tienda_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'tienda');

CREATE POLICY "tienda_admin_write" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'tienda')
  WITH CHECK (bucket_id = 'tienda');
