import { handleQuery, type QueryRequest } from '../src/lib/neonHandler.js';
import { FilterXSS, type IFilterXSSOptions } from 'xss';
import {
  body,
  currentActor,
  isAdmin,
  method,
  requestIp,
  sql,
  type ApiRequest,
  type ApiResponse,
} from '../server/api-shared.js';
import { evaluatePolicy } from '../src/lib/policy.js';
import { authorizeDelegatedRequest } from '../server/delegate-authorization.js';
import { renderNewsSharePage } from '../server/news-share.js';

const ARTICLE_SANITIZE_OPTIONS: IFilterXSSOptions = {
  whiteList: {
    p: [],
    br: [],
    h2: [],
    h3: [],
    strong: [],
    em: [],
    u: [],
    ul: [],
    ol: [],
    li: [],
    a: ['href'],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
};
const articleSanitizer = new FilterXSS(ARTICLE_SANITIZE_OPTIONS);
const AUDIT_ACTION_PATTERN = /^[A-Z0-9_]{3,100}$/;
const AUDIT_ENTITY_PATTERN = /^[a-z_]{2,100}$/;

function sanitizeNewsPayload(data: QueryRequest['data']) {
  if (!data) return data;
  const clean = (row: Record<string, unknown>) => ({
    ...row,
    content:
      typeof row.content === 'string'
        ? articleSanitizer.process(row.content)
        : row.content,
  });
  if (Array.isArray(data)) {
    return data.map((row) => clean(row as Record<string, unknown>));
  }
  return clean(data as Record<string, unknown>);
}

/** La identidad de auditoría la deriva el servidor; nunca se acepta del cliente. */
function enforceAuditIdentity(
  data: QueryRequest['data'],
  actor: { id: string; email: string },
  ip: string,
) {
  if (!data) return data;
  const clean = (row: Record<string, unknown>) => ({
    ...row,
    user_id: actor.id,
    user_email: actor.email,
    user_name: actor.email,
    ip_address: ip,
  });
  if (Array.isArray(data)) {
    return data.map((row) => clean(row as Record<string, unknown>));
  }
  return clean(data as Record<string, unknown>);
}

function prepareAuditPayload(data: QueryRequest['data']): {
  payload?: Record<string, unknown>;
  error?: string;
} {
  if (!data || Array.isArray(data)) return { error: 'Evento de auditoría inválido.' };

  const { action, entity, entity_id: entityId, details } = data;
  if (typeof action !== 'string' || !AUDIT_ACTION_PATTERN.test(action)) {
    return { error: 'Acción de auditoría inválida.' };
  }
  if (typeof entity !== 'string' || !AUDIT_ENTITY_PATTERN.test(entity)) {
    return { error: 'Entidad de auditoría inválida.' };
  }
  if (entityId !== undefined && entityId !== null && typeof entityId !== 'string') {
    return { error: 'Identificador de entidad inválido.' };
  }
  if (typeof entityId === 'string' && entityId.length > 255) {
    return { error: 'Identificador de entidad inválido.' };
  }

  return {
    payload: {
      action,
      entity,
      entity_id: entityId ?? null,
      details: details && typeof details === 'object' && !Array.isArray(details) ? details : {},
    },
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.query?.share === 'news') return renderNewsSharePage(req, res);

  if (!method(req, res, ['POST'])) return;
  const request = body<QueryRequest>(req);
  const actor = await currentActor(req);
  // Las lecturas públicas no necesitan cookie; si no hay sesión, se evalúa la política pública.
  const error = evaluatePolicy(request, actor);
  if (error) {
    const code = actor ? 403 : 401;
    return res.status(code).json({ error });
  }
  const delegateError = await authorizeDelegatedRequest(request, actor);
  if (delegateError) return res.status(403).json({ error: delegateError });
  try {
    let payload = request.data;
    if (request.table === 'noticias' && (request.action === 'insert' || request.action === 'update')) {
      payload = sanitizeNewsPayload(payload);
    }
    if (request.table === 'audit_logs' && request.action === 'insert' && actor) {
      const audit = prepareAuditPayload(payload);
      if (audit.error) return res.status(400).json({ error: audit.error });

      const database = sql();
      const recent = await database`
        SELECT count(*)::int AS count FROM audit_logs
        WHERE user_id = ${actor.id} AND created_at > now() - interval '1 minute'
      `;
      if ((recent[0]?.count || 0) >= 120) {
        return res.status(429).json({ error: 'Demasiados eventos de auditoría.' });
      }

      payload = enforceAuditIdentity(audit.payload, actor, requestIp(req));
    }
    const data = await handleQuery({
      ...request,
      data: payload,
      limit: Math.min(request.limit || 200, actor && isAdmin(actor) ? 1000 : 200),
    });
    return res.status(200).json({ data });
  } catch (err) {
    console.error('[Query] Operación rechazada.', err);
    return res.status(400).json({ error: 'No se pudo completar la operación solicitada.' });
  }
}
