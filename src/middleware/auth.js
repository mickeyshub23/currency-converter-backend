const { verifyToken } = require('../utils/jwt');
const { ApiError } = require('../utils/errors');
const User = require('../models/User');

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Authorization header missing or malformed'));
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyToken(token, 'access');
    const user = await User.findById(payload.sub).select('+refreshTokenHash');
    if (!user || !user.isActive) return next(new ApiError(401, 'Invalid or expired session'));
    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (e) {
    return next(new ApiError(401, 'Invalid or expired token'));
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new ApiError(403, 'Insufficient permissions'));
    next();
  };
}

module.exports = { authenticate, requireRole };