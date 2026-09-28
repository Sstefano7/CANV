import { neon } from '@neondatabase/serverless';

// Neon-only. Credenciales por env, nunca hardcodeadas.
// Uso: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/setup_admin_neon.mjs
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}

async function setupAuthAndAdmin() {
  const sql = neon(DATABASE_URL);

  console.log('1. Añadiendo columna password_hash a la tabla profiles...');
  await sql`
    ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS password_hash TEXT;
  `;
  console.log('✅ Columna password_hash lista.');

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@canv.com';
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) {
    console.error('Falta ADMIN_PASSWORD en el entorno. No se crea el superadmin sin password explícita.');
    process.exit(1);
  }
  const adminFullName = 'Administrador C.A.N.V.';

  console.log('\n2. Creando o actualizando usuario Superadmin...');
  const result = await sql`
    INSERT INTO profiles (
      id,
      full_name,
      email,
      password_hash,
      role,
      account_status,
      member_status,
      tipo_socio,
      approved_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      ${adminFullName},
      ${adminEmail},
      crypt(${adminPassword}, gen_salt('bf')),
      'superadmin',
      'aprobado',
      'al_dia',
      'activo',
      now(),
      now(),
      now()
    )
    ON CONFLICT (email)
    DO UPDATE SET
      password_hash = crypt(${adminPassword}, gen_salt('bf')),
      role = 'superadmin',
      account_status = 'aprobado',
      full_name = ${adminFullName},
      updated_at = now()
    RETURNING id, full_name, email, role, account_status;
  `;

  console.log('✅ Usuario Superadmin listo:');
  console.log({ id: result[0].id, email: result[0].email, role: result[0].role });
}

setupAuthAndAdmin().catch(console.error);
