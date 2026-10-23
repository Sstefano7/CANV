-- ============================================================
-- CLUB ATLÉTICO NUEVA VIZCAYA (C.A.N.V.)
-- Script de Base de Datos PostgreSQL para Neon (neon.tech)
-- ============================================================

-- Extensiones recomendadas
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. PERFILES DE USUARIO (profiles)
-- ============================================================
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash TEXT,
    phone VARCHAR(50),
    birth_date DATE,
    dni VARCHAR(20) UNIQUE,
    address TEXT,
    avatar_url TEXT,
    role VARCHAR(50) NOT NULL DEFAULT 'socio' CHECK (role IN ('socio', 'admin', 'superadmin', 'jugador', 'profesor')),
    account_status VARCHAR(50) NOT NULL DEFAULT 'pendiente' CHECK (account_status IN ('pendiente', 'aprobado', 'rechazado')),
    member_status VARCHAR(50) DEFAULT 'pendiente' CHECK (member_status IN ('al_dia', 'moroso', 'no_socio', 'pendiente')),
    tipo_socio VARCHAR(50) DEFAULT 'socio' CHECK (tipo_socio IN ('socio', 'cadete', 'activo', 'familiar', 'honorario', 'vitalicio')),
    clerk_id VARCHAR(255) UNIQUE,
    discipline_id UUID,
    es_grupo_familiar BOOLEAN DEFAULT false,
    approved_at TIMESTAMPTZ,
    approved_by UUID,
    rejected_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Migración idempotente para bases anteriores (columnas agregadas después).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS approved_by UUID;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS clerk_id VARCHAR(255);
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_clerk_id ON profiles(clerk_id) WHERE clerk_id IS NOT NULL;

-- Unificar el catálogo usado por la UI y por la base en instalaciones existentes.
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_tipo_socio_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_tipo_socio_check
  CHECK (tipo_socio IN ('socio', 'cadete', 'activo', 'familiar', 'honorario', 'vitalicio'));

-- ============================================================
-- 2. SOCIOS (socios)
-- ============================================================
CREATE TABLE IF NOT EXISTS socios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    numero_socio VARCHAR(50) UNIQUE NOT NULL,
    card_token VARCHAR(64) UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
    tipo_socio VARCHAR(50) NOT NULL DEFAULT 'socio' CHECK (tipo_socio IN ('socio', 'activo', 'cadete', 'familiar', 'honorario', 'vitalicio')),
    estado VARCHAR(50) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'al_dia', 'moroso', 'suspendido', 'inactivo')),
    fecha_alta DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento DATE,
    monto_cuota NUMERIC(10, 2) NOT NULL DEFAULT 8000.00,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE socios ADD COLUMN IF NOT EXISTS card_token VARCHAR(64);
UPDATE socios SET card_token = encode(gen_random_bytes(24), 'hex') WHERE card_token IS NULL;
ALTER TABLE socios ALTER COLUMN card_token SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_socios_card_token ON socios(card_token);

-- ============================================================
-- 3. CONFIGURACIÓN DE CUOTAS (cuotas_config)
-- ============================================================
CREATE TABLE IF NOT EXISTS cuotas_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(50) UNIQUE NOT NULL,
    monto NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    descripcion TEXT,
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 4. DISCIPLINAS Y CATEGORÍAS (disciplinas)
-- CANV cuenta con fútbol en 3 categorías principales
-- ============================================================
CREATE TABLE IF NOT EXISTS disciplinas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT,
    monto_mensual NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    icon_url TEXT,
    schedules TEXT,
    positions TEXT[] DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Migración idempotente para bases existentes
ALTER TABLE disciplinas ADD COLUMN IF NOT EXISTS schedules TEXT;
ALTER TABLE disciplinas ADD COLUMN IF NOT EXISTS positions TEXT[] DEFAULT '{}';


