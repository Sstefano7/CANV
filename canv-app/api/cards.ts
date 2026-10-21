import {
  body,
  isAdmin,
  isSuperAdmin,
  method,
  requireActor,
  sql,
  type ApiRequest,
  type ApiResponse,
} from '../server/api-shared.js';
import { authorizeDelegatedRequest } from '../server/delegate-authorization.js';

const CARDS_SETTINGS_KEY = 'fixture_tarjetas';

type CardRecord = Record<string, unknown> & { id: string };

interface CardsRequest {
  action?: unknown;
  card?: unknown;
  cardId?: unknown;
  updates?: unknown;
  deletionReason?: unknown;
}

const DELETION_REASONS = {
  tribunal_disciplina: 'Anulación por resolución del Tribunal de Disciplina',
  carga_incorrecta: 'Corrección de una carga incorrecta',
} as const;

function cardsFromValue(value: unknown): CardRecord[] | null {
  if (Array.isArray(value)) return value.filter((card): card is CardRecord => {
    return !!card && typeof card === 'object' && !Array.isArray(card) && typeof card.id === 'string';
  });
  if (typeof value !== 'string') return null;
  try {
    return cardsFromValue(JSON.parse(value));
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;

  const actor = await requireActor(req, res);
  if (!actor) return;
  if (!isAdmin(actor)) {
    return res.status(403).json({ error: 'Esta operación requiere un rol administrativo.' });
  }

  const { action, card, cardId, updates, deletionReason } = body<CardsRequest>(req);
  if (action !== 'create' && action !== 'update' && action !== 'delete') {
    return res.status(400).json({ error: 'Acción de tarjetas inválida.' });
  }
  if (action === 'delete' && !isSuperAdmin(actor)) {
    return res.status(403).json({ error: 'Solo un superadministrador puede anular una tarjeta.' });
  }
  if (action === 'delete' && !(typeof deletionReason === 'string' && deletionReason in DELETION_REASONS)) {
    return res.status(400).json({ error: 'Seleccioná un motivo válido para eliminar la tarjeta.' });
  }

  const database = sql();
  const rows = await database`SELECT value FROM system_settings WHERE key = ${CARDS_SETTINGS_KEY} LIMIT 1`;
  const current = rows[0] ? cardsFromValue(rows[0].value) : [];
  if (!current) {
    return res.status(400).json({ error: 'El registro de tarjetas tiene un formato inválido.' });
  }

  let next: CardRecord[];
  let removedCard: CardRecord | null = null;

  if (action === 'create') {
    if (!isPlainObject(card)) {
      return res.status(400).json({ error: 'Los datos de la tarjeta son inválidos.' });
    }
    const newCard: CardRecord = {
      ...card,
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      created_by: actor.id,
    };
    next = [newCard, ...current];
  } else {
    if (typeof cardId !== 'string' || !cardId.trim()) {
      return res.status(400).json({ error: 'La tarjeta indicada es inválida.' });
    }
    const existing = current.find((item) => item.id === cardId);
    if (!existing) return res.status(404).json({ error: 'No se encontró la tarjeta.' });

    if (action === 'delete') {
      removedCard = existing;
      next = current.filter((item) => item.id !== cardId);
    } else {
      if (!isPlainObject(updates)) {
        return res.status(400).json({ error: 'Los cambios de la tarjeta son inválidos.' });
      }
      const safeUpdates = { ...updates };
      delete safeUpdates.id;
      delete safeUpdates.created_at;
      delete safeUpdates.created_by;
      next = current.map((item) => (item.id === cardId ? { ...item, ...safeUpdates } : item));
    }
  }

  const delegationError = await authorizeDelegatedRequest(
    {
      table: 'system_settings',
      action: rows[0] ? 'update' : 'insert',
      filters: [{ column: 'key', op: 'eq', value: CARDS_SETTINGS_KEY }],
      data: { key: CARDS_SETTINGS_KEY, value: next },
    },
    actor,
  );
  if (delegationError) return res.status(403).json({ error: delegationError });

  if (rows[0]) {
    await database`
      UPDATE system_settings
      SET value = ${JSON.stringify(next)}::jsonb, updated_at = now()
      WHERE key = ${CARDS_SETTINGS_KEY}
    `;
  } else {
    await database`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (${CARDS_SETTINGS_KEY}, ${JSON.stringify(next)}::jsonb, now())
    `;
  }

  if (removedCard) {
    const auditAction =
      deletionReason === 'carga_incorrecta'
        ? 'ELIMINAR_TARJETA_CARGA_INCORRECTA'
        : 'ANULAR_TARJETA_TRIBUNAL';

    await database`
      INSERT INTO audit_logs (user_id, user_email, action, entity, entity_id, details)
      VALUES (
        ${actor.id},
        ${actor.email},
        ${auditAction},
        'fixture_tarjetas',
        ${removedCard.id},
        ${JSON.stringify({
          card: removedCard,
          reason_code: deletionReason,
          reason: DELETION_REASONS[deletionReason as keyof typeof DELETION_REASONS],
        })}::jsonb
      )
    `;
  }

  return res.status(200).json({ cards: next });
}
