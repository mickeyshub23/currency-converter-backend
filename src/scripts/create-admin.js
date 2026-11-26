require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('./models/User');

async function main() {
  const email = process.env.ADMIN_EMAIL || process.argv[2];
  const password = process.env.ADMIN_PASSWORD || process.argv[3];
  const name = process.env.ADMIN_NAME || process.argv[4] || 'Admin';

  if (!email || !password) {
    console.error('Usage: npm run create-admin -- <email> <password> [name]');
    console.error('Or set ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME in .env');
    process.exit(1);
  }

  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('MONGO_URI is not set in .env');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB');

  const normalizedEmail = String(email).toLowerCase().trim();
  const hash = await bcrypt.hash(password, 12);

  let user = await User.findOne({ email: normalizedEmail });
  if (user) {
    user.password = hash;
    user.role = 'admin';
    user.isActive = true;
    await user.save();
    console.log('Updated existing user to admin:', user.email);
  } else {
    user = await User.create({
      name,
      email: normalizedEmail,
      password: hash,
      role: 'admin',
      isActive: true,
    });
    console.log('Created admin user:', user.email);
  }

  await mongoose.disconnect();
  console.log('Done');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});