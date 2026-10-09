# CANV — Club Atlético Nueva Vizcaya (Neon-only)

Sitio institucional + gestión del club: socios, cuotas, plantel, fixture, tienda, noticias, galería, sponsors. SPA con React 19 + Vite 8 + TypeScript + React Router 7 + React Query 5. **Base de datos única: Neon Postgres** (`@neondatabase/serverless`). No se usa Supabase.

## Requisitos

- Node.js 22+, npm
- Proyecto en [Neon](https://neon.tech) con el esquema aplicado (ver `NEON_SETUP.md`)

## Setup

```bash
cd canv-app
cp .env.example .env.local   # completar DATABASE_URL (solo servidor)
npm install
npm run dev
```

Aplicar el esquema en Neon SQL Editor: `scripts/neon-schema.sql` (tablas + seeds + secuencia `CANV-xxxx` + vistas `partidos`/`palmares` + RPCs de cuotas).

Para una base existente, ejecutar antes la migración puntual `scripts/migrations/20261009_cuota_social_unica.sql`. Normaliza socios duplicados, conserva pagos aprobados y habilita la cuota social única.

Crear el superadmin (todo por env, nada hardcodeado):

```bash
DATABASE_URL=... ADMIN_EMAIL=admin@canv.com ADMIN_PASSWORD=... node scripts/setup_admin_neon.mjs
```

## Scripts

| Script            | Qué hace                                      |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Vite dev                                      |
| `npm run build`   | `tsc -b && vite build`                        |
| `npm run typecheck` | `tsc -b --noEmit`                           |
| `npm run lint`    | ESLint                                        |
| `npm run format` / `format:fix` | Prettier check / write         |
| `npm run test`    | Vitest (run)                                  |

CI (`.github/workflows/ci.yml`): `lint → typecheck → format → test → build` en Node 22.

## Estructura

- `src/pages/public/` (12), `src/pages/auth/` (6), `src/pages/admin/` (15, lazy)
- `api/` — funciones server-side para autenticación, consultas y recuperación de cuentas
- `src/lib/neonClient.ts` — cliente estilo query-builder que consume la API; no contiene credenciales DB
- `src/lib/db.ts` — exporta el cliente canonical `db` para todas las páginas de la aplicación
- `src/context/AuthContext.tsx` — sesión emitida por el servidor mediante cookie HttpOnly
- `src/types/neon.ts` — tipos locales (`User`, `Session`, `PostgrestError`)

## Deploy (Vercel)

- **Root Directory: `canv-app`** (el `package.json` de la raíz `CANV/` es legacy para otro esquema de deploy).
- `vercel.json` = rewrite SPA a `/index.html`.
- Variables server-side: `DATABASE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL` y, para Google, `CLERK_SECRET_KEY`.

## Seguridad

- Rotar toda credencial que haya estado commiteada y eliminarla del historial mediante un proceso coordinado.
- La aplicación no debe desplegarse si falta `DATABASE_URL` o si se define una variable `VITE_DATABASE_URL`.
