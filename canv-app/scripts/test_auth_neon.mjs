import { neon } from '@neondatabase/serverless';

const DATABASE_URL = 'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require';

async function testAuth() {
  const sql = neon(DATABASE_URL);
  
  const testEmail = 'admin@canv.com';
  const testPassword = 'AdminCANV2026!';

  // Query to verify password
  const users = await sql`
    SELECT id, full_name, email, role, account_status, member_status, tipo_socio
    FROM profiles 
    WHERE email = ${testEmail} 
      AND password_hash = crypt(${testPassword}, password_hash)
    LIMIT 1;
  `;

  if (users.length > 0) {
    console.log('✅ Auth verification succeeded! User found:', users[0]);
  } else {
    console.error('❌ Auth verification failed: Invalid credentials');
  }

  // Also test wrong password
  const invalidUsers = await sql`
    SELECT id FROM profiles 
    WHERE email = ${testEmail} 
      AND password_hash = crypt('wrongpassword', password_hash)
    LIMIT 1;
  `;
  console.log('Wrong password check (should be 0):', invalidUsers.length);
}

testAuth();
