// ============================================================
// CANV — Database Client (Neon PostgreSQL Serverless)
// ============================================================
import { neonClient, db } from './neonClient';

export { db, neonClient };
export const neon = neonClient;
export default db;
