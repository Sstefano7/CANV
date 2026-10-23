import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
};

export type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string | string[]) => void;
};

export interface Actor {
  id: string;
  email: string;
  role: 'socio' | 'admin' | 'superadmin' | 'jugador' | 'profesor';
  accountStatus: 'pendiente' | 'aprobado' | 'rechazado';
}

export function sql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL no está configurada.');
  return neon(connectionString);
}

export function method(req: ApiRequest, res: ApiResponse, allowed: string[]): boolean {
  if (!req.method || !allowed.includes(req.method)) {
    res.setHeader('Allow', allowed);
    res.status(405).json({ error: 'Método no permitido.' });
    return false;
  }
  return true;
}

export function body<T>(req: ApiRequest): T {
  if (!req.body || typeof req.body !== 'object') return {} as T;
  return req.body as T;
}

function cookieValue(req: ApiRequest, name: string): string | null {
  const raw = req.headers.cookie;
  const cookies = Array.isArray(raw) ? raw.join(';') : raw || '';
  const match = cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function createSession(res: ApiResponse, actorId: string): Promise<void> {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  const db = sql();
  await db`
    INSERT INTO app_sessions (token_hash, profile_id, expires_at)
    VALUES (${hash(token)}, ${actorId}, ${expiresAt.toISOString()})
  `;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `canv_session=${encodeURIComponent(token)}; Path=/; HttpOnly${secure}; SameSite=Lax; Max-Age=604800`,
  );
}

export function clearSession(res: ApiResponse): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `canv_session=; Path=/; HttpOnly${secure}; SameSite=Lax; Max-Age=0`);
}

export async function currentActor(req: ApiRequest): Promise<Actor | null> {
  const token = cookieValue(req, 'canv_session');
  if (!token) return null;

  const db = sql();
  const rows = await db`
    SELECT p.id, p.email, p.role, p.account_status
    FROM app_sessions s
    JOIN profiles p ON p.id = s.profile_id
    WHERE s.token_hash = ${hash(token)}
      AND s.expires_at > now()
      AND s.revoked_at IS NULL
    LIMIT 1
  `;
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    email: rows[0].email,
    role: rows[0].role,
    accountStatus: rows[0].account_status,
  } as Actor;
}

export async function requireActor(req: ApiRequest, res: ApiResponse): Promise<Actor | null> {
  const actor = await currentActor(req);
  if (!actor) res.status(401).json({ error: 'Se requiere una sesión válida.' });
  return actor;
}

export function isAdmin(actor: Actor): boolean {
  return actor.role === 'admin' || actor.role === 'superadmin';
}

export function isSuperAdmin(actor: Actor): boolean {
  return actor.role === 'superadmin';
}

export { validPassword, escapeHtml } from '../src/lib/security.js';

export function requestIp(req: ApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return value?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
}
