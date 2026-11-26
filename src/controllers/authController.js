const { asyncHandler } = require('../utils/errors');
const {
  initiateLogin,
  verifyOtp: verifyOtpSvc,
  resendOtp: resendOtpSvc,
  register: registerSvc,
  verifyEmail: verifyEmailSvc,
  resendVerification: resendVerificationSvc,
} = require('../services/authService');

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const result = await registerSvc({ name, email, password });
  res.json({ success: true, message: result.message });
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { email, code } = req.body;
  const result = await verifyEmailSvc({ email, code });
  res.json({ success: true, message: result.message });
});

const resendVerification = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const result = await resendVerificationSvc({ email });
  res.json({ success: true, message: result.message });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { tempToken } = await initiateLogin({ email, password, allowedRoles: ['user'] });
  res.json({
    success: true,
    message: 'OTP sent successfully. Please verify to continue.',
    tempToken,
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const { tempToken, code } = req.body;
  const { accessToken, refreshToken, user } = await verifyOtpSvc({
    tempToken,
    code,
    allowedRoles: ['user'],
  });
  res.json({
    success: true,
    accessToken,
    refreshToken,
    user,
  });
});

const resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const { message } = await resendOtpSvc({ email, allowedRoles: ['user'] });
  res.json({ success: true, message });
});

module.exports = { register, verifyEmail, resendVerification, login, verifyOtp, resendOtp };