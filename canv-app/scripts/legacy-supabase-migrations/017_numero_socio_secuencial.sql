-- ============================================================
-- CANV — Migración 017: número de socio secuencial
-- Asigna automáticamente el número de socio por secuencia
-- (socio_number_seq, empieza en 1000 → CANV-1001, CANV-1002...)
-- en lugar del valor aleatorio generado en la app.
-- ============================================================

CREATE OR REPLACE FUNCTION public.asignar_numero_socio()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.numero_socio IS NULL OR NEW.numero_socio = '' THEN
    NEW.numero_socio := 'CANV-' || nextval('public.socio_number_seq')::text;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER socios_asignar_numero
  BEFORE INSERT ON public.socios
  FOR EACH ROW EXECUTE FUNCTION public.asignar_numero_socio();
