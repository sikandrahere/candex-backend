import express from 'express';
import { protect } from '../../middlewares/auth.js';
import {
  sendTestTelegramAlert,
  telegramWebhook,
} from '../../controllers/v1/telegramController.js';

const router = express.Router();

router.post('/webhook', telegramWebhook);
router.post('/test', protect, sendTestTelegramAlert);

export default router;
