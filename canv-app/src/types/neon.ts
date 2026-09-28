// CANV — Tipos locales Neon (reemplazo de @supabase/supabase-js).
// El proyecto usa únicamente Neon Postgres; estos tipos mínimos evitan
// traer supabase-js solo por tipado.

export interface NeonUser {
  id: string;
  email: string;
  user_metadata?: { full_name?: string };
}

export interface NeonSession {
  user: NeonUser;
  profile?: unknown;
  socio?: unknown;
}

export interface NeonDbError {
  message: string;
  details?: string;
  hint?: string;
  code?: string;
}

// Aliases de compatibilidad para el código existente
export type User = NeonUser;
export type Session = NeonSession;
export type PostgrestError = NeonDbError;
