-- ============================================================
-- CANV (Neon-only) — Rol restringido para la aplicación
-- Ejecutar COMO OWNER en Neon Dashboard > SQL Editor.
-- Si un statement falla, los demás igual sirven: correr de a uno
-- y avisar cuál falló con su mensaje completo.
--
-- Si Neon bloquea el CREATE ROLE vía SQL, crear el rol desde el
-- dashboard (Roles > Add role > nombre: canv_app) y saltear al paso 2.
-- Después: Roles > canv_app > Reset password, y armar la connection
-- string con ese usuario para .env.local.
-- ============================================================

-- 1. Crear el rol (solo si no existe)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'canv_app') THEN
    CREATE ROLE canv_app WITH LOGIN;
  END IF;
END
$$;

-- 2. Uso del schema
GRANT USAGE ON SCHEMA public TO canv_app;

-- 3. DML en todas las tablas actuales de la app
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO canv_app;

-- 4. DML automático en tablas que se creen a futuro
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO canv_app;

-- 5. Secuencias (socio_number_seq del trigger CANV-xxxx + seriales)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO canv_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO canv_app;

-- 6. RPCs de cuotas — grants EXPLÍCITOS (no usar
--    "ON ALL FUNCTIONS": barrería funciones de la extensión
--    pgcrypto como encrypt() y Neon lo rechaza).
GRANT EXECUTE ON FUNCTION generar_cuotas_mes(INT, INT) TO canv_app;
GRANT EXECUTE ON FUNCTION contar_socios_sin_cuota(INT, INT) TO canv_app;
GRANT EXECUTE ON FUNCTION resumen_cuotas_socio(UUID) TO canv_app;
GRANT EXECUTE ON FUNCTION propagar_pago_familiar(UUID) TO canv_app;
GRANT EXECUTE ON FUNCTION propagar_pago_familiar(UUID, INT, INT) TO canv_app;
GRANT EXECUTE ON FUNCTION generar_cuotas_desde_alta(UUID) TO canv_app;
GRANT EXECUTE ON FUNCTION generar_cuotas_desde_alta(UUID, BOOLEAN) TO canv_app;

