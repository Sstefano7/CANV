import type { Actor } from './api-shared.js';
import { sql } from './api-shared.js';
import type { QueryRequest } from '../src/lib/neonHandler.js';

const DELEGATED_ROLES_KEY = 'canv_delegated_roles_v1';

type DelegatePermission = 'matches' | 'standings' | 'scorers' | 'cards';

interface DelegatedRole {
  category: string;
  permissions?: Partial<Record<DelegatePermission, boolean>>;
}

function normalizeCategory(value: unknown): string {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (normalized.includes('femenin')) return 'femenino';
  if (normalized.includes('reserva') || normalized.includes('sub25')) return 'reserva';
  if (normalized.includes('preveteran') || normalized.includes('veteran')) return 'preveteranos';
  if (normalized.includes('primera')) return 'primera';
  return normalized;
}

function getRole(value: unknown, userId: string): DelegatedRole | null {
  let roles = value;
  if (typeof roles === 'string') {
    try {
      roles = JSON.parse(roles);
    } catch {
      return null;
    }
  }
  if (!roles || typeof roles !== 'object' || Array.isArray(roles)) return null;
  const role = (roles as Record<string, unknown>)[userId];
  if (!role || typeof role !== 'object' || Array.isArray(role)) return null;
  const category = (role as Record<string, unknown>).category;
  return typeof category === 'string' && category.trim()
    ? (role as DelegatedRole)
    : null;
}

function settingKey(request: QueryRequest): string | null {
  const filter = request.filters?.find(
    (item) => item.column === 'key' && item.op === 'eq' && typeof item.value === 'string',
  );
  if (filter) return filter.value;
  const data = Array.isArray(request.data) ? request.data[0] : request.data;
  return typeof data?.key === 'string' ? data.key : null;
}

function payloadRows(request: QueryRequest): Record<string, unknown>[] {
  if (!request.data) return [];
  return (Array.isArray(request.data) ? request.data : [request.data]) as Record<string, unknown>[];
}

function sameJson(left: unknown, right: unknown): boolean {
  const canonicalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((result, key) => {
          result[key] = canonicalize((value as Record<string, unknown>)[key]);
          return result;
        }, {});
    }
    return value;
  };
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function unchangedOutsideCategory(current: unknown, next: unknown, category: string): boolean {
  if (!Array.isArray(current) || !Array.isArray(next)) return false;
  const outside = (item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return true;
    return normalizeCategory((item as Record<string, unknown>).categoria) !== normalizeCategory(category);
  };
  return sameJson(current.filter(outside), next.filter(outside));
}

async function categoryForDiscipline(disciplinaId: unknown): Promise<string | null> {
  if (typeof disciplinaId !== 'string' || !disciplinaId) return null;
  const database = sql();
  const rows = await database`
    SELECT category FROM disciplinas WHERE id = ${disciplinaId} LIMIT 1
  `;
  return typeof rows[0]?.category === 'string' ? rows[0].category : null;
}

async function categoryForMatch(matchId: unknown): Promise<string | null> {
  if (typeof matchId !== 'string' || !matchId) return null;
  const database = sql();
  const rows = await database`
    SELECT d.category
    FROM matches m
    JOIN disciplinas d ON d.id = m.disciplina_id
    WHERE m.id = ${matchId}
    LIMIT 1
  `;
  return typeof rows[0]?.category === 'string' ? rows[0].category : null;
}

async function authorizeMatchWrite(request: QueryRequest, role: DelegatedRole): Promise<string | null> {
  if (role.permissions?.matches === false) return 'Tu rol no tiene permiso para gestionar partidos.';
  const target = normalizeCategory(role.category);

  if (request.action === 'insert') {
    for (const row of payloadRows(request)) {
      const category = await categoryForDiscipline(row.disciplina_id);
      if (!category || normalizeCategory(category) !== target) {
        return 'Solo podés crear partidos de tu categoría asignada.';
      }
    }
    return null;
  }

  const id = request.filters?.find((item) => item.column === 'id' && item.op === 'eq')?.value;
  const currentCategory = await categoryForMatch(id);
  if (!currentCategory || normalizeCategory(currentCategory) !== target) {
    return 'Solo podés modificar o eliminar partidos de tu categoría asignada.';
  }
  for (const row of payloadRows(request)) {
    if (!row.disciplina_id) continue;
    const nextCategory = await categoryForDiscipline(row.disciplina_id);
    if (!nextCategory || normalizeCategory(nextCategory) !== target) {
      return 'No podés mover un partido a otra categoría.';
    }
  }
  return null;
}

async function authorizeSettingWrite(request: QueryRequest, role: DelegatedRole): Promise<string | null> {
  const key = settingKey(request);
  const permissionByKey: Record<string, DelegatePermission> = {
    fixture_tarjetas: 'cards',
    fixture_posiciones: 'standings',
    fixture_goleadores: 'scorers',
    torneos_data: 'standings',
  };
  const permission = key ? permissionByKey[key] : null;
  if (!permission) return 'Tu rol no puede modificar esta configuración.';
  if (role.permissions?.[permission] === false) {
    return 'Tu rol no tiene permiso para modificar este módulo.';
  }

  const nextRow = payloadRows(request)[0];
  if (!nextRow || !Object.prototype.hasOwnProperty.call(nextRow, 'value')) {
    return 'La actualización de configuración no es válida.';
  }
  const database = sql();
  const currentRows = await database`
    SELECT value FROM system_settings WHERE key = ${key} LIMIT 1
  `;
  if (!currentRows[0]) return null;
  if (!unchangedOutsideCategory(currentRows[0].value, nextRow.value, role.category)) {
    return 'Solo podés modificar datos de tu categoría asignada.';
  }
  return null;
}

/**
 * Los delegados conservan el rol técnico admin para entrar al panel, pero sus
 * escrituras se reducen en el servidor a la categoría asignada.
 */
export async function authorizeDelegatedRequest(
  request: QueryRequest,
  actor: Actor | null,
): Promise<string | null> {
  if (!actor || actor.role !== 'admin' || request.action === 'select') return null;

  const database = sql();
  const roleRows = await database`
    SELECT value FROM system_settings WHERE key = ${DELEGATED_ROLES_KEY} LIMIT 1
  `;
  const role = getRole(roleRows[0]?.value, actor.id);
  if (!role) return null;

  if (request.table === 'partidos' || request.table === 'matches') {
    return authorizeMatchWrite(request, role);
  }
  if (request.table === 'system_settings') {
    return authorizeSettingWrite(request, role);
  }
  if (request.table === 'audit_logs' && request.action === 'insert') return null;
  return 'Tu rol delegado solo permite actualizar los resultados de tu categoría.';
}
