import { neon } from '@neondatabase/serverless';

const DATABASE_URL = 'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require';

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