-- ============================================================
-- 5. JUGADORES (jugadores)
-- ============================================================
CREATE TABLE IF NOT EXISTS jugadores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
    full_name VARCHAR(255) NOT NULL,
    position VARCHAR(100) NOT NULL,
    shirt_number INT,
    birth_date DATE,
    nationality VARCHAR(100) DEFAULT 'Argentina',
    photo_url TEXT,
    celebration_photo_url TEXT,
    fifa_stats JSONB,
    is_captain BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Migración idempotente para bases existentes
ALTER TABLE jugadores ADD COLUMN IF NOT EXISTS celebration_photo_url TEXT;
ALTER TABLE jugadores ADD COLUMN IF NOT EXISTS fifa_stats JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'jugadores_festejo_requiere_estadisticas'
  ) THEN
    ALTER TABLE jugadores
      ADD CONSTRAINT jugadores_festejo_requiere_estadisticas
      CHECK (
        celebration_photo_url IS NULL OR (
          jsonb_typeof(fifa_stats) = 'object' AND (
            fifa_stats ?& ARRAY['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']
            OR fifa_stats ?& ARRAY['diving', 'handling', 'kicking', 'reflexes', 'speed', 'positioning']
          )
        )
      );
  END IF;
END $$;

-- ============================================================
-- 6. CUERPO TÉCNICO (cuerpo_tecnico)
-- ============================================================
CREATE TABLE IF NOT EXISTS cuerpo_tecnico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(100) NOT NULL,
    photo_url TEXT,
    bio TEXT,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 7. FIXTURE Y PARTIDOS (matches)
-- ============================================================
CREATE TABLE IF NOT EXISTS matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
    opponent_name VARCHAR(255) NOT NULL,
    opponent_logo_url TEXT,
    match_date TIMESTAMPTZ NOT NULL,
    location VARCHAR(20) NOT NULL CHECK (location IN ('local', 'visitante')),
    venue_name VARCHAR(255),
    result VARCHAR(100) DEFAULT 'Pendiente',
    home_score INT,
    away_score INT,
    competition VARCHAR(255) DEFAULT 'Liga Federalense de Fútbol',
    notes TEXT,
    is_featured BOOLEAN DEFAULT false,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 8. NOTICIAS (noticias)
-- ============================================================
CREATE TABLE IF NOT EXISTS noticias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    excerpt TEXT,
    content TEXT NOT NULL,
    image_url TEXT,
    category VARCHAR(100) NOT NULL DEFAULT 'Fútbol',
    is_published BOOLEAN NOT NULL DEFAULT true,
    is_featured BOOLEAN NOT NULL DEFAULT false,
    published_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE noticias ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES profiles(id) ON DELETE SET NULL;


