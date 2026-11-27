const bcrypt = require('bcryptjs');
const { supabase } = require('../config/supabase');
const { signTempToken, signAccessToken, signRefreshToken, verifyToken } = require('../utils/jwt');
const { OTP_TTL_MS, OTP_MAX_ATTEMPTS, RESEND_COOLDOWN_MS, generateOtp, hashOtp, verifyOtp: compareOtp } = require('../services/otp');
const { sendOtpEmail, sendContactEmail, sendVerificationEmail } = require('../services/brevo');
const { ApiError } = require('../utils/errors');

const MAX_FAILED_LOGIN = 5;
const LOCK_TTL_MS = 15 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 10 * 60 * 1000;
const RESEND_VERIFICATION_COOLDOWN_MS = 60 * 1000;

function normalizeEmail(email) {
  return String(email || '').toLowerCase().trim();
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) return false;
  if (!/[0-9]/.test(password)) return false;
  if (!/[a-zA-Z]/.test(password)) return false;
  return true;
}

async function register({ name, email, password }) {
  const normEmail = normalizeEmail(email);
  const { data: existing } = await supabase.from('users').select('id').eq('email', normEmail).maybeSingle();
  if (existing) throw new ApiError(409, 'Email already registered');

  if (!validatePassword(password)) {
    throw new ApiError(400, 'Password must be at least 8 characters and contain both a letter and a number');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const otp = generateOtp();
  const otpHash = await hashOtp(otp);

  const { data: user, error } = await supabase
    .from('users')
    .insert({
      name: name.trim(),
      email: normEmail,
      password: passwordHash,
      role: 'user',
      is_active: true,
      email_verified: false,
      email_verification_token: otpHash,
      email_verification_expires_at: new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString(),
    })
    .select()
    .single();

  if (error) throw new ApiError(500, error.message);

  try {
    await sendVerificationEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await supabase
      .from('users')
      .update({ email_verification_token: null, email_verification_expires_at: null })
      .eq('id', user.id);
    throw new ApiError(502, 'Unable to send verification email. Please try again later.');
  }

  return { success: true, message: 'Account created. Please verify your email.' };
}

async function verifyEmail({ email, code }) {
  const normEmail = normalizeEmail(email);
  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', normEmail)
    .maybeSingle();

  if (error) throw new ApiError(500, error.message);
  if (!user) throw new ApiError(400, 'Invalid or expired code');

  if (!user.email_verification_token || !user.email_verification_expires_at || new Date(user.email_verification_expires_at) < new Date()) {
    throw new ApiError(400, 'Code expired or not found. Please request a new one.');
  }

  const ok = await compareOtp(code, user.email_verification_token);
  if (!ok) throw new ApiError(400, 'Invalid or expired code');

  const { error: updError } = await supabase
    .from('users')
    .update({ email_verified: true, email_verification_token: null, email_verification_expires_at: null })
    .eq('id', user.id);

  if (updError) throw new ApiError(500, updError.message);

  return { success: true, message: 'Email verified successfully. You can now log in.' };
}

async function resendVerification({ email }) {
  const genericMessage = 'If an account exists for this email, a new verification code has been sent.';

  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('email', normalizeEmail(email))
    .maybeSingle();

  if (!user) return { message: genericMessage };
  if (!user.is_active) return { message: genericMessage };
  if (user.email_verified) return { message: 'This account is already verified. You can log in.' };

  const lastSent = user.email_verification_expires_at ? new Date(user.email_verification_expires_at).getTime() - EMAIL_VERIFY_TTL_MS : 0;
  if (lastSent && Date.now() - lastSent < RESEND_VERIFICATION_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait before requesting another code.');
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);

  const { error: updError } = await supabase
    .from('users')
    .update({
      email_verification_token: otpHash,
      email_verification_expires_at: new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString(),
    })
    .eq('id', user.id);

  if (updError) throw new ApiError(500, updError.message);

  try {
    await sendVerificationEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await supabase
      .from('users')
      .update({ email_verification_token: null, email_verification_expires_at: null })
      .eq('id', user.id);
    throw new ApiError(502, 'Unable to send verification email. Please try again later.');
  }

  return { message: genericMessage };
}

async function initiateLogin({ email, password, allowedRoles }) {
  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', normalizeEmail(email))
    .maybeSingle();

  const generic = new ApiError(401, 'Invalid email or password');
  if (error) throw new ApiError(500, error.message);
  if (!user) throw generic;
  if (allowedRoles && !allowedRoles.includes(user.role)) throw generic;
  if (!user.is_active) throw generic;

  if (user.lock_until && new Date(user.lock_until) > new Date()) {
    throw new ApiError(429, 'Too many failed attempts. Please try again later.');
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) {
    const count = (user.failed_login_attempts || 0) + 1;
    const update = { failed_login_attempts: count, lock_until: null };
    if (count >= MAX_FAILED_LOGIN) {
      update.lock_until = new Date(Date.now() + LOCK_TTL_MS).toISOString();
      update.failed_login_attempts = 0;
    }
    const { error: updError } = await supabase.from('users').update(update).eq('id', user.id);
    if (updError) throw new ApiError(500, updError.message);
    throw generic;
  }

  if (!user.email_verified) {
    throw new ApiError(401, 'Please verify your email before logging in.');
  }

  const { error: updError } = await supabase
    .from('users')
    .update({ failed_login_attempts: 0, lock_until: null, last_login_at: new Date().toISOString() })
    .eq('id', user.id);
  if (updError) throw new ApiError(500, updError.message);

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);

  const { error: otpError } = await supabase
    .from('users')
    .update({
      otp_hash: otpHash,
      otp_expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
      otp_attempts: 0,
      last_otp_sent_at: new Date().toISOString(),
    })
    .eq('id', user.id);
  if (otpError) throw new ApiError(500, otpError.message);

  try {
    await sendOtpEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await supabase
      .from('users')
      .update({ otp_hash: null, otp_expires_at: null, otp_attempts: 0 })
      .eq('id', user.id);
    throw new ApiError(502, 'Unable to send verification code right now. Please try again later.');
  }

  const tempToken = signTempToken({ id: user.id, role: user.role });
  return { tempToken };
}

