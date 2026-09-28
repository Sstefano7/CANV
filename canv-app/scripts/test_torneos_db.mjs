import fs from 'fs';
import { neon } from '@neondatabase/serverless';

const env = fs.readFileSync('.env.local', 'utf8');
const match = env.match(/VITE_DATABASE_URL=([^\r\n]+)/);

async function run() {
  const sql = neon(match[1].trim());
  const rows = await sql.query('SELECT id, name, category, is_active FROM disciplinas');
  console.log('Disciplinas in DB:');
  rows.forEach((d) => {
    console.log(`- ID: ${d.id}, Name: "${d.name}", Category: "${d.category}", is_active: ${d.is_active}`);
  });
}
run().catch(console.error);
