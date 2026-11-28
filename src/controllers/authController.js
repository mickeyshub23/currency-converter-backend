const { asyncHandler } = require('../utils/errors');
const {
  register: registerSvc,
  login: loginSvc,
  verifyCode: verifyCodeSvc,
  resendCode: resendCodeSvc,
} = require('../services/authService');

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const result = await registerSvc({ name, email, password });
  res.json({ success: true, message: result.message });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await loginSvc({ email, password, allowedRoles: ['user'] });
  res.json(result);
});

const verifyCode = asyncHandler(async (req, res) => {
  const { email, code } = req.body;
  const result = await verifyCodeSvc({ email, code, allowedRoles: ['user'] });
  res.json({ success: true, ...result });
});

const resendCode = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const result = await resendCodeSvc({ email, allowedRoles: ['user'] });
  res.json({ success: true, message: result.message });
});

module.exports = { register, login, verifyCode, resendCode };