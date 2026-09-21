-- ============================================================
-- CANV — Migration v1.0.11 (Storage Buckets for admin uploads)
-- ============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('jugadores', 'jugadores', true, 2097152, '{image/jpeg,image/png,image/webp}'),
  ('disciplinas', 'disciplinas', true, 2097152, '{image/jpeg,image/png,image/webp}'),
  ('tienda', 'tienda', true, 5242880, '{image/jpeg,image/png,image/webp}')
ON CONFLICT (id) DO NOTHING;

-- Public read policies
CREATE POLICY "jugadores_public_read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'jugadores');

CREATE POLICY "disciplinas_public_read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'disciplinas');

CREATE POLICY "tienda_public_read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'tienda');

-- Authenticated upload policies
CREATE POLICY "jugadores_auth_upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'jugadores');

CREATE POLICY "disciplinas_auth_upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'disciplinas');

CREATE POLICY "tienda_auth_upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tienda');

-- Authenticated update/delete policies
CREATE POLICY "jugadores_auth_write" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'jugadores');

CREATE POLICY "disciplinas_auth_write" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'disciplinas');

CREATE POLICY "tienda_auth_write" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tienda');

CREATE POLICY "jugadores_auth_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'jugadores');

CREATE POLICY "disciplinas_auth_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'disciplinas');

CREATE POLICY "tienda_auth_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tienda');
