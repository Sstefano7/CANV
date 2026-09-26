// ============================================================
// CANV — Database Client (Neon PostgreSQL Adapter)
// ============================================================
import type { SupabaseClient } from '@supabase/supabase-js';
import { neonClient } from './neonClient';

// Exportamos neonClient con la tipificación completa de SupabaseClient
export const supabase = neonClient as unknown as SupabaseClient;
