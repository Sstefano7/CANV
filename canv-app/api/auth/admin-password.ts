import { body, isSuperAdmin, method, requireActor, sql, type ApiRequest, type ApiResponse, validPassword } from '../../server/api-shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const actor = await requireActor(req, res);
  if (!actor) return;
  if (!isSuperAdmin(actor)) return res.status(403).json({ error: 'Solo un superadministrador puede restablecer contraseñas.' });
  const { userId, password } = body<{ userId?: unknown; password?: unknown }>(req);
  if (typeof userId !== 'string' || !validPassword(password)) {
    return res.status(400).json({ error: 'La contraseña debe tener 12 caracteres, mayúscula, minúscula y número.' });
  }
  const db = sql();
  const rows = await db`
    UPDATE profiles SET password_hash = crypt(${password}, gen_salt('bf')), updated_at = now()
    WHERE id = ${userId}
    RETURNING id, full_name, email
  `;
  if (!rows[0]) return res.status(404).json({ error: 'No se encontró el usuario.' });
  await db`
    INSERT INTO audit_logs (user_id, user_email, action, entity, entity_id, details)
    VALUES (${actor.id}, ${actor.email}, 'RESTABLECER_CONTRASENA_ADMIN', 'profiles', ${userId}, ${JSON.stringify({ actor: actor.id })}::jsonb)
  `;
  return res.status(200).json({ user: rows[0] });
}
