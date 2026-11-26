const jwt = require('jsonwebtoken');

const TEMP_TOKEN_TTL = '10m';
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';

function signTempToken(user) {
  return jwt.sign({ purpose: 'otp', sub: String(user._id), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: TEMP_TOKEN_TTL,
  });
}

function signAccessToken(user) {
  return jwt.sign({ purpose: 'access', sub: String(user._id), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

function signRefreshToken(user) {
  return jwt.sign({ purpose: 'refresh', sub: String(user._id) }, process.env.JWT_SECRET, {
    expiresIn: REFRESH_TOKEN_TTL,
  });
}

function verifyToken(token, expectedPurpose) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (expectedPurpose && payload.purpose !== expectedPurpose) {
    throw new Error('Invalid token purpose');
  }
  return payload;
}

module.exports = {
  signTempToken,
  signAccessToken,
  signRefreshToken,
  verifyToken,
  TEMP_TOKEN_TTL,
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL,
};