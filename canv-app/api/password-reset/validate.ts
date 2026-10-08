import { hash, method, sql, type ApiRequest, type ApiResponse } from '../_shared.js';

function tokenFromRequest(req: ApiRequest): string {
  const fromQuery = req.query?.token;
  if (typeof fromQuery === 'string') return fromQuery;
  return '';
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['GET'])) return;
  const token = tokenFromRequest(req);
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return res.status(200).json({ valid: false, error: 'El enlace de recuperación no es válido.' });
  }
  const db = sql();
  const rows = await db`
    SELECT email FROM password_resets
    WHERE token_hash = ${hash(token)}
      AND used = false
      AND expires_at > now()
    LIMIT 1
  `;
  if (!rows[0]) {
    return res.status(200).json({ valid: false, error: 'El enlace de recuperación es inválido, utilizado o expirado.' });
  }
  return res.status(200).json({ valid: true });
}
