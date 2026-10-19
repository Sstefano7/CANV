/**
 * Política de autorización para /api/query.
 * Módulo puro (sin acceso a DB) para que la política sea testeable unitariamente.
 */

export interface PolicyActor {
  id: string;
  role: 'socio' | 'admin' | 'superadmin' | 'jugador' | 'profesor';
}

export interface PolicyFilter {
  column: string;
  op: string;
  value: unknown;
}

export interface PolicyRequest {
  table: string;
  action: 'select' | 'insert' | 'update' | 'delete' | 'rpc';
  filters?: PolicyFilter[];
  data?: Record<string, unknown> | Record<string, unknown>[];
  rpcName?: string;
  rpcArgs?: Record<string, unknown>;
}

/** Claves de system_settings legibles públicamente (contenido del sitio). */
export const PUBLIC_SETTINGS_KEYS = new Set([
  'plantel_category_photos',
  'torneos_data',
  'fixture_posiciones',
  'fixture_goleadores',
  'fixture_tarjetas',
  'site_visits_analytics_v3',
]);

/** Claves legibles por cualquier usuario autenticado (además de las públicas). */
export const AUTH_SETTINGS_KEYS = new Set(['canv_delegated_roles_v1']);

/** Claves que un admin (no superadmin) puede escribir: contenido del sitio. */
export const ADMIN_WRITABLE_SETTINGS_KEYS = new Set([
  'plantel_category_photos',
  'torneos_data',
  'fixture_posiciones',
  'fixture_goleadores',
  'fixture_tarjetas',
]);

/** Tablas de contenido del sitio: lectura pública, escritura administrativa. */
export const PUBLIC_READ_TABLES = new Set([
  'disciplinas',
  'partidos',
  'matches',
  'noticias',
  'galeria',
  'sponsors',
  'productos',
  'logros',
  'palmares',
  'jugadores',
  'cuerpo_tecnico',
  'cuotas_config',
]);

const OWN_COLUMNS = new Set(['id', 'profile_id', 'titular_id', 'created_by']);
const OWN_TABLES = new Set([
  'profiles',
  'socios',
  'pagos',
  'pagos_profesores',
  'grupo_familiar_miembros',
  'grupos_familiares',
]);
const PROFILE_SELF_WRITABLE = new Set([
  'full_name',
  'phone',
  'birth_date',
  'address',
  'avatar_url',
]);

const ALLOWED_RPC = new Set([
  'generar_cuotas_mes',
  'contar_socios_sin_cuota',
  'resumen_cuotas_socio',
  'propagar_pago_familiar',
  'generar_cuotas_desde_alta',
  'actualizar_cuota_societaria',
]);

function isAdminRole(role: PolicyActor['role']): boolean {
  return role === 'admin' || role === 'superadmin';
}

function requestedKeys(request: PolicyRequest): string[] | null {
  if (!request.filters) return null;
  const keys: string[] = [];
  for (const filter of request.filters) {
    if (filter.column !== 'key') continue;
    if (filter.op === 'eq' && typeof filter.value === 'string') keys.push(filter.value);
    else if (filter.op === 'in' && Array.isArray(filter.value)) {
      for (const value of filter.value) {
        if (typeof value !== 'string') return null;
        keys.push(value);
      }
    }
  }
  return keys;
}

function hasOwnFilter(request: PolicyRequest, actor: PolicyActor): boolean {
  return Boolean(
    request.filters?.some(
      (filter) => filter.op === 'eq' && filter.value === actor.id && OWN_COLUMNS.has(filter.column),
    ),
  );
}

function assignsSuperadminRole(request: PolicyRequest): boolean {
  if (request.table !== 'profiles' || !['insert', 'update'].includes(request.action)) return false;
  const rows = request.data ? (Array.isArray(request.data) ? request.data : [request.data]) : [];
  return rows.some((row) => row?.role === 'superadmin');
}

const PUBLIC_VISIBILITY_FILTERS: Record<string, { column: string; value: boolean }> = {
  noticias: { column: 'is_published', value: true },
  partidos: { column: 'is_published', value: true },
  matches: { column: 'is_published', value: true },
  productos: { column: 'is_available', value: true },
};

function hasPublicVisibilityFilter(request: PolicyRequest): boolean {
  const required = PUBLIC_VISIBILITY_FILTERS[request.table];
  if (!required) return true;
  return Boolean(
    request.filters?.some(
      (filter) =>
        filter.column === required.column && filter.op === 'eq' && filter.value === required.value,
    ),
  );
}

