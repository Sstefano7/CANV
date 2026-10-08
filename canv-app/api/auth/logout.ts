import {
  clearSession,
  hash,
  method,
  sql,
  type ApiRequest,
  type ApiResponse,
} from '../../server/api-shared.js';

function sessionToken(req: ApiRequest): string | null {
  const raw = req.headers.cookie;
  const cookies = Array.isArray(raw) ? raw.join(';') : raw || '';
  const match = cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('canv_session='));
  return match ? decodeURIComponent(match.slice('canv_session='.length)) : null;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  try {
    const token = sessionToken(req);
    if (token) {
      await sql()`UPDATE app_sessions SET revoked_at = now() WHERE token_hash = ${hash(token)}`;
    }
  } catch (err) {
    console.error('[Logout] No se pudo revocar la sesión.', err);
  }
  clearSession(res);
  return res.status(200).json({ ok: true });
}