-- ============================================================
-- 9. LOGROS Y PALMARÉS (logros)
-- ============================================================
CREATE TABLE IF NOT EXISTS logros (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    disciplina_id UUID REFERENCES disciplinas(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    competition VARCHAR(255) NOT NULL,
    year INT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 10. TIENDA / PRODUCTOS (productos)
-- ============================================================
CREATE TABLE IF NOT EXISTS productos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2) NOT NULL,
    image_url TEXT,
    category VARCHAR(100) NOT NULL CHECK (category IN ('camisetas', 'shorts', 'accesorios', 'otros')),
    stock INT NOT NULL DEFAULT 0,
    is_available BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS galeria (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    image_url TEXT NOT NULL,
    title VARCHAR(255),
    event_name VARCHAR(255),
    category VARCHAR(100) DEFAULT 'general',
    year VARCHAR(50),
    is_featured BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Migración idempotente para galeria
ALTER TABLE galeria ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'general';
ALTER TABLE galeria ADD COLUMN IF NOT EXISTS year VARCHAR(50);


-- ============================================================
-- 12. SPONSORS (sponsors)
-- ============================================================
CREATE TABLE IF NOT EXISTS sponsors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    logo_url TEXT,
    website_url TEXT,
    tier VARCHAR(50) NOT NULL CHECK (tier IN ('principal', 'oficial', 'colaborador')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 13. GRUPOS FAMILIARES (grupos_familiares & miembros)
-- ============================================================
CREATE TABLE IF NOT EXISTS grupos_familiares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(255) NOT NULL,
    titular_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grupo_familiar_miembros (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL REFERENCES grupos_familiares(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    es_titular BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(grupo_id, profile_id),
    UNIQUE(profile_id)
);

-- Migración idempotente para bases creadas con versiones anteriores
-- del schema (sin es_titular / sin UNIQUE por perfil).
ALTER TABLE grupo_familiar_miembros ADD COLUMN IF NOT EXISTS es_titular BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grupo_familiar_miembros_profile_id_key') THEN
    ALTER TABLE grupo_familiar_miembros ADD CONSTRAINT grupo_familiar_miembros_profile_id_key UNIQUE (profile_id);
  END IF;
END
$$;

-- Un solo titular por grupo
CREATE UNIQUE INDEX IF NOT EXISTS uq_miembro_titular_por_grupo
  ON grupo_familiar_miembros (grupo_id) WHERE es_titular = true;

-- ============================================================
-- 14. PAGOS Y CUOTAS (pagos)
-- ============================================================
CREATE TABLE IF NOT EXISTS pagos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    socio_id UUID REFERENCES socios(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    tipo_pago VARCHAR(50) NOT NULL DEFAULT 'societaria' CHECK (tipo_pago IN ('societaria', 'deportiva')),
    disciplina_id UUID REFERENCES disciplinas(id) ON DELETE SET NULL,
    periodo_mes INT NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
    periodo_anio INT NOT NULL,
    monto NUMERIC(10, 2) NOT NULL,
    estado VARCHAR(50) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
    metodo VARCHAR(50) DEFAULT 'transferencia',
    comprobante_url TEXT,
    fecha_pago TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Un único registro de socio por perfil. Los pagos históricos se conservan y se reasignan al registro más antiguo.
WITH socios_duplicados AS (
  SELECT id, profile_id,
         first_value(id) OVER (PARTITION BY profile_id ORDER BY created_at, id) AS socio_principal
  FROM socios
), pagos_reasignados AS (
  UPDATE pagos p
  SET socio_id = d.socio_principal
  FROM socios_duplicados d
  WHERE p.socio_id = d.id AND d.id <> d.socio_principal
  RETURNING p.id
)
DELETE FROM socios s
USING socios_duplicados d
WHERE s.id = d.id AND d.id <> d.socio_principal;

UPDATE pagos p
SET profile_id = s.profile_id
FROM socios s
WHERE p.profile_id IS NULL AND p.socio_id = s.id;

-- Una cuota de un tipo y período solo puede existir una vez por perfil. Se conserva primero
-- cualquier pago aprobado y, entre filas del mismo estado, el registro más antiguo.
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

-- ============================================================
-- 15. AUDITORÍA Y REGISTROS (audit_logs)
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    user_email VARCHAR(255),
    user_name VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    entity VARCHAR(100) NOT NULL,
    entity_id VARCHAR(255),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);

-- ============================================================
-- 16. HISTORIAL DE BACKUPS (system_backups)
-- ============================================================
CREATE TABLE IF NOT EXISTS system_backups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    filename VARCHAR(255) NOT NULL,
    backup_type VARCHAR(50) NOT NULL DEFAULT 'manual' CHECK (backup_type IN ('manual', 'programado')),
    status VARCHAR(50) NOT NULL DEFAULT 'completado' CHECK (status IN ('completado', 'fallido', 'en_progreso')),
    tables_included TEXT[] DEFAULT '{}',
    total_records INT DEFAULT 0,
    size_bytes BIGINT DEFAULT 0,
    created_by VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 17. CONFIGURACIÓN DEL SISTEMA (system_settings)
-- ============================================================
CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- ÍNDICES PARA ALTO RENDIMIENTO
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_socios_profile_id ON socios(profile_id);
CREATE INDEX IF NOT EXISTS idx_socios_numero ON socios(numero_socio);
CREATE INDEX IF NOT EXISTS idx_noticias_slug ON noticias(slug);
CREATE INDEX IF NOT EXISTS idx_noticias_published ON noticias(is_published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_date ON matches(match_date DESC);
CREATE INDEX IF NOT EXISTS idx_pagos_periodo ON pagos(periodo_anio, periodo_mes);
CREATE INDEX IF NOT EXISTS idx_pagos_estado ON pagos(estado);
CREATE INDEX IF NOT EXISTS idx_jugadores_disciplina ON jugadores(disciplina_id);

-- ============================================================
-- DATOS INICIALES SEMILLA (SEED DATA C.A.N.V.)
-- ============================================================

-- 1. Cuotas base
INSERT INTO cuotas_config (tipo, monto, descripcion) VALUES
('socio', 8000.00, 'Cuota social general del club'),
('cadete', 5000.00, 'Cuota societaria para menores de 18 años'),
('activo', 8000.00, 'Cuota societaria estándar para mayores de 18 años'),
('grupo_familiar', 15000.00, 'Cuota grupo familiar con cobertura de cuota societaria'),
('deportiva', 25000.00, 'Cuota deportiva mensual por disciplina (jugadores)')
ON CONFLICT (tipo) DO UPDATE SET monto = EXCLUDED.monto, descripcion = EXCLUDED.descripcion;

-- 2. Disciplinas oficiales del club (Fútbol: 3 categorías)
INSERT INTO disciplinas (id, name, category, description, monto_mensual, is_active, sort_order) VALUES
('11111111-1111-1111-1111-111111111111', 'Fútbol Masculino', 'Primera División', 'Plantel Superior de Primera División de la Liga Federalense.', 0.00, true, 1),
('22222222-2222-2222-2222-222222222222', 'Fútbol Masculino', 'Reserva Sub-25', 'Plantel de Reserva Sub-25 y proyección competitiva.', 0.00, true, 2),
('33333333-3333-3333-3333-333333333333', 'Fútbol Femenino', 'Primera División Femenino', 'Plantel Oficial de Fútbol Femenino de Primera División.', 0.00, true, 3)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, description = EXCLUDED.description;

-- 3. Noticias oficiales de CANV
INSERT INTO noticias (title, slug, excerpt, content, image_url, category, is_published, is_featured, published_at) VALUES
('Primera División a la Gran Final tras culminar primera en la tabla general', 'primera-division-a-la-gran-final', 'El plantel superior de Primera División disputará la gran final tras adjudicarse el 1° puesto de la fase regular.', 'Con una campaña formidable y un rendimiento de alto nivel, la Primera División del Club Atlético Nueva Vizcaya aseguró su clasificación a la gran final del campeonato. Tras quedar en lo más alto de la tabla de posiciones en la fase regular, el equipo buscará coronar el esfuerzo de todo el año junto a su gente.', '/images/primera.jpg', 'Primera División', true, true, now()),
('La Reserva Sub-25 avanza firme en el campeonato regional', 'reserva-sub-25-avanza-firme', 'El semillero y la proyección de Nueva Vizcaya demostraron solidez con victorias clave.', 'El plantel Sub-25 de CANV continúa demostrando el gran trabajo formativo y técnico. Con una identidad de juego basada en el compromiso y la entrega, la Reserva se afianza entre los mejores del certamen.', '/images/reserva.jpg', 'Reserva Sub-25', true, false, now() - interval '3 days'),
('El Plantel Femenino debuta con contundente actuación', 'plantel-femenino-debuta-contundente', 'Gran presentación del equipo femenino en la apertura del certamen regional.', 'Las futbolistas de Nueva Vizcaya completaron una destacada presentación con gran despliegue táctico y corazón rojinegro, consolidando el crecimiento del fútbol femenino en nuestra institución.', '/images/femenino.jpg', 'Femenino', true, false, now() - interval '6 days')
ON CONFLICT (slug) DO NOTHING;

-- 4. Logros del Club
INSERT INTO logros (title, competition, year, notes, disciplina_id) VALUES
('Campeón Torneo Apertura', 'Liga Federalense de Fútbol', 2024, 'Primera División Masculino', '11111111-1111-1111-1111-111111111111'),
('Campeón Provincial de Entre Ríos', 'Federación Entrerriana', 2023, 'Título histórico para la institución', '11111111-1111-1111-1111-111111111111'),
('Campeón Reserva Sub-25', 'Liga Federalense de Fútbol', 2022, 'Plantel de Reserva invicto', '22222222-2222-2222-2222-222222222222')
ON CONFLICT DO NOTHING;

-- 5. Sponsors iniciales
INSERT INTO sponsors (name, logo_url, website_url, tier, is_active, sort_order) VALUES
('Municipalidad de Federal', '', 'https://federal.gob.ar', 'principal', true, 1),
('Agroservicios del Litoral', '', '', 'oficial', true, 2),
('Transportes Vizcaya', '', '', 'colaborador', true, 3)
ON CONFLICT DO NOTHING;

-- ============================================================
-- 15. COMPAT NEON-ONLY (sin Supabase)
-- Número de socio secuencial CANV-xxxx, vistas compat y RPCs de cuotas
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS socio_number_seq START 1000;

CREATE OR REPLACE FUNCTION asignar_numero_socio() RETURNS trigger AS $$
BEGIN
  IF NEW.numero_socio IS NULL OR NEW.numero_socio = '' THEN
    NEW.numero_socio := 'CANV-' || nextval('socio_number_seq');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_asignar_numero_socio ON socios;
CREATE TRIGGER trg_asignar_numero_socio
  BEFORE INSERT ON socios
  FOR EACH ROW EXECUTE FUNCTION asignar_numero_socio();

-- Vistas de compatibilidad (la app puede usar partidos/palmares o matches/logros)
CREATE OR REPLACE VIEW partidos AS SELECT * FROM matches;
CREATE OR REPLACE VIEW palmares AS SELECT * FROM logros;

-- Pagos a profesores (faltaba en schema Neon)
CREATE TABLE IF NOT EXISTS pagos_profesores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    periodo_mes INT NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
    periodo_anio INT NOT NULL,
    monto NUMERIC(10, 2) NOT NULL,
    estado VARCHAR(50) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
    fecha_pago TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- RPC: generar cuotas societarias (+deportiva si es jugador) para un mes (SOLO desde el alta del socio)
CREATE OR REPLACE FUNCTION generar_cuotas_mes(p_mes INT, p_anio INT) RETURNS INT AS $$
DECLARE
  v_count INT := 0;
  r RECORD;
  v_monto NUMERIC;
  v_societaria NUMERIC;
  v_deportiva NUMERIC;
  v_periodo_date DATE;
BEGIN
  v_periodo_date := make_date(p_anio, p_mes, 1);
  SELECT monto INTO v_societaria FROM cuotas_config WHERE tipo = 'activo' LIMIT 1;
  SELECT monto INTO v_deportiva FROM cuotas_config WHERE tipo = 'deportiva' LIMIT 1;
  v_societaria := COALESCE(v_societaria, 8000);
  v_deportiva := COALESCE(v_deportiva, 0);

  FOR r IN
    SELECT p.id, p.role, p.tipo_socio, p.es_grupo_familiar,
           COALESCE(s.fecha_alta, p.created_at::date, CURRENT_DATE) AS fecha_registro,
           (SELECT m.es_titular FROM grupo_familiar_miembros m WHERE m.profile_id = p.id LIMIT 1) AS es_titular
    FROM profiles p
    LEFT JOIN socios s ON s.profile_id = p.id
    WHERE p.account_status = 'aprobado'
  LOOP
    -- Integrantes no titulares no generan societaria propia
    IF r.es_grupo_familiar AND COALESCE(r.es_titular, false) = false THEN
      CONTINUE;
    END IF;

    -- No generar cuotas para meses previos a la fecha de alta/registro
    IF v_periodo_date < date_trunc('month', r.fecha_registro)::DATE THEN
      CONTINUE;
    END IF;

    SELECT monto INTO v_monto FROM cuotas_config WHERE tipo = r.tipo_socio LIMIT 1;
    v_monto := COALESCE(v_monto, v_societaria);
    IF r.role = 'jugador' THEN
      v_monto := v_monto + v_deportiva;
    END IF;
    INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
    VALUES (r.id, 'societaria', p_mes, p_anio, v_monto, 'pendiente')
    ON CONFLICT DO NOTHING;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- RPC: propagar pago del titular a integrantes (monto 0, aprobado)
CREATE OR REPLACE FUNCTION propagar_pago_familiar(p_pago_id UUID) RETURNS VOID AS $$
DECLARE
  v_grupo UUID;
  v_mes INT;
  v_anio INT;
BEGIN
  SELECT periodo_mes, periodo_anio INTO v_mes, v_anio FROM pagos WHERE id = p_pago_id;
  SELECT m.grupo_id INTO v_grupo
  FROM pagos pg
  JOIN grupo_familiar_miembros m ON m.profile_id = pg.profile_id AND m.es_titular = true
  WHERE pg.id = p_pago_id LIMIT 1;
  IF v_grupo IS NULL THEN RETURN; END IF;
  INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
  SELECT m.profile_id, 'societaria', v_mes, v_anio, 0, 'aprobado'
  FROM grupo_familiar_miembros m
  WHERE m.grupo_id = v_grupo AND m.es_titular = false
  ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- Overload para compatibilidad si se llama con titular_socio_id + periodo
CREATE OR REPLACE FUNCTION propagar_pago_familiar(p_titular_socio_id UUID, p_mes INT, p_anio INT) RETURNS VOID AS $$
DECLARE
  v_grupo UUID;
  v_profile UUID;
BEGIN
  SELECT profile_id INTO v_profile FROM socios WHERE id = p_titular_socio_id LIMIT 1;
  IF v_profile IS NULL THEN v_profile := p_titular_socio_id; END IF;
  SELECT m.grupo_id INTO v_grupo
  FROM grupo_familiar_miembros m
  WHERE m.profile_id = v_profile AND m.es_titular = true
  LIMIT 1;
  IF v_grupo IS NULL THEN RETURN; END IF;
  INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
  SELECT m.profile_id, 'societaria', p_mes, p_anio, 0, 'aprobado'
  FROM grupo_familiar_miembros m
  WHERE m.grupo_id = v_grupo AND m.es_titular = false
  ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- RPC: cuotas retroactivas desde el alta del socio ÚNICAMENTE para el socio especificado
CREATE OR REPLACE FUNCTION generar_cuotas_desde_alta(p_profile UUID) RETURNS INT AS $$
DECLARE
  v_alta DATE;
  v_m DATE;
  v_count INT := 0;
  r RECORD;
  v_monto NUMERIC;
  v_societaria NUMERIC;
  v_deportiva NUMERIC;
BEGIN
  SELECT COALESCE(s.fecha_alta, p.created_at::DATE, CURRENT_DATE) INTO v_alta
  FROM profiles p
  LEFT JOIN socios s ON s.profile_id = p.id
  WHERE p.id = p_profile LIMIT 1;

  IF v_alta IS NULL THEN RETURN 0; END IF;

  SELECT monto INTO v_societaria FROM cuotas_config WHERE tipo = 'activo' LIMIT 1;
  SELECT monto INTO v_deportiva FROM cuotas_config WHERE tipo = 'deportiva' LIMIT 1;
  v_societaria := COALESCE(v_societaria, 8000);
  v_deportiva := COALESCE(v_deportiva, 0);

  SELECT p.id, p.role, p.tipo_socio, p.es_grupo_familiar,
         (SELECT m.es_titular FROM grupo_familiar_miembros m WHERE m.profile_id = p.id LIMIT 1) AS es_titular
  INTO r
  FROM profiles p
  WHERE p.id = p_profile LIMIT 1;

  IF r.id IS NULL THEN RETURN 0; END IF;
  IF r.es_grupo_familiar AND COALESCE(r.es_titular, false) = false THEN
    RETURN 0;
  END IF;

  SELECT monto INTO v_monto FROM cuotas_config WHERE tipo = r.tipo_socio LIMIT 1;
  v_monto := COALESCE(v_monto, v_societaria);
  IF r.role = 'jugador' THEN
    v_monto := v_monto + v_deportiva;
  END IF;

  v_m := date_trunc('month', v_alta)::DATE;
  WHILE v_m <= date_trunc('month', CURRENT_DATE)::DATE LOOP
    INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
    VALUES (r.id, 'societaria', EXTRACT(MONTH FROM v_m)::INT, EXTRACT(YEAR FROM v_m)::INT, v_monto, 'pendiente')
    ON CONFLICT DO NOTHING;
    v_count := v_count + 1;
    v_m := (v_m + INTERVAL '1 month')::DATE;
  END LOOP;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Overload para compatibilidad si se llama con p_socio_id
CREATE OR REPLACE FUNCTION generar_cuotas_desde_alta(p_socio_id UUID, p_is_socio_id BOOLEAN DEFAULT true) RETURNS INT AS $$
DECLARE
  v_profile UUID;
BEGIN
  SELECT profile_id INTO v_profile FROM socios WHERE id = p_socio_id LIMIT 1;
  IF v_profile IS NULL THEN v_profile := p_socio_id; END IF;
  RETURN generar_cuotas_desde_alta(v_profile);
END;
$$ LANGUAGE plpgsql;


CREATE OR REPLACE FUNCTION contar_socios_sin_cuota(p_mes INT, p_anio INT) RETURNS INT AS $$
DECLARE
  v_periodo_date DATE;
BEGIN
  v_periodo_date := make_date(p_anio, p_mes, 1);
  RETURN (
    SELECT COUNT(*)::INT FROM profiles p
    LEFT JOIN socios s ON s.profile_id = p.id
    WHERE p.account_status = 'aprobado'
      AND v_periodo_date >= date_trunc('month', COALESCE(s.fecha_alta, p.created_at::date, CURRENT_DATE))::DATE
      AND NOT EXISTS (
        SELECT 1 FROM pagos pg
        WHERE pg.profile_id = p.id AND pg.periodo_mes = p_mes AND pg.periodo_anio = p_anio
      )
  );
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION resumen_cuotas_socio(p_profile UUID) RETURNS TABLE (
  periodo_mes INT, periodo_anio INT, monto NUMERIC, estado VARCHAR
) AS $$
BEGIN
  RETURN QUERY
  SELECT pg.periodo_mes, pg.periodo_anio, pg.monto, pg.estado
  FROM pagos pg WHERE pg.profile_id = p_profile
  ORDER BY pg.periodo_anio DESC, pg.periodo_mes DESC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- 22. RECUPERACIÓN DE CONTRASEÑAS (password_resets)
-- ============================================================
CREATE TABLE IF NOT EXISTS password_resets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    token VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets(token);
CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets(email);

-- Los enlaces antiguos en texto plano dejan de ser válidos. Las nuevas emisiones
-- almacenan únicamente SHA-256(token), por lo que una lectura de DB no permite
-- restablecer una cuenta.
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS token_hash CHAR(64);
ALTER TABLE password_resets ALTER COLUMN token DROP NOT NULL;
UPDATE password_resets SET used = true, token = NULL WHERE token IS NOT NULL AND token_hash IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_password_resets_token_hash
  ON password_resets(token_hash) WHERE token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS password_reset_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_hash CHAR(64) NOT NULL,
    ip_hash CHAR(64) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_email
  ON password_reset_requests(email_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_ip
  ON password_reset_requests(ip_hash, created_at DESC);

-- Sesiones opacas: solo el hash llega a PostgreSQL; el token vive en una cookie
-- HttpOnly y expira en el servidor.
CREATE TABLE IF NOT EXISTS app_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash CHAR(64) NOT NULL UNIQUE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_profile ON app_sessions(profile_id);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expires ON app_sessions(expires_at);

CREATE TABLE IF NOT EXISTS member_card_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip_hash CHAR(64) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_member_card_requests_ip ON member_card_requests(ip_hash, created_at DESC);
