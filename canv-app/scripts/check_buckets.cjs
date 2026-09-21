const fs = require('fs');

const env = fs.readFileSync('.env.local', 'utf-8');
const supabaseUrl = env.match(/VITE_SUPABASE_URL=(.*)/)[1].trim();

async function checkBucket(bucket) {
  // Try to fetch an invalid file just to see if the bucket is public
  const url = `${supabaseUrl}/storage/v1/object/public/${bucket}/test_dummy_file.jpg`;
  console.log(`Fetching ${url}...`);
  try {
    const res = await fetch(url);
    console.log(`Bucket ${bucket}: ${res.status} ${res.statusText}`);
    const text = await res.text();
    console.log(`Response: ${text.substring(0, 100)}`);
  } catch (err) {
    console.error(`Error fetching ${bucket}:`, err);
  }
}

async function main() {
  await checkBucket('galeria');
  await checkBucket('tienda');
  await checkBucket('jugadores');
  await checkBucket('noticias');
}

main();
