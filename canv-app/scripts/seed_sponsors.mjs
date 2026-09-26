import { neon } from '@neondatabase/serverless';

const DATABASE_URL = 'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

async function seedSponsors() {
  const sql = neon(DATABASE_URL);
  
  console.log('1. Limpiando sponsors anteriores...');
  await sql`DELETE FROM sponsors;`;

  console.log('2. Insertando los 5 sponsors oficiales del C.A.N.V....');
  const sponsors = [
    {
      name: 'Aeroposta Rural',
      logo_url: '/images/sponsors/1.jpg',
      website_url: '',
      tier: 'principal',
      sort_order: 1,
    },
    {
      name: 'Hasan Disco',
      logo_url: '/images/sponsors/2.png',
      website_url: '',
      tier: 'principal',
      sort_order: 2,
    },
    {
      name: 'Maxikioscos en Red',
      logo_url: '/images/sponsors/3.png',
      website_url: '',
      tier: 'oficial',
      sort_order: 3,
    },
    {
      name: 'Tienda El Recuerdo',
      logo_url: '/images/sponsors/4.png',
      website_url: '',
      tier: 'oficial',
      sort_order: 4,
    },
    {
      name: 'Carnicería El Moncho',
      logo_url: '/images/sponsors/5.png',
      website_url: '',
      tier: 'colaborador',
      sort_order: 5,
    },
  ];

  for (const s of sponsors) {
    await sql`
      INSERT INTO sponsors (id, name, logo_url, website_url, tier, is_active, sort_order, created_at)
      VALUES (
        gen_random_uuid(),
        ${s.name},
        ${s.logo_url},
        ${s.website_url},
        ${s.tier},
        true,
        ${s.sort_order},
        now()
      );
    `;
    console.log(`✅ Sponsor insertado: ${s.name} (${s.logo_url})`);
  }

  const count = await sql`SELECT count(*) FROM sponsors;`;
  console.log(`\n🎉 Total sponsors en base de datos: ${count[0].count}`);
}

seedSponsors().catch(console.error);
