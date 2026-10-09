import { handleQuery, type QueryRequest } from '../src/lib/neonHandler.js';
import { FilterXSS, type IFilterXSSOptions } from 'xss';
import {
  body,
  currentActor,
  isAdmin,
  method,
  requestIp,
  type ApiRequest,
  type ApiResponse,
} from '../server/api-shared.js';
import { evaluatePolicy } from '../src/lib/policy.js';
import { authorizeDelegatedRequest } from '../server/delegate-authorization.js';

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
    ip_address: ip,
  });
  if (Array.isArray(data)) {
    return data.map((row) => clean(row as Record<string, unknown>));
  }
  return clean(data as Record<string, unknown>);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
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
      payload = enforceAuditIdentity(payload, actor, requestIp(req));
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
