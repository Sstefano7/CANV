import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}

async function testConnection() {
  console.log('Connecting to Neon...');
  const sql = neon(DATABASE_URL);
  
  try {
    const version = await sql`SELECT version()`;
    console.log('✅ Connection successful!');
    console.log('Version:', version[0].version);

    const tables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `;
    console.log('Tables in public schema:', tables.map(t => t.table_name));

    const disciplinas = await sql`SELECT count(*) FROM disciplinas`;
    console.log('Disciplinas count:', disciplinas[0].count);

    const noticias = await sql`SELECT count(*) FROM noticias`;
    console.log('Noticias count:', noticias[0].count);
  } catch (err) {
    console.error('❌ Connection / query error:', err);
  }
}

testConnection();
