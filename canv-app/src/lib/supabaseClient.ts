// ============================================================
// CANV — Database Client (Neon PostgreSQL, sin Supabase)
// ============================================================
// `supabase` se mantiene como nombre de exportación para no tocar
// las 30+ páginas que lo importan, pero es 100% neonClient.
import { neonClient } from './neonClient';

export const supabase = neonClient;
export const db = neonClient;