async function verifyOtp({ tempToken, code, allowedRoles }) {
  let payload;
  try {
    payload = verifyToken(tempToken, 'otp');
  } catch (_) {
    throw new ApiError(401, 'Session expired. Please log in again.');
  }

  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', payload.sub)
    .maybeSingle();

  if (error) throw new ApiError(500, error.message);
  if (!user) throw new ApiError(401, 'Session expired. Please log in again.');
  if (allowedRoles && !allowedRoles.includes(user.role)) throw new ApiError(403, 'Insufficient permissions');

  if (!user.otp_hash || !user.otp_expires_at || new Date(user.otp_expires_at) < new Date()) {
    throw new ApiError(400, 'Code expired or not found. Please request a new one.');
  }

  if ((user.otp_attempts || 0) >= OTP_MAX_ATTEMPTS) {
    await supabase
      .from('users')
      .update({ otp_hash: null, otp_expires_at: null, otp_attempts: 0 })
      .eq('id', user.id);
    throw new ApiError(400, 'Too many attempts. Please request a new code.');
  }

  const ok = await compareOtp(code, user.otp_hash);
  if (!ok) {
    const nextAttempts = (user.otp_attempts || 0) + 1;
    const update = { otp_attempts: nextAttempts };
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      update.otp_hash = null;
      update.otp_expires_at = null;
      update.otp_attempts = 0;
    }
    const { error: updError } = await supabase.from('users').update(update).eq('id', user.id);
    if (updError) throw new ApiError(500, updError.message);
    throw new ApiError(400, 'Invalid or expired code.');
  }

  const refreshToken = signRefreshToken({ id: user.id, role: user.role });
  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

  const { error: updError } = await supabase
    .from('users')
    .update({ otp_hash: null, otp_expires_at: null, otp_attempts: 0, refresh_token_hash: refreshTokenHash })
    .eq('id', user.id);
  if (updError) throw new ApiError(500, updError.message);

  const accessToken = signAccessToken({ id: user.id, role: user.role });
  const userView = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  return { accessToken, refreshToken, user: userView };
}

