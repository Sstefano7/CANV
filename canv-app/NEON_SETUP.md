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

Neon es una base de datos PostgreSQL estándar serverless. **Solo se consume desde el servidor** mediante las funciones de `api/` (Vercel Functions) con el paquete oficial `@neondatabase/serverless`:

```bash
npm install @neondatabase/serverless
```

```typescript
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
const noticias = await sql`SELECT * FROM noticias WHERE is_published = true ORDER BY published_at DESC`;
```

El navegador nunca recibe credenciales de PostgreSQL: `src/lib/neonClient.ts` habla con `/api/query` y `/api/auth/*` mediante una cookie de sesión `HttpOnly`. Está prohibido cualquier variable `VITE_DATABASE_URL` o connection string en código cliente.

---

## 5. Variables de entorno y scripts

- Copiá `.env.example` a `.env.local` y completá `DATABASE_URL` (server-side), `APP_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` y `CLERK_SECRET_KEY`. Nunca uses el prefijo `VITE_` para secretos.
- Los scripts de `scripts/*.mjs` usan `process.env.DATABASE_URL` (+ `ADMIN_PASSWORD` / `TEST_PASSWORD` según el caso). Nunca llevan credenciales hardcodeadas.
- **Seguridad:** toda credencial que haya estado commiteada debe considerarse expuesta: rotala en Neon/Resend, eliminala del código y purga el historial Git de forma coordinada. Para producción usá un rol restringido y la autorización por endpoint definida en `api/policy.ts`.

## 6. Modo Local / Sin Conexión

La aplicación cuenta con datos iniciales en [`src/data/mockData.ts`](file:///d:/Proyectos/CANV/CANV/canv-app/src/data/mockData.ts) que varias páginas usan como estado inicial mientras cargan. Sin `DATABASE_URL`, las funciones de `api/` responden error visible (no hay modo demo total).

## 7. RPCs disponibles (vía `db.rpc(...)`, solo roles administrativos)

`generar_cuotas_mes`, `contar_socios_sin_cuota`, `resumen_cuotas_socio`, `propagar_pago_familiar`, `generar_cuotas_desde_alta` — definidos al final de `scripts/neon-schema.sql`.
