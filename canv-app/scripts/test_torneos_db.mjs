import fs from 'fs';
import { neon } from '@neondatabase/serverless';

const env = fs.readFileSync('.env', 'utf8');
const match = env.match(/^DATABASE_URL=([^\r\n]+)/m);
if (!match) {
  throw new Error('Falta DATABASE_URL en .env (solo server-side, sin prefijo VITE_).');
}

async function run() {
  const sql = neon(match[1].trim());
  const rows = await sql.query("SELECT key, jsonb_array_length(value) as items FROM system_settings WHERE key IN ('torneos_data', 'fixture_posiciones', 'fixture_goleadores')");
  console.log('System Settings in Neon:');
  console.table(rows);

  const torneosRows = await sql.query("SELECT value FROM system_settings WHERE key = 'torneos_data'");
  const torneos = torneosRows[0].value;
  console.log('\nTorneos cargados en Neon:');
  torneos.forEach(t => {
    console.log(`- ${t.nombre} [${t.categoria}] (${t.temporada}) -> ${t.equipos.length} equipos`);
  });

  const standingsRows = await sql.query("SELECT value FROM system_settings WHERE key = 'fixture_posiciones'");
  const standings = standingsRows[0].value;
  const cats = [...new Set(standings.map(s => s.categoria))];
  console.log('\nCategorías en tabla de posiciones:', cats);
  cats.forEach(c => {
    const inCat = standings.filter(s => s.categoria === c);
    console.log(`  * ${c}: ${inCat.length} clubes registrados`);
  });
}
run().catch(console.error);
