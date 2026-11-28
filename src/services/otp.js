const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

async function hashOtp(code) {
  return bcrypt.hash(code, 10);
}

async function verifyOtp(code, hash) {
  return bcrypt.compare(code, hash);
}

module.exports = { OTP_TTL_MS, OTP_MAX_ATTEMPTS, RESEND_COOLDOWN_MS, generateOtp, hashOtp, verifyOtp };