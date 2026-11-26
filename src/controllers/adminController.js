const { asyncHandler, ApiError } = require('../utils/errors');
const {
  initiateLogin,
  verifyOtp: verifyOtpSvc,
  resendOtp: resendOtpSvc,
  adminStats,
  listUsers: listUsersSvc,
  updateUserById,
  listMessages: listMessagesSvc,
  markMessage: markMessageSvc,
  deleteMessage: deleteMessageSvc,
} = require('../services/authService');

const stats = asyncHandler(async (req, res) => {
  const data = await adminStats();
  res.json({ success: true, data });
});

const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const search = (req.query.search || '').trim();
  const result = await listUsersSvc({ page, limit, search });
  res.json({ success: true, data: result });
});

const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive, role } = req.body;
  const actorId = req.user._id;
  const updated = await updateUserById(id, { isActive, role }, actorId);
  res.json({ success: true, data: updated });
});

const listMessages = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const status = req.query.status;
  const result = await listMessagesSvc({ page, limit, status });
  res.json({ success: true, data: result });
});

const markMessage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (status !== 'read' && status !== 'replied') {
    throw new ApiError(400, 'Status must be read or replied');
  }
  const updated = await markMessageSvc(id, status);
  res.json({ success: true, data: updated });
});

const deleteMessage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await deleteMessageSvc(id);
  res.json({ success: true, message: 'Message deleted' });
});

const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { tempToken } = await initiateLogin({
    email,
    password,
    allowedRoles: ['admin', 'staff'],
  });
  res.json({
    success: true,
    message: 'OTP sent successfully. Please verify to continue.',
    tempToken,
  });
});

const adminVerifyOtp = asyncHandler(async (req, res) => {
  const { tempToken, code } = req.body;
  const { accessToken, refreshToken, user } = await verifyOtpSvc({
    tempToken,
    code,
    allowedRoles: ['admin', 'staff'],
  });
  res.json({
    success: true,
    accessToken,
    refreshToken,
    user,
  });
});

const adminResendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const { message } = await resendOtpSvc({ email, allowedRoles: ['admin', 'staff'] });
  res.json({ success: true, message });
});

module.exports = { stats, listUsers, updateUser, listMessages, markMessage, deleteMessage, adminLogin, adminVerifyOtp, adminResendOtp };