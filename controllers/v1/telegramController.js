import AppError from '../../utils/AppError.js';
import { sendTelegramAlertDetailed } from '../../services/notifications/alertService.js';
import { handleTelegramUpdate } from '../../services/notifications/telegramBotService.js';

export async function telegramWebhook(req, res, next) {
  try {
    await handleTelegramUpdate(req.body);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

export async function sendTestTelegramAlert(req, res, next) {
  try {
    const chatId = String(req.body?.chatId || req.user.notifications?.telegramChatId || '').trim();
    if (!chatId) {
      return next(new AppError('Please enter and save your Telegram Chat ID first.', 400));
    }

    const result = await sendTelegramAlertDetailed(
      chatId,
      `✅ *Candex Connected!*\nHi *${req.user.name}*, your Telegram alerts are working properly.`
    );

    if (!result.ok) {
      return next(new AppError(`Telegram failed: ${result.error}`, 400));
    }

    return res.json({ success: true, message: 'Test alert sent to Telegram!' });
  } catch (err) {
    return next(err);
  }
}
