import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function simulate() {
  console.log('1. Iniciando sesión con stefanoschneider01@gmail.com ...');
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: 'stefanoschneider01@gmail.com',
    password: 'Tecnologia2001.',
  });

  if (authError) {
    console.error('❌ Error de login:', authError.message);
    return;
  }

  const user = authData.user;
  console.log('✅ Login exitoso! User ID:', user.id);

  console.log('\n2. Obteniendo perfil de usuario...');
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError) {
    console.error('❌ Error al obtener perfil:', profileError.message);
  } else {
    console.log('✅ Perfil obtenido:', profile);
    console.log('   Rol:', profile.role);
    console.log('   Estado:', profile.account_status);
  }

  console.log('\n3. Simulando carga del Dashboard de Admin (fetching usuarios pendientes)...');
  const { data: users, error: usersError } = await supabase
    .from('profiles')
    .select('*')
    .eq('account_status', 'pendiente');

  if (usersError) {
    console.error('❌ Error cargando usuarios (¿problema de permisos/RLS?):', usersError.message);
  } else {
    console.log(`✅ Consulta de usuarios exitosa. Hay ${users.length} usuarios pendientes.`);
  }

  console.log('\n4. Simulando carga de Disciplinas...');
  const { data: disciplinas, error: discError } = await supabase.from('disciplinas').select('*');
  if (discError) {
    console.error('❌ Error cargando disciplinas:', discError.message);
  } else {
    console.log(`✅ Consulta de disciplinas exitosa. Hay ${disciplinas.length} disciplinas cargadas.`);
  }

  console.log('\n5. Cerrando sesión...');
  await supabase.auth.signOut();
  console.log('✅ Simulación completada.');
}

simulate();
