const { Router } = require('express');
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { loginLimiter, otpLimiter, registerLimiter } = require('../middleware/rateLimit');
const { register, login, verifyCode, resendCode } = require('../controllers/authController');

const router = Router();

router.post(
  '/register',
  registerLimiter,
  body('name')
    .trim()
    .escape()
    .isLength({ min: 2, max: 120 })
    .withMessage('Name must be 2-120 characters')
    .notEmpty(),
  body('email')
    .trim()
    .normalizeEmail()
    .isEmail()
    .withMessage('A valid email address is required')
    .notEmpty(),
  body('password')
    .isString()
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number')
    .matches(/[a-zA-Z]/)
    .withMessage('Password must contain at least one letter')
    .notEmpty(),
  validate,
  register
);

router.post(
  '/login',
  loginLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  body('password').isString().isNotEmpty().withMessage('Password is required'),
  validate,
  login
);

router.post(
  '/verify-code',
  otpLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  body('code').isString().isLength({ min: 6, max: 6 }).isNumeric().withMessage('Code must be 6 digits'),
  validate,
  verifyCode
);

router.post(
  '/resend-code',
  otpLimiter,
  body('email').trim().normalizeEmail().isEmail().withMessage('Valid email required').notEmpty(),
  validate,
  resendCode
);

module.exports = router;