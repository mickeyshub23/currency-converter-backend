require('dotenv').config();
const bcrypt = require('bcryptjs');
const { supabase } = require('../config/supabase');

async function main() {
  const email = process.env.ADMIN_EMAIL || process.argv[2];
  const password = process.env.ADMIN_PASSWORD || process.argv[3];
  const name = process.env.ADMIN_NAME || process.argv[4] || 'Admin';

  if (!email || !password) {
    console.error('Usage: npm run create-admin -- <email> <password> [name]');
    console.error('Or set ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME in .env');
    process.exit(1);
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const hash = await bcrypt.hash(password, 12);

  const { data: existing } = await supabase.from('users').select('id').eq('email', normalizedEmail).maybeSingle();
  if (existing) {
    const { error } = await supabase.from('users').update({ password: hash, role: 'admin', is_active: true }).eq('id', existing.id);
    if (error) throw new Error(error.message);
    console.log('Updated existing user to admin:', normalizedEmail);
  } else {
    const { error } = await supabase.from('users').insert({
      name,
      email: normalizedEmail,
      password: hash,
      role: 'admin',
      is_active: true,
    });
    if (error) throw new Error(error.message);
    console.log('Created admin user:', normalizedEmail);
  }

  console.log('Done');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});