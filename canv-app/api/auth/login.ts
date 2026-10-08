import { body, createSession, method, sql, type ApiRequest, type ApiResponse } from '../../server/api-shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const { email, password } = body<{ email?: unknown; password?: unknown }>(req);
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Correo y contraseña son obligatorios.' });
  }

  const db = sql();
  const rows = await db`
    SELECT id, full_name, email, phone, birth_date, dni, address, avatar_url,
           role, account_status, member_status, tipo_socio, discipline_id,
           es_grupo_familiar, approved_at, created_at, updated_at
    FROM profiles
    WHERE lower(email) = lower(${email.trim()})
      AND password_hash = crypt(${password}, password_hash)
    LIMIT 1
  `;
  if (!rows[0]) return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });

  const profile = rows[0];
  const socios = await db`SELECT * FROM socios WHERE profile_id = ${profile.id} LIMIT 1`;
  await createSession(res, profile.id);
  return res.status(200).json({
    user: { id: profile.id, email: profile.email, user_metadata: { full_name: profile.full_name } },
    profile,
    socio: socios[0] || null,
  });
}
