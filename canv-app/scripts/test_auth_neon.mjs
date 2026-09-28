import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}

async function testAuth() {
  const sql = neon(DATABASE_URL);

  const testEmail = process.env.TEST_EMAIL || 'admin@canv.com';
  const testPassword = process.env.TEST_PASSWORD;
  if (!testPassword) {
    console.error('Falta TEST_PASSWORD en el entorno. No se testea con password en claro.');
    process.exit(1);
  }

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
