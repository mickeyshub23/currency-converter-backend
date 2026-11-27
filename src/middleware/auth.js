const { supabase } = require('../config/supabase');
const { verifyToken } = require('../utils/jwt');
const { ApiError } = require('../utils/errors');

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Authorization header missing or malformed'));
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyToken(token, 'access');
    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, email, role, is_active, refresh_token_hash')
      .eq('id', payload.sub)
      .maybeSingle();
    if (error) return next(new ApiError(401, 'Invalid or expired session'));
    if (!user || !user.is_active) return next(new ApiError(401, 'Invalid or expired session'));
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.is_active,
      refreshTokenHash: user.refresh_token_hash,
    };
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