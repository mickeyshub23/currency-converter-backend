const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ContactMessage = require('../models/ContactMessage');
const { signTempToken, signAccessToken, signRefreshToken, verifyToken } = require('../utils/jwt');
const { OTP_TTL_MS, OTP_MAX_ATTEMPTS, RESEND_COOLDOWN_MS, generateOtp, hashOtp, verifyOtp: compareOtp } = require('../services/otp');
const { sendOtpEmail, sendContactEmail, sendVerificationEmail } = require('../services/brevo');
const { ApiError } = require('../utils/errors');
const { escapeRegex } = require('../utils/helpers');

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
  const existing = await User.findOne({ email: normEmail });
  if (existing) throw new ApiError(409, 'Email already registered');

  if (!validatePassword(password)) {
    throw new ApiError(400, 'Password must be at least 8 characters and contain both a letter and a number');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);

  const user = await User.create({
    name: name.trim(),
    email: normEmail,
    password: passwordHash,
    role: 'user',
    isActive: true,
    emailVerified: false,
    emailVerificationToken: otpHash,
    emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
  });

  try {
    await sendVerificationEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await User.findByIdAndUpdate(user._id, {
      $set: { emailVerificationToken: null, emailVerificationExpiresAt: null },
    });
    throw new ApiError(502, 'Unable to send verification email. Please try again later.');
  }

  return { success: true, message: 'Account created. Please verify your email.' };
}

async function verifyEmail({ email, code }) {
  const normEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normEmail });
  if (!user) throw new ApiError(400, 'Invalid or expired code');

  if (!user.emailVerificationToken || !user.emailVerificationExpiresAt || user.emailVerificationExpiresAt < new Date()) {
    throw new ApiError(400, 'Code expired or not found. Please request a new one.');
  }

  const ok = await compareOtp(code, user.emailVerificationToken);
  if (!ok) throw new ApiError(400, 'Invalid or expired code');

  await User.findByIdAndUpdate(user._id, {
    $set: { emailVerified: true, emailVerificationToken: null, emailVerificationExpiresAt: null },
  });

  return { success: true, message: 'Email verified successfully. You can now log in.' };
}

async function resendVerification({ email }) {
  const genericMessage = 'If an account exists for this email, a new verification code has been sent.';

  const user = await User.findOne({ email: normalizeEmail(email) });
  if (!user) return { message: genericMessage };
  if (!user.isActive) return { message: genericMessage };
  if (user.emailVerified) return { message: 'This account is already verified. You can log in.' };

  const lastSent = user.emailVerificationExpiresAt;
  if (lastSent && Date.now() - (lastSent.getTime() - EMAIL_VERIFY_TTL_MS) < RESEND_VERIFICATION_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait before requesting another code.');
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  await User.findByIdAndUpdate(user._id, {
    $set: {
      emailVerificationToken: otpHash,
      emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
    },
  });

  try {
    await sendVerificationEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await User.findByIdAndUpdate(user._id, {
      $set: { emailVerificationToken: null, emailVerificationExpiresAt: null },
    });
    throw new ApiError(502, 'Unable to send verification email. Please try again later.');
  }

  return { message: genericMessage };
}

async function initiateLogin({ email, password, allowedRoles }) {
  const user = await User.findOne({ email: normalizeEmail(email) }).lean();
  const generic = new ApiError(401, 'Invalid email or password');
  if (!user) throw generic;
  if (allowedRoles && !allowedRoles.includes(user.role)) throw generic;
  if (!user.isActive) throw generic;

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new ApiError(429, 'Too many failed attempts. Please try again later.');
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) {
    const count = (user.failedLoginAttempts || 0) + 1;
    const update = { failedLoginAttempts: count, lockUntil: null };
    if (count >= MAX_FAILED_LOGIN) {
      update.lockUntil = new Date(Date.now() + LOCK_TTL_MS);
      update.failedLoginAttempts = 0;
    }
    await User.findByIdAndUpdate(user._id, { $set: update });
    throw generic;
  }

  if (!user.emailVerified) {
    throw new ApiError(401, 'Please verify your email before logging in.');
  }

  await User.findByIdAndUpdate(user._id, {
    $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() },
  });

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const otpDoc = {
    otpHash,
    otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    otpAttempts: 0,
    lastOtpSentAt: new Date(),
  };
  await User.findByIdAndUpdate(user._id, { $set: otpDoc });

  try {
    await sendOtpEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await User.findByIdAndUpdate(user._id, {
      $set: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
    });
    throw new ApiError(502, 'Unable to send verification code right now. Please try again later.');
  }

  const tempToken = signTempToken(user);
  return { tempToken };
}

