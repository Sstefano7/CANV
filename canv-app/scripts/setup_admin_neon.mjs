import { neon } from '@neondatabase/serverless';

const DATABASE_URL = 'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require';

async function setupAuthAndAdmin() {
  const sql = neon(DATABASE_URL);
  
  console.log('1. Añadiendo columna password_hash a la tabla profiles...');
  await sql`
    ALTER TABLE profiles 
    ADD COLUMN IF NOT EXISTS password_hash TEXT;
  `;
  console.log('✅ Columna password_hash lista.');

  console.log('\n2. Creando o actualizando usuario Superadmin...');
  const adminEmail = 'admin@canv.com';
  const adminPassword = 'AdminCANV2026!';
  const adminFullName = 'Administrador C.A.N.V.';

  // Usamos pgcrypto crypt() para generar el hash de la contraseña de forma segura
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

  console.log('✅ Usuario Superadmin creado exitosamente:');
  console.log(result[0]);

  // También creamos un usuario de demostración tipo socio aprobado para pruebas
  console.log('\n3. Creando usuario socio de demostración...');
  const socioEmail = 'socio@canv.com';
  const socioPassword = 'SocioCANV2026!';
  const socioResult = await sql`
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
      'Socio Demostración',
      ${socioEmail},
      crypt(${socioPassword}, gen_salt('bf')),
      'socio',
      'aprobado',
      'al_dia',
      'activo',
      now(),
      now(),
      now()
    )
    ON CONFLICT (email) 
    DO UPDATE SET 
      password_hash = crypt(${socioPassword}, gen_salt('bf')),
      role = 'socio',
      account_status = 'aprobado',
      updated_at = now()
    RETURNING id, full_name, email, role, account_status;
  `;
  console.log('✅ Usuario Socio creado:', socioResult[0]);

  // Si no tiene registro en socios, lo creamos
  const socioId = socioResult[0].id;
  await sql`
    INSERT INTO socios (profile_id, numero_socio, tipo_socio, estado, monto_cuota)
    VALUES (${socioId}, '1001', 'activo', 'al_dia', 8000.00)
    ON CONFLICT (numero_socio) DO NOTHING;
  `;
  console.log('✅ Registro en tabla socios vinculado.');
}

setupAuthAndAdmin().catch(console.error);
