const { Router } = require('express');
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { contactLimiter } = require('../middleware/rateLimit');
const { createContact } = require('../controllers/contactController');

const router = Router();

router.post(
  '/',
  contactLimiter,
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
  body('subject')
    .trim()
    .escape()
    .isLength({ min: 2, max: 200 })
    .withMessage('Subject must be 2-200 characters')
    .notEmpty(),
  body('message')
    .trim()
    .escape()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Message must be 10-2000 characters')
    .notEmpty(),
  validate,
  createContact
);

module.exports = router;
