-- ============================================================
-- CANV — Migración 014: Cuotas Familiares
-- Ejecutar en: Supabase Dashboard > SQL Editor
-- ============================================================

-- ============================================================
-- 1. Agregar is_titular a grupo_familiar
--    Indica si ese integrante es el que paga la cuota del grupo
-- ============================================================
ALTER TABLE public.grupo_familiar
  ADD COLUMN IF NOT EXISTS is_titular BOOLEAN NOT NULL DEFAULT FALSE;

-- Índice para búsqueda eficiente por titular
CREATE INDEX IF NOT EXISTS idx_grupo_familiar_titular
  ON public.grupo_familiar(titular_id);

CREATE INDEX IF NOT EXISTS idx_grupo_familiar_integrante
  ON public.grupo_familiar(integrante_id);

-- ============================================================
-- 2. Función: propagar_pago_familiar
--    Cuando el titular aprueba su cuota societaria, se crean
--    registros "aprobado" para todos los integrantes del grupo.
--    La cuota deportiva de cada integrante NO se cubre (es propia).
-- ============================================================
CREATE OR REPLACE FUNCTION public.propagar_pago_familiar(
  p_titular_socio_id UUID,
  p_mes INT,
  p_anio INT,
  p_fecha_pago TIMESTAMPTZ DEFAULT NOW()
)
RETURNS INT  -- cantidad de registros creados para integrantes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_titular_profile_id UUID;
  v_integrante         RECORD;
  v_socio_id           UUID;
  v_creados            INT := 0;
BEGIN
  -- Obtener profile_id del socio titular
  SELECT profile_id INTO v_titular_profile_id
  FROM socios WHERE id = p_titular_socio_id;

  IF v_titular_profile_id IS NULL THEN
    RETURN 0;
  END IF;

  -- Iterar sobre los integrantes del grupo (donde este profile es titular)
  FOR v_integrante IN
    SELECT gf.integrante_id AS profile_id
    FROM grupo_familiar gf
    WHERE gf.titular_id = v_titular_profile_id
      AND gf.is_titular = false   -- solo los NO titulares
  LOOP
    -- Obtener el socio_id del integrante
    SELECT id INTO v_socio_id
    FROM socios WHERE profile_id = v_integrante.profile_id;

    IF v_socio_id IS NULL THEN CONTINUE; END IF;

    -- Insertar cuota aprobada solo si no existe para ese período
    INSERT INTO pagos (
      socio_id, profile_id, periodo_mes, periodo_anio,
      monto, estado, tipo_pago, cuota_tipo, fecha_pago
    )
    SELECT
      v_socio_id,
      v_integrante.profile_id,
      p_mes,
      p_anio,
      0,               -- monto 0: cuota societaria cubierta por el grupo
      'aprobado',
      'societaria',
      'grupo_familiar',
      p_fecha_pago
    WHERE NOT EXISTS (
      SELECT 1 FROM pagos
      WHERE socio_id = v_socio_id
        AND periodo_mes = p_mes
        AND periodo_anio = p_anio
        AND tipo_pago = 'societaria'
    );

    IF FOUND THEN v_creados := v_creados + 1; END IF;
  END LOOP;

  RETURN v_creados;
END;
$$;

-- ============================================================
-- 3. Función: generar_cuotas_desde_alta
--    Al aprobar un usuario, genera cuotas pendientes retroactivas
--    desde el mes de registro hasta el mes actual.
--    Si es integrante no titular de un grupo familiar, no genera
--    cuota propia (la cubre el titular).
-- ============================================================
CREATE OR REPLACE FUNCTION public.generar_cuotas_desde_alta(p_socio_id UUID)
RETURNS INT  -- cantidad de cuotas generadas
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_profile_id   UUID;
  v_tipo_socio   TEXT;
  v_role         TEXT;
  v_created_at   TIMESTAMPTZ;
  v_base_monto   NUMERIC;
  v_depo_monto   NUMERIC;
  v_total        NUMERIC;
  v_start_mes    INT;
  v_start_anio   INT;
  v_cur_mes      INT;
  v_cur_anio     INT;
  v_creados      INT := 0;
  v_es_integrante BOOLEAN;
