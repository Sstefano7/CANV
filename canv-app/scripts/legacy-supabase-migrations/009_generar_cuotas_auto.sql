-- ============================================================
-- CANV — Migración 009: Auto-generación de cuotas
-- ============================================================

-- ============================================================
-- 1. Función: generar_cuotas_mes
--    Crea cuotas pendientes para todos los socios activos
--    que aún no tienen cuota generada para ese mes/año
-- ============================================================
CREATE OR REPLACE FUNCTION public.generar_cuotas_mes(p_mes INT, p_anio INT)
RETURNS TABLE(socio_nombre TEXT, numero_socio TEXT, monto NUMERIC, creada BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_socio RECORD;
  v_base_monto NUMERIC;
  v_depo_monto NUMERIC;
  v_total NUMERIC;
  v_existente INT;
BEGIN
  FOR v_socio IN
    SELECT
      s.id AS socio_id,
      s.numero_socio,
      s.profile_id,
      p.full_name,
      p.tipo_socio,
      p.role
    FROM socios s
    JOIN profiles p ON p.id = s.profile_id
    WHERE s.estado = 'activo'
      AND p.account_status = 'aprobado'
  LOOP
    -- Check if pago already exists for this socio + period
    SELECT COUNT(*) INTO v_existente
    FROM pagos
    WHERE socio_id = v_socio.socio_id
      AND periodo_mes = p_mes
      AND periodo_anio = p_anio;

    IF v_existente > 0 THEN
      socio_nombre := v_socio.full_name;
      numero_socio := v_socio.numero_socio;
      monto := 0;
      creada := false;
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Base fee from cuotas_config
    SELECT COALESCE(cuotas_config.monto, 0) INTO v_base_monto
    FROM cuotas_config
    WHERE tipo = COALESCE(v_socio.tipo_socio, 'activo');

    -- Deportiva fee if jugador
    v_depo_monto := 0;
    IF v_socio.role = 'jugador' THEN
      SELECT COALESCE(SUM(d.monto_mensual), 0) INTO v_depo_monto
      FROM jugadores j
      JOIN disciplinas d ON d.id = j.disciplina_id
      WHERE j.profile_id = v_socio.profile_id
        AND j.is_archived = false;
    END IF;

    v_total := v_base_monto + v_depo_monto;

    INSERT INTO pagos (socio_id, profile_id, periodo_mes, periodo_anio, monto, estado, tipo_pago)
    VALUES (v_socio.socio_id, v_socio.profile_id, p_mes, p_anio, v_total, 'pendiente', 'societaria');

    socio_nombre := v_socio.full_name;
    numero_socio := v_socio.numero_socio;
    monto := v_total;
    creada := true;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- ============================================================
-- 2. Función: contar_cuotas_pendientes_mes
--    Cuenta cuántos socios activos faltan generar para un mes
-- ============================================================
CREATE OR REPLACE FUNCTION public.contar_socios_sin_cuota(p_mes INT, p_anio INT)
RETURNS INT
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INT
  FROM socios s
  JOIN profiles p ON p.id = s.profile_id
  WHERE s.estado = 'activo'
    AND p.account_status = 'aprobado'
    AND NOT EXISTS (
      SELECT 1 FROM pagos px
      WHERE px.socio_id = s.id
        AND px.periodo_mes = p_mes
        AND px.periodo_anio = p_anio
    );
$$;

-- ============================================================
-- 3. Función: resumen_cuotas_socio
--    Devuelve el estado de pago de un socio en un año
-- ============================================================
CREATE OR REPLACE FUNCTION public.resumen_cuotas_socio(p_socio_id UUID, p_anio INT DEFAULT EXTRACT(YEAR FROM NOW())::INT)
RETURNS TABLE(mes INT, monto NUMERIC, estado TEXT, fecha_pago TIMESTAMPTZ)
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT periodo_mes, monto, estado, fecha_pago
  FROM pagos
  WHERE socio_id = p_socio_id AND periodo_anio = p_anio
  ORDER BY periodo_mes;
$$;

-- Fix: asegurar que el CHECK de tipo_pago incluya 'societaria'
-- Dropear constraint viejo primero, actualizar valores, luego recrear
ALTER TABLE public.pagos DROP CONSTRAINT IF EXISTS pagos_tipo_pago_check;
UPDATE public.pagos SET tipo_pago = 'societaria' WHERE tipo_pago IS NULL OR tipo_pago NOT IN ('societaria', 'deportiva');
ALTER TABLE public.pagos ADD CONSTRAINT pagos_tipo_pago_check CHECK (tipo_pago IN ('societaria', 'deportiva'));

-- Grant access to authenticated users (so the app can call these)
GRANT EXECUTE ON FUNCTION public.generar_cuotas_mes TO authenticated;
GRANT EXECUTE ON FUNCTION public.contar_socios_sin_cuota TO authenticated;
GRANT EXECUTE ON FUNCTION public.resumen_cuotas_socio TO authenticated;

-- ============================================================
-- 4. Asegurar storage bucket galeria (por si no existe)
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('galeria', 'galeria', true, 10485760, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;
