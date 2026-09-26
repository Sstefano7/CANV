# Guía de Configuración de Base de Datos Neon para C.A.N.V.

Esta guía detalla los pasos para poner en marcha la base de datos PostgreSQL en **[Neon](https://neon.tech)** para el Club Atlético Nueva Vizcaya.

---

## 1. Crear el Proyecto en Neon

1. Ingresá a [neon.tech](https://neon.tech) e iniciá sesión o creá tu cuenta gratuita.
2. Hacé clic en **"Create Project"**.
3. Asignale un nombre al proyecto (por ejemplo: `canv-db` o `club-nueva-vizcaya`).
4. Seleccioná la región más cercana (por ejemplo: `South America (São Paulo)` o `US East`).
5. Neon creará automáticamente una base de datos PostgreSQL serverless y te mostrará la cadena de conexión (`DATABASE_URL`).

---

## 2. Ejecutar el Script de Esquema (Schema)

En este repositorio tenés el archivo completo listo para correr:
[`scripts/neon-schema.sql`](file:///d:/Proyectos/CANV/CANV/canv-app/scripts/neon-schema.sql)

### Pasos:
1. En el panel de control de tu proyecto en Neon, andá a la pestaña **"SQL Editor"**.
2. Abrí el archivo `scripts/neon-schema.sql`, copiá todo su contenido y pegalo en el editor.
3. Hacé clic en **"Run"** (o presiona `Ctrl + Enter`).
4. Esto creará todas las tablas con sus índices y cargará los datos iniciales de CANV:
   - Categorías de fútbol: *Primera División*, *Reserva Sub-25* y *Fútbol Femenino*.
   - Noticias del club (incluyendo la clasificación a la final).
   - Configuración de cuotas societarias (Cadete, Activo, Grupo Familiar).
   - Palmarés y títulos oficiales.
   - Sponsors institucionales.

---

## 3. Estructura de Tablas Creadas

| Tabla | Descripción |
|---|---|
| `profiles` | Perfiles de socios, jugadores, profesores y administradores |
| `socios` | Registro oficial de socios, números de carnet y estados |
| `cuotas_config` | Valores mensuales de las cuotas societarias |
| `disciplinas` | Categorías de fútbol del club |
| `jugadores` | Planteles de Primera, Reserva Sub-25 y Femenino |
| `cuerpo_tecnico` | Cuerpos técnicos de cada división |
| `matches` | Fixture, partidos y resultados |
| `noticias` | Publicaciones y novedades institucionales |
| `logros` | Títulos y reconocimientos históricos |
| `productos` | Tienda oficial de indumentaria |
| `galeria` | Fotos y eventos del club |
| `sponsors` | Patrocinadores oficiales |
| `grupos_familiares` | Gestión de grupos y titulares familiares |
| `grupo_familiar_miembros` | Integrantes asociados a cada grupo |
| `pagos` | Registro de cuotas y comprobantes |

---

## 4. Conexión con la Aplicación

Neon es una base de datos PostgreSQL estándar serverless. Hay dos formas principales de consumirla en producción:

### Opción A: Vía Backend / API Serverless (Recomendada)
Podés conectar una API ligera (Node.js/Express, Fastify, Next.js API Routes o Cloudflare Workers/Vercel Functions) utilizando el paquete oficial `@neondatabase/serverless`:

```bash
npm install @neondatabase/serverless
```

```typescript
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
const noticias = await sql`SELECT * FROM noticias WHERE is_published = true ORDER BY published_at DESC`;
```

### Opción B: Directo desde el Frontend con `@neondatabase/serverless` (HTTP Query)
Neon permite realizar consultas SQL seguras mediante HTTP a través del driver serverless usando la URL de conexión con token de consulta (`DATABASE_URL`).

---

## 5. Modo Local / Sin Conexión
La aplicación actualmente cuenta con un sistema de datos simulados en [`src/data/mockData.ts`](file:///d:/Proyectos/CANV/CANV/canv-app/src/data/mockData.ts). Si las credenciales no están cargadas en `.env.local`, el sistema funciona al 100% en modo de demostración para visualización, pruebas y navegación fluida.
