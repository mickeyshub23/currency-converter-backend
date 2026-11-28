function loadEnv() {
  require('dotenv').config();

  const requiredNames = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'JWT_SECRET',
    'BREVO_API_KEY',
    'BREVO_SENDER_EMAIL',
    'EMAIL_FROM',
    'EMAIL_FROM_NAME',
    'ADMIN_EMAIL',
    'FRONTEND_URL',
  ];

  const missing = requiredNames.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  return {
    port: parseInt(process.env.PORT || '3000', 10),
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    jwtSecret: process.env.JWT_SECRET,
    brevoApiKey: process.env.BREVO_API_KEY,
    brevoSenderEmail: process.env.BREVO_SENDER_EMAIL,
    brevoSenderName: process.env.BREVO_SENDER_NAME || 'Crypto Site',
    emailFrom: process.env.EMAIL_FROM,
    emailFromName: process.env.EMAIL_FROM_NAME,
    adminEmail: process.env.ADMIN_EMAIL,
    frontendUrl: process.env.FRONTEND_URL,
  };
}

module.exports = { loadEnv };