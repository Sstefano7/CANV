import { db } from './db';

export type DelegatedCategory =
  | 'Primera División'
  | 'Reserva Sub-25'
  | 'Primera División Femenino'
  | 'Pre-Veteranos';

export interface DelegatedPermissions {
  matches: boolean; // Fixture, partidos y resultados
  standings: boolean; // Torneos y tabla de posiciones
  scorers: boolean; // Tabla de goleadores
  cards: boolean; // Control de tarjetas amarillas y rojas
  news: boolean; // Publicar y editar noticias
  gallery: boolean; // Subir fotos a la galería
  roster: boolean; // Gestión de jugadores y plantel
}

export const DEFAULT_DELEGATE_PERMISSIONS: DelegatedPermissions = {
  matches: true,
  standings: true,
  scorers: true,
  cards: true,
  news: true,
  gallery: true,
  roster: true,
};

export interface DelegatedRole {
  userId: string;
  userFullName: string;
  userEmail: string;
  category: DelegatedCategory;
  roleTitle: string; // ej: "Delegado Primera División"
  permissions: DelegatedPermissions;
  assignedAt: string;
  assignedBy?: string;
}

export type DelegatedRolesMap = Record<string, DelegatedRole>;

const SETTINGS_KEY = 'canv_delegated_roles_v1';
const LOCAL_CACHE_KEY = 'canv_delegated_roles_cache_v1';

export const DELEGATE_CATEGORIES: { id: DelegatedCategory; label: string; icon: string; description: string }[] = [
  {
    id: 'Primera División',
    label: 'Primera División',
    icon: '⚽',
    description: 'Plantel superior, torneos oficiales y resultados de Primera.',
  },
  {
    id: 'Reserva Sub-25',
    label: 'Reserva Sub-25',
    icon: '🏃',
    description: 'Plantel de Reserva y desarrollo juvenil Sub-25.',
  },
  {
    id: 'Primera División Femenino',
    label: 'Primera División Femenino',
    icon: '⚽',
    description: 'Fútbol femenino, torneos, posiciones y plantel femenino.',
  },
  {
    id: 'Pre-Veteranos',
    label: 'Pre-Veteranos',
    icon: '🎖️',
    description: 'Categoría Pre-Veteranos, torneos zonales y veteranos.',
  },
];

/**
 * Obtener todos los roles delegados configurados en el club
 */
export async function fetchDelegatedRoles(): Promise<DelegatedRolesMap> {
  try {
    const { data, error } = await db
      .from('system_settings')
      .select('value')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (!error && data?.value && typeof data.value === 'object') {
      const map = data.value as unknown as DelegatedRolesMap;
      try {
        localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
      return map;
    }
  } catch (err) {
    console.warn('[Delegates] Error al obtener roles delegados, usando caché:', err);
  }

  // Intentar caché local
  try {
    const cached = localStorage.getItem(LOCAL_CACHE_KEY);
    if (cached) {
      return JSON.parse(cached) as DelegatedRolesMap;
    }
  } catch {
    // ignore
  }

  return {};
}

/**
 * Asignar o actualizar un rol de Delegado para un usuario específico
 */
export async function saveDelegatedRole(role: DelegatedRole): Promise<void> {
  const current = await fetchDelegatedRoles();
  const updated: DelegatedRolesMap = {
    ...current,
    [role.userId]: {
      ...role,
      assignedAt: role.assignedAt || new Date().toISOString(),
    },
  };

  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }

  // 1. Guardar en system_settings
  const nowIso = new Date().toISOString();
  const { data: existing } = await db
    .from('system_settings')
    .select('key')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  if (existing) {
    await db
      .from('system_settings')
      .update({ value: updated, updated_at: nowIso })
      .eq('key', SETTINGS_KEY);
  } else {
    await db
      .from('system_settings')
      .insert({ key: SETTINGS_KEY, value: updated, updated_at: nowIso });
  }

  // 2. Asegurar que el usuario tenga rol 'admin' y cuenta aprobada para que pueda ingresar al panel /admin
  try {
    await db
      .from('profiles')
      .update({
        role: 'admin',
        account_status: 'aprobado',
        updated_at: nowIso,
      })
      .eq('id', role.userId);
  } catch (profErr) {
    console.warn('[Delegates] Advertencia al actualizar rol en profile:', profErr);
  }
}

/**
 * Revocar / eliminar un rol de Delegado
 */
export async function deleteDelegatedRole(userId: string): Promise<void> {
  const current = await fetchDelegatedRoles();
  if (!current[userId]) return;

  const updated: DelegatedRolesMap = { ...current };
  delete updated[userId];

  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }

  // 1. Actualizar system_settings
  const nowIso = new Date().toISOString();
  await db
    .from('system_settings')
    .update({ value: updated, updated_at: nowIso })
    .eq('key', SETTINGS_KEY);

  // 2. Revertir rol a 'socio' si no es superadmin
  try {
    const { data: prof } = await db
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (prof && prof.role === 'admin') {
      await db
        .from('profiles')
        .update({ role: 'socio', updated_at: nowIso })
        .eq('id', userId);
    }
  } catch (err) {
    console.warn('[Delegates] Error al revertir rol a socio:', err);
  }
}

/**
 * Comprobar si un usuario es delegado y obtener su configuración
 */
export async function getDelegatedRoleForUser(userId: string): Promise<DelegatedRole | null> {
  if (!userId) return null;
  const roles = await fetchDelegatedRoles();
  return roles[userId] || null;
}
