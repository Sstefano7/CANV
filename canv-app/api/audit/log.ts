import {
  body,
  method,
  requestIp,
  requireActor,
  sql,
  type ApiRequest,
  type ApiResponse,
} from '../../server/api-shared.js';

const ACTION_PATTERN = /^[A-Z0-9_]{3,100}$/;
const ENTITY_PATTERN = /^[a-z_]{2,100}$/;

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const actor = await requireActor(req, res);
  if (!actor) return;

  const { action, entity, entity_id, details } = body<{
    action?: unknown;
    entity?: unknown;
    entity_id?: unknown;
    details?: unknown;
  }>(req);

  if (typeof action !== 'string' || !ACTION_PATTERN.test(action)) {
    return res.status(400).json({ error: 'Acción de auditoría inválida.' });
  }
  if (typeof entity !== 'string' || !ENTITY_PATTERN.test(entity)) {
    return res.status(400).json({ error: 'Entidad de auditoría inválida.' });
  }
  if (entity_id !== undefined && entity_id !== null && typeof entity_id !== 'string') {
    return res.status(400).json({ error: 'Identificador de entidad inválido.' });
  }
  if (typeof entity_id === 'string' && entity_id.length > 255) {
    return res.status(400).json({ error: 'Identificador de entidad inválido.' });
  }
  const safeDetails =
    details && typeof details === 'object' && !Array.isArray(details) ? details : {};

  const db = sql();
  const recent = await db`
    SELECT count(*)::int AS count FROM audit_logs
    WHERE user_id = ${actor.id} AND created_at > now() - interval '1 minute'
  `;
  if ((recent[0]?.count || 0) >= 120) {
    return res.status(429).json({ error: 'Demasiados eventos de auditoría.' });
  }

  await db`
    INSERT INTO audit_logs (user_id, user_email, user_name, action, entity, entity_id, details, ip_address)
    VALUES (
      ${actor.id}, ${actor.email}, ${actor.email},
      ${action}, ${entity}, ${entity_id ?? null},
      ${JSON.stringify(safeDetails)}::jsonb, ${requestIp(req)}
    )
  `;
  return res.status(200).json({ ok: true });
}
