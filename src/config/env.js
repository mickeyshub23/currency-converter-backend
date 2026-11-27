function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function loadEnv() {
  require('dotenv').config();
  return {
    port: parseInt(process.env.PORT || '3000', 10),
    supabaseUrl: required('SUPABASE_URL'),
    supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
    jwtSecret: required('JWT_SECRET'),
    brevoApiKey: required('BREVO_API_KEY'),
    brevoSenderEmail: required('BREVO_SENDER_EMAIL'),
    brevoSenderName: process.env.BREVO_SENDER_NAME || 'Crypto Site',
    adminEmail: required('ADMIN_EMAIL'),
    frontendUrl: required('FRONTEND_URL'),
  };
}

module.exports = { loadEnv };