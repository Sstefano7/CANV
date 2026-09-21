-- ============================================================
-- CANV — Migración 015: Grupos familiares como entidad con nombre
-- + cuotas societarias y deportivas por separado
-- Ejecutar en: Supabase Dashboard > SQL Editor
-- ============================================================
-- Cambios:
--   1. Nueva tabla grupos_familiares (id, nombre, created_by).
--   2. Nueva tabla grupo_familiar_miembros (grupo, perfil, es_titular).
--   3. Migra los datos del esquema anterior (titular_id/integrante_id).
--   4. Elimina la tabla grupo_familiar vieja.
--   5. Elimina el plan "grupo_familiar" de cuotas_config.
--   6. Los generadores de cuotas crean filas SEPARADAS para cuota
--      societaria y deportiva. Los integrantes de un grupo familiar
--      NO generan cuota societaria (la cubre el titular) pero SÍ
--      generan su cuota deportiva (fix: antes no se generaba nada).
-- ============================================================

-- ============================================================
-- 1. TABLA: grupos_familiares
-- ============================================================
CREATE TABLE IF NOT EXISTS public.grupos_familiares (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre      TEXT NOT NULL,
  created_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.grupos_familiares ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 2. TABLA: grupo_familiar_miembros
--    Un socio solo puede pertenecer a UN grupo (UNIQUE profile_id).
--    Cada grupo tiene un único titular (índice parcial).
-- ============================================================
CREATE TABLE IF NOT EXISTS public.grupo_familiar_miembros (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  grupo_id    UUID NOT NULL REFERENCES public.grupos_familiares(id) ON DELETE CASCADE,
  profile_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  es_titular  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (grupo_id, profile_id),
  UNIQUE (profile_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_grupo_familiar_un_titular
  ON public.grupo_familiar_miembros(grupo_id)
  WHERE es_titular;

CREATE INDEX IF NOT EXISTS idx_grupo_miembro_profile
  ON public.grupo_familiar_miembros(profile_id);

ALTER TABLE public.grupo_familiar_miembros ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 3. POLICIES RLS (tras crear ambas tablas)
-- ============================================================
CREATE POLICY "grupos_familiares_select_own" ON public.grupos_familiares
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.grupo_familiar_miembros m
      WHERE m.grupo_id = id AND m.profile_id = auth.uid()
    )
  );

CREATE POLICY "grupos_familiares_admin_all" ON public.grupos_familiares
  FOR ALL USING (public.is_admin());

CREATE POLICY "miembros_select_own" ON public.grupo_familiar_miembros
  FOR SELECT USING (profile_id = auth.uid() OR public.is_admin());

CREATE POLICY "miembros_admin_all" ON public.grupo_familiar_miembros
  FOR ALL USING (public.is_admin());

-- ============================================================
-- 4. MIGRAR datos del esquema anterior
-- ============================================================
DO $$
DECLARE
  r RECORD;
  v_grupo_id UUID;
BEGIN
  FOR r IN
    SELECT DISTINCT titular_id
    FROM public.grupo_familiar
    WHERE is_titular = true
  LOOP
    INSERT INTO public.grupos_familiares (nombre, created_by)
    SELECT
      'Familia ' || COALESCE(split_part(p.full_name, ' ', 1), 'Sin apellido'),
      r.titular_id
    FROM public.profiles p
    WHERE p.id = r.titular_id
    RETURNING id INTO v_grupo_id;

    IF v_grupo_id IS NOT NULL THEN
      INSERT INTO public.grupo_familiar_miembros (grupo_id, profile_id, es_titular)
      VALUES (v_grupo_id, r.titular_id, true)
      ON CONFLICT (profile_id) DO NOTHING;

      INSERT INTO public.grupo_familiar_miembros (grupo_id, profile_id, es_titular)
      SELECT v_grupo_id, gf.integrante_id, false
      FROM public.grupo_familiar gf
      WHERE gf.titular_id = r.titular_id AND gf.is_titular = false
      ON CONFLICT (profile_id) DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- ============================================================
-- 5. ELIMINAR tabla vieja
-- ============================================================
DROP TABLE IF EXISTS public.grupo_familiar;

-- ============================================================
-- 6. ELIMINAR plan "grupo_familiar" de cuotas_config
--    y normalizar profiles que lo tenían como tipo de socio
-- ============================================================
DELETE FROM public.cuotas_config WHERE tipo = 'grupo_familiar';
UPDATE public.profiles SET tipo_socio = 'activo' WHERE tipo_socio = 'grupo_familiar';

-- ============================================================
-- 7. RPC: propagar_pago_familiar
--    Cuando el titular paga su cuota societaria, los integrantes
--    quedan con cuota societaria aprobada (monto 0).
-- ============================================================
CREATE OR REPLACE FUNCTION public.propagar_pago_familiar(
  p_titular_socio_id UUID,
  p_mes INT,
  p_anio INT,
  p_fecha_pago TIMESTAMPTZ DEFAULT NOW()
)
RETURNS INT  -- cantidad de integrantes cubiertos
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_titular_profile_id UUID;
  v_grupo_id UUID;
  v_integrante RECORD;
  v_socio_id UUID;
  v_creados INT := 0;
BEGIN
  SELECT profile_id INTO v_titular_profile_id
  FROM socios WHERE id = p_titular_socio_id;

  IF v_titular_profile_id IS NULL THEN
    RETURN 0;
  END IF;

  -- Grupo donde este perfil es titular
  SELECT m.grupo_id INTO v_grupo_id
  FROM grupo_familiar_miembros m
  WHERE m.profile_id = v_titular_profile_id AND m.es_titular = true
  LIMIT 1;

  IF v_grupo_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_integrante IN
    SELECT m.profile_id
    FROM grupo_familiar_miembros m
    WHERE m.grupo_id = v_grupo_id AND m.es_titular = false
  LOOP
    SELECT id INTO v_socio_id
    FROM socios WHERE profile_id = v_integrante.profile_id;

    IF v_socio_id IS NULL THEN CONTINUE; END IF;

    -- Si tenía una societaria pendiente generada, aprobarla con monto 0
    UPDATE pagos
    SET estado = 'aprobado', monto = 0, cuota_tipo = 'grupo_familiar', fecha_pago = p_fecha_pago
    WHERE socio_id = v_socio_id
      AND periodo_mes = p_mes
      AND periodo_anio = p_anio
      AND tipo_pago = 'societaria'
      AND estado = 'pendiente';

    IF FOUND THEN
      v_creados := v_creados + 1;
    ELSE
      INSERT INTO pagos (
        socio_id, profile_id, periodo_mes, periodo_anio,
        monto, estado, tipo_pago, cuota_tipo, fecha_pago
      )
      SELECT
        v_socio_id, v_integrante.profile_id, p_mes, p_anio,
        0, 'aprobado', 'societaria', 'grupo_familiar', p_fecha_pago
      WHERE NOT EXISTS (
        SELECT 1 FROM pagos
        WHERE socio_id = v_socio_id
          AND periodo_mes = p_mes
          AND periodo_anio = p_anio
          AND tipo_pago = 'societaria'
      );

      IF FOUND THEN v_creados := v_creados + 1; END IF;
    END IF;
  END LOOP;

  RETURN v_creados;
END;
$$;

-- ============================================================
-- 8. RPC: generar_cuotas_desde_alta
--    Genera cuotas retroactivas desde el alta.
--    Societaria y deportiva en filas separadas.
--    Integrantes de grupo: solo deportiva (societaria la cubre el titular).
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

  -- Integrante NO titular: la societaria la cubre el grupo
  SELECT EXISTS (
    SELECT 1 FROM grupo_familiar_miembros
    WHERE profile_id = v_profile_id AND es_titular = false
  ) INTO v_es_integrante;

  v_base_monto := 0;
  IF NOT v_es_integrante THEN
    SELECT COALESCE(monto, 0) INTO v_base_monto
    FROM cuotas_config
    WHERE tipo = COALESCE(v_tipo_socio, 'activo');
  END IF;

  -- Cuota deportiva: SIEMPRE para jugadores (incluso integrantes de grupo)
  v_depo_monto := 0;
  IF v_role = 'jugador' THEN
    SELECT COALESCE(SUM(d.monto_mensual), 0) INTO v_depo_monto
    FROM jugadores j
    JOIN disciplinas d ON d.id = j.disciplina_id
    WHERE j.profile_id = v_profile_id
      AND j.is_archived = false;
  END IF;

  v_start_mes  := EXTRACT(MONTH FROM v_created_at)::INT;
  v_start_anio := EXTRACT(YEAR FROM v_created_at)::INT;
  v_cur_mes    := EXTRACT(MONTH FROM NOW())::INT;
  v_cur_anio   := EXTRACT(YEAR FROM NOW())::INT;

  WHILE (v_start_anio < v_cur_anio)
     OR (v_start_anio = v_cur_anio AND v_start_mes <= v_cur_mes)
  LOOP
    -- Cuota societaria (base) — solo si no está cubierta por grupo
    IF v_base_monto > 0 THEN
      INSERT INTO pagos (
        socio_id, profile_id, periodo_mes, periodo_anio,
        monto, estado, tipo_pago, cuota_tipo
      )
      SELECT
        p_socio_id, v_profile_id, v_start_mes, v_start_anio,
        v_base_monto, 'pendiente', 'societaria', v_tipo_socio
      WHERE NOT EXISTS (
        SELECT 1 FROM pagos
        WHERE socio_id = p_socio_id
          AND periodo_mes = v_start_mes
          AND periodo_anio = v_start_anio
          AND tipo_pago = 'societaria'
      );

      IF FOUND THEN v_creados := v_creados + 1; END IF;
    END IF;

    -- Cuota deportiva — independiente de la societaria
    IF v_depo_monto > 0 THEN
      INSERT INTO pagos (
        socio_id, profile_id, periodo_mes, periodo_anio,
        monto, estado, tipo_pago, cuota_tipo
      )
      SELECT
        p_socio_id, v_profile_id, v_start_mes, v_start_anio,
        v_depo_monto, 'pendiente', 'deportiva', NULL
      WHERE NOT EXISTS (
        SELECT 1 FROM pagos
        WHERE socio_id = p_socio_id
          AND periodo_mes = v_start_mes
          AND periodo_anio = v_start_anio
          AND tipo_pago = 'deportiva'
      );

      IF FOUND THEN v_creados := v_creados + 1; END IF;
    END IF;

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
-- 9. RPC: generar_cuotas_mes
--    Crea cuotas pendientes del mes para socios activos aprobados.
--    Societaria y deportiva en filas separadas.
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
  v_total_creado  NUMERIC;
  v_creo_alguna   BOOLEAN;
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
    v_total_creado := 0;
    v_creo_alguna  := false;

    -- Integrante NO titular: la societaria la cubre el grupo
    SELECT EXISTS (
      SELECT 1 FROM grupo_familiar_miembros
      WHERE profile_id = v_socio.profile_id AND es_titular = false
    ) INTO v_es_integrante;

    -- Cuota societaria (base) — solo si no está cubierta por grupo
    IF NOT v_es_integrante THEN
      SELECT COALESCE(cuotas_config.monto, 0) INTO v_base_monto
      FROM cuotas_config
      WHERE tipo = COALESCE(v_socio.tipo_socio, 'activo');

      IF v_base_monto > 0 THEN
        INSERT INTO pagos (socio_id, profile_id, periodo_mes, periodo_anio, monto, estado, tipo_pago, cuota_tipo)
        SELECT v_socio.socio_id, v_socio.profile_id, p_mes, p_anio, v_base_monto, 'pendiente', 'societaria', COALESCE(v_socio.tipo_socio, 'activo')
        WHERE NOT EXISTS (
          SELECT 1 FROM pagos
          WHERE socio_id = v_socio.socio_id
            AND periodo_mes = p_mes
            AND periodo_anio = p_anio
            AND tipo_pago = 'societaria'
        );
        IF FOUND THEN
          v_total_creado := v_total_creado + v_base_monto;
          v_creo_alguna  := true;
        END IF;
      END IF;
    END IF;

    -- Cuota deportiva — SIEMPRE para jugadores (incluso integrantes de grupo)
    IF v_socio.role = 'jugador' THEN
      SELECT COALESCE(SUM(d.monto_mensual), 0) INTO v_depo_monto
      FROM jugadores j
      JOIN disciplinas d ON d.id = j.disciplina_id
      WHERE j.profile_id = v_socio.profile_id
        AND j.is_archived = false;

      IF v_depo_monto > 0 THEN
        INSERT INTO pagos (socio_id, profile_id, periodo_mes, periodo_anio, monto, estado, tipo_pago, cuota_tipo)
        SELECT v_socio.socio_id, v_socio.profile_id, p_mes, p_anio, v_depo_monto, 'pendiente', 'deportiva', NULL
        WHERE NOT EXISTS (
          SELECT 1 FROM pagos
          WHERE socio_id = v_socio.socio_id
            AND periodo_mes = p_mes
            AND periodo_anio = p_anio
            AND tipo_pago = 'deportiva'
        );
        IF FOUND THEN
          v_total_creado := v_total_creado + v_depo_monto;
          v_creo_alguna  := true;
        END IF;
      END IF;
    END IF;

    socio_nombre := v_socio.full_name;
    numero_socio := v_socio.numero_socio;
    monto        := v_total_creado;
    creada       := v_creo_alguna;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- ============================================================
-- 10. RPC: contar_socios_sin_cuota
--    Cuenta socios activos sin cuota societaria del mes.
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
        AND px.tipo_pago = 'societaria'
    );
$$;

-- ============================================================
-- 11. Permisos
-- ============================================================
GRANT EXECUTE ON FUNCTION public.propagar_pago_familiar TO authenticated;
GRANT EXECUTE ON FUNCTION public.generar_cuotas_desde_alta TO authenticated;
GRANT EXECUTE ON FUNCTION public.generar_cuotas_mes TO authenticated;
GRANT EXECUTE ON FUNCTION public.contar_socios_sin_cuota TO authenticated;
