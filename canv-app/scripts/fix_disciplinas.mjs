import { neon } from '@neondatabase/serverless';

const dbUrl = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
const sql = neon(dbUrl);

async function main() {
  console.log('Updating disciplinas in Neon...');
  await sql.query(
    `UPDATE disciplinas 
     SET category = 'Primera División Femenino', 
         name = 'Fútbol Femenino' 
     WHERE id = '33333333-3333-3333-3333-333333333333'`
  );

  const rows = await sql.query('SELECT id, name, category, sort_order FROM disciplinas ORDER BY sort_order ASC');
  console.log('Disciplinas in DB now:', rows);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