async function verifyOtp({ tempToken, code, allowedRoles }) {
  let payload;
  try {
    payload = verifyToken(tempToken, 'otp');
  } catch (_) {
    throw new ApiError(401, 'Session expired. Please log in again.');
  }

  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Session expired. Please log in again.');
  if (allowedRoles && !allowedRoles.includes(user.role)) throw new ApiError(403, 'Insufficient permissions');

  if (!user.otpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
    throw new ApiError(400, 'Code expired or not found. Please request a new one.');
  }

  if ((user.otpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    await User.findByIdAndUpdate(user._id, {
      $set: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
    });
    throw new ApiError(400, 'Too many attempts. Please request a new code.');
  }

  const ok = await compareOtp(code, user.otpHash);
  if (!ok) {
    const nextAttempts = (user.otpAttempts || 0) + 1;
    const update = { otpAttempts: nextAttempts };
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      update.otpHash = null;
      update.otpExpiresAt = null;
      update.otpAttempts = 0;
    }
    await User.findByIdAndUpdate(user._id, { $set: update });
    throw new ApiError(400, 'Invalid or expired code.');
  }

  const refreshToken = signRefreshToken(user);
  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

  await User.findByIdAndUpdate(user._id, {
    $set: { otpHash: null, otpExpiresAt: null, otpAttempts: 0, refreshTokenHash },
  });

  const accessToken = signAccessToken(user);
  const userView = {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  return { accessToken, refreshToken, user: userView };
}

async function resendOtp({ email, allowedRoles }) {
  const genericMessage =
    'If an account exists for this email, a new verification code has been sent.';

  const user = await User.findOne({ email: normalizeEmail(email) });
  if (!user) return { message: genericMessage };
  if (allowedRoles && !allowedRoles.includes(user.role)) return { message: genericMessage };
  if (!user.isActive) return { message: genericMessage };

  const lastSent = user.lastOtpSentAt;
  if (lastSent && Date.now() - lastSent.getTime() < RESEND_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait before requesting another code.');
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  await User.findByIdAndUpdate(user._id, {
    $set: {
      otpHash,
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      otpAttempts: 0,
      lastOtpSentAt: new Date(),
    },
  });

  try {
    await sendOtpEmail({ to: user.email, name: user.name, code: otp });
  } catch (err) {
    await User.findByIdAndUpdate(user._id, {
      $set: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
    });
    throw new ApiError(502, 'Unable to send verification code right now. Please try again later.');
  }

  return { message: genericMessage };
}

async function sendContact({ name, email, subject, message }) {
  const doc = await ContactMessage.create({ name, email, subject, message });
  try {
    await sendContactEmail({ name, email, subject, message });
  } catch (_) {
    throw new ApiError(502, 'Message saved but could not be emailed to support. Please try again later.');
  }
  return doc;
}

async function adminStats() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [totalUsers, newUsersThisWeek, unreadMessages] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    ContactMessage.countDocuments({ status: 'new' }),
  ]);
  return { totalUsers, newUsersThisWeek, unreadMessages };
}

async function listUsers({ page, limit, search }) {
  const filter = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-password -otpHash -refreshTokenHash -emailVerificationToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return { users, total, page, pages: Math.ceil(total / limit) };
}

async function updateUserById(id, updates, actorId) {
  if (String(id) === String(actorId)) throw new ApiError(400, 'You cannot modify your own account');
  const user = await User.findById(id);
  if (!user) throw new ApiError(404, 'User not found');
  if (updates.role && !['admin', 'staff', 'user'].includes(updates.role)) {
    throw new ApiError(400, 'Invalid role');
  }
  const set = {};
  if (updates.isActive !== undefined) set.isActive = updates.isActive === true;
  if (updates.role) set.role = updates.role;
  if (!Object.keys(set).length) throw new ApiError(400, 'No valid updates provided');
  const updated = await User.findByIdAndUpdate(id, { $set: set }, { new: true })
    .select('-password -otpHash -refreshTokenHash -emailVerificationToken')
    .lean();
  return updated;
}

async function listMessages({ page, limit, status }) {
  const filter = {};
  if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [messages, total] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ContactMessage.countDocuments(filter),
  ]);
  return { messages, total, page, pages: Math.ceil(total / limit) };
}

async function markMessage(id, status) {
  const message = await ContactMessage.findByIdAndUpdate(
    id,
    { $set: { status } },
    { new: true }
  ).lean();
  if (!message) throw new ApiError(404, 'Message not found');
  return message;
}

async function deleteMessage(id) {
  const message = await ContactMessage.findByIdAndDelete(id).lean();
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