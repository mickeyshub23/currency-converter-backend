const { Router } = require('express');
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { loginLimiter, otpLimiter } = require('../middleware/rateLimit');
const { requireRole } = require('../middleware/auth');
const { adminLogin, adminVerifyCode, adminResendCode, stats, listUsers, updateUser, listMessages, markMessage, deleteMessage } = require('../controllers/adminController');

const router = Router();

router.post(
  '/login',
  loginLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  body('password').isString().isNotEmpty().withMessage('Password is required'),
  validate,
  adminLogin
);

router.post(
  '/verify-code',
  otpLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  body('code').isString().isLength({ min: 6, max: 6 }).isNumeric().withMessage('Code must be 6 digits'),
  validate,
  adminVerifyCode
);

router.post(
  '/resend-code',
  otpLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  validate,
  adminResendCode
);

router.get('/stats', requireRole('admin', 'staff'), stats);
router.get('/users', requireRole('admin', 'staff'), listUsers);
router.patch('/users/:id', requireRole('admin'), updateUser);

router.get('/messages', requireRole('admin', 'staff'), listMessages);
router.patch('/messages/:id', requireRole('admin'), markMessage);
router.delete('/messages/:id', requireRole('admin'), deleteMessage);

module.exports = router;