import express from 'express';
import { protect } from '../../middlewares/auth.js';
import { authLimiter } from '../../middlewares/rateLimiter.js';
import {
  forgotPassword,
  generateTelegramLinkCode,
  getMe,
  googleAuth,
  login,
  refreshToken,
  register,
  resetPassword,
  updateSettings,
} from '../../controllers/v1/authController.js';

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/google', authLimiter, googleAuth);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/refresh', refreshToken);

router.get('/me', protect, getMe);
router.post('/telegram-link-code', protect, generateTelegramLinkCode);
router.patch('/settings', protect, updateSettings);

export default router;
