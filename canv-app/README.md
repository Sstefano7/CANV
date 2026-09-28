# CANV — Club Atlético Nueva Vizcaya (Neon-only)

Sitio institucional + gestión del club: socios, cuotas, plantel, fixture, tienda, noticias, galería, sponsors. SPA con React 19 + Vite 8 + TypeScript + React Router 7 + React Query 5. **Base de datos única: Neon Postgres** (`@neondatabase/serverless`). No se usa Supabase.

## Requisitos

- Node.js 22+, npm
- Proyecto en [Neon](https://neon.tech) con el esquema aplicado (ver `NEON_SETUP.md`)

## Setup

```bash
cd canv-app
cp .env.example .env.local   # completar VITE_DATABASE_URL
npm install
npm run dev
```

Aplicar el esquema en Neon SQL Editor: `scripts/neon-schema.sql` (tablas + seeds + secuencia `CANV-xxxx` + vistas `partidos`/`palmares` + RPCs de cuotas).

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
- `src/lib/neonHandler.ts` — capa SQL Neon con allowlist de tablas + RPCs permitidos
- `src/lib/neonClient.ts` — cliente estilo query-builder (`from/auth/storage/channel/rpc`)
- `src/lib/supabaseClient.ts` — alias histórico: exporta el cliente Neon como `supabase` para no tocar las 30+ páginas que lo importan
- `src/context/AuthContext.tsx` — sesión Neon (`password_hash` con `crypt`, localStorage `canv_neon_session`)
- `src/types/neon.ts` — tipos locales (`User`, `Session`, `PostgrestError`)

## Deploy (Vercel)

- **Root Directory: `canv-app`** (el `package.json` de la raíz `CANV/` es legacy para otro esquema de deploy).
- `vercel.json` = rewrite SPA a `/index.html`.
- Variables: `VITE_DATABASE_URL` con **rol restringido de Neon** (nunca el owner).

## Seguridad

- Rotar la credencial `owner` que estuvo commiteada; usar rol de app con grants mínimos.
- A futuro: mover las consultas a una API serverless (ver `NEON_SETUP.md` Opción A) en vez de Neon directo desde el browser.
