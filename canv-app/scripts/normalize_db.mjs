import fs from 'fs';
import { neon } from '@neondatabase/serverless';

const env = fs.readFileSync('.env', 'utf8');
const match = env.match(/^DATABASE_URL=([^\r\n]+)/m);
if (!match) {
  throw new Error('Falta DATABASE_URL en .env (solo server-side, sin prefijo VITE_).');
}
const sql = neon(match[1].trim());

async function migrate() {
  const settings = await sql`SELECT key, value FROM system_settings WHERE key IN ('torneos_data', 'fixture_posiciones', 'fixture_goleadores')`;
  for (const s of settings) {
    let val = s.value;
    if (typeof val === 'string') val = JSON.parse(val);
    let changed = false;
    if (Array.isArray(val)) {
      val.forEach((item) => {
        if (item.categoria === 'Reserva (Sub 25)') {
          item.categoria = 'Reserva Sub-25';
          changed = true;
        }
      });
    }
    if (changed) {
      const jsonStr = JSON.stringify(val);
      await sql`UPDATE system_settings SET value = ${jsonStr}, updated_at = NOW() WHERE key = ${s.key}`;
      console.log('Successfully updated category in', s.key);
    } else {
      console.log('Already normalized:', s.key);
    }
  }
}

migrate()
  .then(() => console.log('Migration completed successfully.'))
  .catch(console.error);
