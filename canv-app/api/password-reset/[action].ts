import {
  body,
  hash,
  method,
  sql,
  type ApiRequest,
  type ApiResponse,
  validPassword,
} from '../../server/api-shared.js';

function actionFromRequest(req: ApiRequest): string {
  const action = req.query?.action;
  return typeof action === 'string' ? action : '';
}

function tokenFromRequest(req: ApiRequest): string {
  const token = req.query?.token;
  return typeof token === 'string' ? token : '';
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const action = actionFromRequest(req);

  if (action === 'validate') {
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
      return res
        .status(200)
        .json({ valid: false, error: 'El enlace de recuperación es inválido, utilizado o expirado.' });
    }
    return res.status(200).json({ valid: true });
  }

  if (action === 'complete') {
    if (!method(req, res, ['POST'])) return;
    const { token, password } = body<{ token?: unknown; password?: unknown }>(req);
    if (
      typeof token !== 'string' ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(token) ||
      !validPassword(password)
    ) {
      return res
        .status(400)
        .json({ error: 'El enlace o la contraseña no cumplen los requisitos de seguridad.' });
    }

    const db = sql();
    const updated = await db`
      WITH consumed AS (
        UPDATE password_resets
        SET used = true
        WHERE token_hash = ${hash(token)}
          AND used = false
          AND expires_at > now()
        RETURNING email
      )
      UPDATE profiles p
      SET password_hash = crypt(${password}, gen_salt('bf')), updated_at = now()
      FROM consumed
      WHERE lower(p.email) = lower(consumed.email)
      RETURNING p.id
    `;
    if (!updated[0]) {
      return res
        .status(400)
        .json({ error: 'El enlace de recuperación es inválido, utilizado o expirado.' });
    }
    return res.status(200).json({ ok: true });
  }

  return res.status(404).json({ error: 'Acción de recuperación desconocida.' });
}
