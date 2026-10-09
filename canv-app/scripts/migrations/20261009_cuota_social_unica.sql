-- Ejecutar una sola vez en Neon SQL Editor antes de desplegar la cuota social única.
-- Conserva los pagos aprobados; solo normaliza registros pendientes o rechazados.
BEGIN;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_tipo_socio_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_tipo_socio_check
  CHECK (tipo_socio IN ('socio', 'cadete', 'activo', 'familiar', 'honorario', 'vitalicio'));

ALTER TABLE socios DROP CONSTRAINT IF EXISTS socios_tipo_socio_check;
ALTER TABLE socios ADD CONSTRAINT socios_tipo_socio_check
  CHECK (tipo_socio IN ('socio', 'activo', 'cadete', 'familiar', 'honorario', 'vitalicio'));

INSERT INTO cuotas_config (tipo, monto, descripcion)
VALUES (
  'socio',
  COALESCE((SELECT monto FROM cuotas_config WHERE tipo = 'activo' LIMIT 1), 8000),
  'Cuota social general del club'
)
ON CONFLICT (tipo) DO NOTHING;

-- Conserva la ficha de socio más antigua y reasigna sus pagos antes de eliminar duplicados.
WITH socios_duplicados AS (
  SELECT id, profile_id,
         first_value(id) OVER (PARTITION BY profile_id ORDER BY created_at, id) AS socio_principal
  FROM socios
)
UPDATE pagos p
SET socio_id = d.socio_principal
FROM socios_duplicados d
WHERE p.socio_id = d.id AND d.id <> d.socio_principal;

WITH socios_duplicados AS (
  SELECT id, profile_id,
         first_value(id) OVER (PARTITION BY profile_id ORDER BY created_at, id) AS socio_principal
  FROM socios
)
DELETE FROM socios s
USING socios_duplicados d
WHERE s.id = d.id AND d.id <> d.socio_principal;

UPDATE pagos p
SET profile_id = s.profile_id
FROM socios s
WHERE p.profile_id IS NULL AND p.socio_id = s.id;

-- La actualización anterior puede revelar duplicados históricos por período.
-- En cada colisión se conserva un comprobante aprobado por sobre una deuda pendiente.
DROP INDEX IF EXISTS uq_pagos_profile_periodo_tipo;
DELETE FROM pagos newer
USING pagos older
WHERE newer.profile_id IS NOT NULL
  AND older.profile_id = newer.profile_id
  AND older.tipo_pago = newer.tipo_pago
  AND older.periodo_mes = newer.periodo_mes
  AND older.periodo_anio = newer.periodo_anio
  AND (CASE WHEN older.estado = 'aprobado' THEN 0 ELSE 1 END, older.created_at, older.id) <
      (CASE WHEN newer.estado = 'aprobado' THEN 0 ELSE 1 END, newer.created_at, newer.id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_socios_profile_id ON socios(profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pagos_profile_periodo_tipo
  ON pagos (profile_id, tipo_pago, periodo_mes, periodo_anio)
  WHERE profile_id IS NOT NULL;

-- La cuota oficial actualiza socios activos y deudas abiertas, nunca importes aprobados.
WITH cuota AS (
  SELECT monto FROM cuotas_config WHERE tipo = 'socio'
)
UPDATE socios s
SET monto_cuota = cuota.monto, updated_at = now()
FROM cuota
WHERE s.tipo_socio <> 'vitalicio'
  AND s.estado NOT IN ('inactivo', 'suspendido');

WITH cuota AS (
  SELECT monto FROM cuotas_config WHERE tipo = 'socio'
), deportiva AS (
  SELECT COALESCE((SELECT monto FROM cuotas_config WHERE tipo = 'deportiva' LIMIT 1), 0) AS monto
)
UPDATE pagos pg
SET monto = cuota.monto + CASE WHEN p.role = 'jugador' THEN deportiva.monto ELSE 0 END,
    updated_at = now()
FROM profiles p
CROSS JOIN cuota
CROSS JOIN deportiva
WHERE pg.profile_id = p.id
  AND pg.tipo_pago = 'societaria'
  AND pg.estado <> 'aprobado';

COMMIT;