BEGIN
  SELECT s.profile_id, p.tipo_socio, p.role, p.created_at
  INTO v_profile_id, v_tipo_socio, v_role, v_created_at
  FROM socios s
  JOIN profiles p ON p.id = s.profile_id
  WHERE s.id = p_socio_id;

  IF v_profile_id IS NULL THEN RETURN 0; END IF;

  -- Si es integrante (no titular) de un grupo familiar, no genera cuota propia
  SELECT EXISTS (
    SELECT 1 FROM grupo_familiar
    WHERE integrante_id = v_profile_id
      AND is_titular = false
  ) INTO v_es_integrante;

  IF v_es_integrante THEN RETURN 0; END IF;

  -- Calcular monto base desde cuotas_config
  SELECT COALESCE(monto, 0) INTO v_base_monto
  FROM cuotas_config
  WHERE tipo = COALESCE(v_tipo_socio, 'activo');

  -- Calcular cuota deportiva si es jugador
  v_depo_monto := 0;
  IF v_role = 'jugador' THEN
    SELECT COALESCE(SUM(d.monto_mensual), 0) INTO v_depo_monto
    FROM jugadores j
    JOIN disciplinas d ON d.id = j.disciplina_id
    WHERE j.profile_id = v_profile_id
      AND j.is_archived = false;
  END IF;

  v_total      := v_base_monto + v_depo_monto;
  v_start_mes  := EXTRACT(MONTH FROM v_created_at)::INT;
  v_start_anio := EXTRACT(YEAR FROM v_created_at)::INT;
  v_cur_mes    := EXTRACT(MONTH FROM NOW())::INT;
  v_cur_anio   := EXTRACT(YEAR FROM NOW())::INT;

  -- Generar una cuota por cada mes desde el alta hasta hoy
  WHILE (v_start_anio < v_cur_anio)
     OR (v_start_anio = v_cur_anio AND v_start_mes <= v_cur_mes)
  LOOP
    INSERT INTO pagos (
      socio_id, profile_id, periodo_mes, periodo_anio,
      monto, estado, tipo_pago
    )
    SELECT
      p_socio_id, v_profile_id, v_start_mes, v_start_anio,
      v_total, 'pendiente', 'societaria'
    WHERE NOT EXISTS (
      SELECT 1 FROM pagos
      WHERE socio_id = p_socio_id
        AND periodo_mes = v_start_mes
        AND periodo_anio = v_start_anio
    );

    IF FOUND THEN v_creados := v_creados + 1; END IF;

    -- Avanzar al siguiente mes
    v_start_mes := v_start_mes + 1;
    IF v_start_mes > 12 THEN
      v_start_mes  := 1;
      v_start_anio := v_start_anio + 1;
    END IF;
  END LOOP;

  RETURN v_creados;
END;
$$;

-- ============================================================
-- 4. Reemplazar generar_cuotas_mes
--    Salteamos a los integrantes no titulares de grupos familiares
--    (su cuota societaria la cubre el pago del titular).
-- ============================================================
CREATE OR REPLACE FUNCTION public.generar_cuotas_mes(p_mes INT, p_anio INT)
RETURNS TABLE(socio_nombre TEXT, numero_socio TEXT, monto NUMERIC, creada BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_socio         RECORD;
  v_base_monto    NUMERIC;
  v_depo_monto    NUMERIC;
  v_total         NUMERIC;
  v_existente     INT;
  v_es_integrante BOOLEAN;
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
    -- Saltear integrantes no titulares (el titular paga por ellos)
    SELECT EXISTS (
      SELECT 1 FROM grupo_familiar
      WHERE integrante_id = v_socio.profile_id
        AND is_titular = false
    ) INTO v_es_integrante;

    IF v_es_integrante THEN CONTINUE; END IF;

    -- Si ya tiene cuota para este mes, reportar sin crear
    SELECT COUNT(*) INTO v_existente
    FROM pagos
    WHERE socio_id = v_socio.socio_id
      AND periodo_mes = p_mes
      AND periodo_anio = p_anio;

    IF v_existente > 0 THEN
      socio_nombre := v_socio.full_name;
      numero_socio := v_socio.numero_socio;
      monto        := 0;
      creada       := false;
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Monto base societario
    SELECT COALESCE(cuotas_config.monto, 0) INTO v_base_monto
    FROM cuotas_config
    WHERE tipo = COALESCE(v_socio.tipo_socio, 'activo');

    -- Cuota deportiva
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
    monto        := v_total;
    creada       := true;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- ============================================================
-- 5. Permisos
-- ============================================================
GRANT EXECUTE ON FUNCTION public.propagar_pago_familiar TO authenticated;
GRANT EXECUTE ON FUNCTION public.generar_cuotas_desde_alta TO authenticated;
GRANT EXECUTE ON FUNCTION public.generar_cuotas_mes TO authenticated;
