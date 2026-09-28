import { neon } from '@neondatabase/serverless';

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}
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
