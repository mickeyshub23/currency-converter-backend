const { Router } = require('express');
const contactRoutes = require('./contactRoutes');
const authRoutes = require('./authRoutes');

const router = Router();

router.use('/contact', contactRoutes);
router.use('/auth', authRoutes);

module.exports = router;
