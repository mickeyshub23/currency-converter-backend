const { asyncHandler } = require('../utils/errors');
const { sendContact } = require('../services/authService');

const createContact = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;
  await sendContact({ name, email, subject, message });
  res.json({
    success: true,
    message: 'Message sent successfully. We will get back to you soon.',
  });
});

module.exports = { createContact };