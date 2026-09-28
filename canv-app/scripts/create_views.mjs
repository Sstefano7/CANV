import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}

async function setupViews() {
  const sql = neon(DATABASE_URL);
  
  try {
    // Create view partidos -> matches
    await sql`CREATE OR REPLACE VIEW partidos AS SELECT * FROM matches`;
    console.log('✅ View "partidos" created successfully');
  } catch (err) {
    console.error('Error creating view:', err);
  }
}

setupViews();