async function resendOtp({ email, allowedRoles }) {
  const genericMessage =
    'If an account exists for this email, a new verification code has been sent.';

  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', normalizeEmail(email))
    .maybeSingle();

  if (error) throw new ApiError(500, error.message);
  if (!user) return { message: genericMessage };
  if (allowedRoles && !allowedRoles.includes(user.role)) return { message: genericMessage };
  if (!user.is_active) return { message: genericMessage };

  const lastSent = user.last_otp_sent_at ? new Date(user.last_otp_sent_at).getTime() : 0;
  if (lastSent && Date.now() - lastSent < RESEND_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait before requesting another code.');
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);

  const { error: updError } = await supabase
    .from('users')
    .update({
      otp_hash: otpHash,
      otp_expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
      otp_attempts: 0,
      last_otp_sent_at: new Date().toISOString(),
    })
    .eq('id', user.id);

  if (updError) throw new ApiError(500, updError.message);

  try {
    await sendOtpEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await supabase
      .from('users')
      .update({ otp_hash: null, otp_expires_at: null, otp_attempts: 0 })
      .eq('id', user.id);
    throw new ApiError(502, 'Unable to send verification code right now. Please try again later.');
  }

  return { message: genericMessage };
}

async function sendContact({ name, email, subject, message }) {
  const { data: doc, error } = await supabase
    .from('contact_messages')
    .insert({ name, email, subject, message })
    .select()
    .single();

  if (error) throw new ApiError(500, error.message);

  try {
    await sendContactEmail({ name, email, subject, message });
  } catch (_) {
    throw new ApiError(502, 'Message saved but could not be emailed to support. Please try again later.');
  }
  return doc;
}

async function adminStats() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ count: totalUsers }, { count: newUsersThisWeek }, { count: unreadMessages }] = await Promise.all([
    supabase.from('users').select('*', { count: 'exact', head: true }),
    supabase.from('users').select('*', { count: 'exact', head: true }).gte('created_at', weekAgo),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'new'),
  ]);
  return { totalUsers, newUsersThisWeek, unreadMessages };
}

async function listUsers({ page, limit, search }) {
  let query = supabase.from('users').select('id, name, email, role, is_active, email_verified, created_at, updated_at', { count: 'exact' });
  if (search) {
    query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);
  }
  const skip = (page - 1) * limit;
  const { data: users, error, count } = await query.order('created_at', { ascending: false }).range(skip, skip + limit - 1);
  if (error) throw new ApiError(500, error.message);
  return { users, total: count, page, pages: Math.ceil(count / limit) };
}

async function updateUserById(id, updates, actorId) {
  if (String(id) === String(actorId)) throw new ApiError(400, 'You cannot modify your own account');
  const { data: user, error: findError } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
  if (findError) throw new ApiError(500, findError.message);
  if (!user) throw new ApiError(404, 'User not found');
  if (updates.role && !['admin', 'staff', 'user'].includes(updates.role)) {
    throw new ApiError(400, 'Invalid role');
  }
  const set = {};
  if (updates.isActive !== undefined) set.is_active = updates.isActive === true;
  if (updates.role) set.role = updates.role;
  if (!Object.keys(set).length) throw new ApiError(400, 'No valid updates provided');
  const { data: updated, error: updError } = await supabase
    .from('users')
    .update(set)
    .eq('id', id)
    .select('id, name, email, role, is_active, email_verified, created_at, updated_at')
    .single();
  if (updError) throw new ApiError(500, updError.message);
  return updated;
}

async function listMessages({ page, limit, status }) {
  let query = supabase.from('contact_messages').select('*', { count: 'exact' });
  if (status) query = query.eq('status', status);
  const skip = (page - 1) * limit;
  const { data: messages, error, count } = await query.order('created_at', { ascending: false }).range(skip, skip + limit - 1);
  if (error) throw new ApiError(500, error.message);
  return { messages, total: count, page, pages: Math.ceil(count / limit) };
}

async function markMessage(id, status) {
  const { data: message, error } = await supabase
    .from('contact_messages')
    .update({ status })
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!message) throw new ApiError(404, 'Message not found');
  return message;
}

async function deleteMessage(id) {
  const { data: message, error } = await supabase
    .from('contact_messages')
    .delete()
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!message) throw new ApiError(404, 'Message not found');
  return message;
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  initiateLogin,
  verifyOtp,
  resendOtp,
  sendContact,
  adminStats,
  listUsers,
  updateUserById,
  listMessages,
  markMessage,
  deleteMessage,
};