/**
 * Devuelve null si la operación está permitida, o el mensaje de error en caso contrario.
 * El llamador traduce a 401 (sin actor) o 403 (con actor).
 */
export function evaluatePolicy(request: PolicyRequest, actor: PolicyActor | null): string | null {
  if (!request || !['select', 'insert', 'update', 'delete', 'rpc'].includes(request.action)) {
    return 'Solicitud inválida.';
  }

  if (request.action === 'rpc') {
    if (!request.rpcName || !ALLOWED_RPC.has(request.rpcName)) return 'RPC no permitido.';
    if (!actor) return 'Se requiere una sesión válida.';
    if (!isAdminRole(actor.role)) return 'Esta operación requiere un rol administrativo.';
    return null;
  }

  if (request.action === 'select' && PUBLIC_READ_TABLES.has(request.table)) {
    if (!(actor && isAdminRole(actor.role)) && !hasPublicVisibilityFilter(request)) {
      return 'La lectura pública requiere un filtro de visibilidad.';
    }
    return null;
  }

  if (request.table === 'system_settings') {
    const keys = requestedKeys(request);
    const touchesSecrets =
      keys?.some((key) => key.startsWith('password_reset_')) ||
      (request.data &&
        (Array.isArray(request.data) ? request.data : [request.data]).some(
          (row) => typeof row?.key === 'string' && row.key.startsWith('password_reset_'),
        ));
    if (touchesSecrets) return 'Operación no permitida sobre esas claves.';

    if (request.action === 'select') {
      if (keys && keys.length > 0 && keys.every((key) => PUBLIC_SETTINGS_KEYS.has(key))) {
        return null;
      }
      if (
        actor &&
        keys &&
        keys.length > 0 &&
        keys.every((key) => PUBLIC_SETTINGS_KEYS.has(key) || AUTH_SETTINGS_KEYS.has(key))
      ) {
        return null;
      }
      if (!actor) return 'Se requiere una sesión válida.';
      if (actor.role !== 'superadmin') return 'Esta operación requiere superadministrador.';
      return null;
    }

    // Escrituras en system_settings.
    if (!actor) return 'Se requiere una sesión válida.';
    const rows = request.data ? (Array.isArray(request.data) ? request.data : [request.data]) : [];
    const writtenKeys = rows
      .map((row) => row?.key)
      .filter((key): key is string => typeof key === 'string');
    const targetKeys = new Set([...(keys || []), ...writtenKeys]);
    // Las tarjetas se mutan por /api/cards, donde cada operación se valida por separado.
    // Así un admin no puede borrar un registro reemplazando el arreglo completo.
    if (targetKeys.has('fixture_tarjetas') && actor.role !== 'superadmin') {
      return 'Las tarjetas deben gestionarse mediante la operación autorizada.';
    }
    if (
      writtenKeys.length > 0 &&
      writtenKeys.every((key) => ADMIN_WRITABLE_SETTINGS_KEYS.has(key)) &&
      isAdminRole(actor.role)
    ) {
      return null;
    }
    if (actor.role !== 'superadmin') return 'Esta operación requiere superadministrador.';
    return null;
  }

  if (request.table === 'audit_logs') {
    if (request.action === 'insert') {
      if (!actor) return 'Se requiere una sesión válida.';
      return null;
    }
    if (!actor) return 'Se requiere una sesión válida.';
    if (actor.role !== 'superadmin') return 'Esta operación requiere superadministrador.';
    return null;
  }

  if (request.table === 'system_backups') {
    if (!actor) return 'Se requiere una sesión válida.';
    if (actor.role !== 'superadmin') return 'Esta operación requiere superadministrador.';
    return null;
  }

  if (!actor) return 'Se requiere una sesión válida.';
  if (actor.role !== 'superadmin' && assignsSuperadminRole(request)) {
    return 'Solo un superadministrador puede asignar ese rol.';
  }
  if (isAdminRole(actor.role)) return null;

  if (
    request.action === 'select' &&
    OWN_TABLES.has(request.table) &&
    hasOwnFilter(request, actor)
  ) {
    return null;
  }
  if (request.action === 'update' && request.table === 'profiles' && hasOwnFilter(request, actor)) {
    const rows = request.data && !Array.isArray(request.data) ? [request.data] : [];
    const fields = rows.flatMap((row) => Object.keys(row));
    if (fields.length > 0 && fields.every((field) => PROFILE_SELF_WRITABLE.has(field))) {
      return null;
    }
    return 'No podés modificar esos datos.';
  }
  return 'No tenés permiso para esta operación.';
}
