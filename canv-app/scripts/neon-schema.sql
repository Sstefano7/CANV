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
    phone VARCHAR(50),
    birth_date DATE,
    dni VARCHAR(20) UNIQUE,
    address TEXT,
    avatar_url TEXT,
    role VARCHAR(50) NOT NULL DEFAULT 'socio' CHECK (role IN ('socio', 'admin', 'superadmin', 'jugador', 'profesor')),
    account_status VARCHAR(50) NOT NULL DEFAULT 'pendiente' CHECK (account_status IN ('pendiente', 'aprobado', 'rechazado')),
    member_status VARCHAR(50) DEFAULT 'pendiente' CHECK (member_status IN ('al_dia', 'moroso', 'no_socio', 'pendiente')),
    tipo_socio VARCHAR(50) DEFAULT 'activo' CHECK (tipo_socio IN ('cadete', 'activo', 'familiar', 'honorario')),
    discipline_id UUID,
    es_grupo_familiar BOOLEAN DEFAULT false,
    approved_at TIMESTAMPTZ,
    rejected_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 2. SOCIOS (socios)
-- ============================================================
CREATE TABLE IF NOT EXISTS socios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    numero_socio VARCHAR(50) UNIQUE NOT NULL,
    tipo_socio VARCHAR(50) NOT NULL DEFAULT 'activo' CHECK (tipo_socio IN ('activo', 'cadete', 'familiar', 'honorario', 'vitalicio')),
    estado VARCHAR(50) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'al_dia', 'moroso', 'suspendido', 'inactivo')),
    fecha_alta DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento DATE,
    monto_cuota NUMERIC(10, 2) NOT NULL DEFAULT 8000.00,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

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
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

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
    is_captain BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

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

-- ============================================================
-- 11. GALERÍA DE FOTOS (galeria)
-- ============================================================
CREATE TABLE IF NOT EXISTS galeria (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    image_url TEXT NOT NULL,
    title VARCHAR(255),
    event_name VARCHAR(255),
    is_featured BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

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
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(grupo_id, profile_id)
);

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
('cadete', 5000.00, 'Cuota societaria para menores de 18 años'),
('activo', 8000.00, 'Cuota societaria estándar para mayores de 18 años'),
('grupo_familiar', 15000.00, 'Cuota grupo familiar con cobertura de cuota societaria')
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
