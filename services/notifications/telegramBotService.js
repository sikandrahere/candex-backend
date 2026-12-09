import axios from 'axios';
import env from '../../config/env.js';
import logger from '../../logger/winston.js';
import User from '../../models/User.js';
import UserJobMatch from '../../models/UserJobMatch.js';
import { sendTelegramAlert } from './alertService.js';

let pollingActive = false;

export async function handleTelegramUpdate(update) {
  const message = update?.message;
  const chatId = message?.chat?.id ? String(message.chat.id) : '';
  const text = String(message?.text || '').trim();

  if (!chatId || !text) return;

  if (text.startsWith('/start')) {
    const code = text.split(/\s+/)[1]?.trim().toUpperCase();
    if (!code) {
      await sendTelegramAlert(
        chatId,
        `Welcome to *Candex*!\nYour Chat ID is: \`${chatId}\`\n\nPaste this ID in *Settings*, or generate a 1-Click Link Code and send \`/start YOUR_CODE\`.`
      );
      return;
    }

    const user = await User.findOne({ telegramLinkCode: code });
    if (!user) {
      await sendTelegramAlert(
        chatId,
        'Invalid or expired link code. Please generate a new one in Settings.'
      );
      return;
    }

    user.notifications.telegramChatId = chatId;
    user.telegramLinkCode = '';
    await user.save();

    await sendTelegramAlert(
      chatId,
      `Linked! Hi *${user.name}*, you will now receive high-match job alerts here. Send \`/topjobs\` anytime to see your top 5 matches.`
    );
    return;
  }

  if (text.startsWith('/topjobs')) {
    const user = await User.findOne({ 'notifications.telegramChatId': chatId });
    if (!user) {
      await sendTelegramAlert(chatId, 'Account not linked yet. Send `/start YOUR_CODE` first.');
      return;
    }

    const top = await UserJobMatch.find({ userId: user._id })
      .populate('jobId', 'title company location applyUrl')
      .sort({ matchScore: -1, createdAt: -1 })
      .limit(5);

    if (!top.length) {
      await sendTelegramAlert(chatId, 'No job matches yet. Run a Search Rule or import a JD!');
      return;
    }

    const lines = top.map(
      (m, idx) =>
        `${idx + 1}. *${m.jobId?.title}* (${m.matchScore}%)\n   ${m.jobId?.company} • ${m.jobId?.location}\n   ${m.jobId?.applyUrl || ''}`
    );
    await sendTelegramAlert(chatId, `*Your Top Job Matches:*\n\n${lines.join('\n\n')}`);
    return;
  }

  await sendTelegramAlert(chatId, `Your Chat ID: \`${chatId}\`\nCommands: \`/start CODE\`, \`/topjobs\``);
}

export function startTelegramPolling() {
  if (!env.telegramBotToken || pollingActive || !env.telegramPolling) return;
  pollingActive = true;
  let offset = 0;

  const pollLoop = async () => {
    while (pollingActive) {
      try {
        const { data } = await axios.get(
          `https://api.telegram.org/bot${env.telegramBotToken}/getUpdates`,
          {
            params: { offset, timeout: 25, allowed_updates: JSON.stringify(['message']) },
            timeout: 32000,
          }
        );

        const updates = Array.isArray(data?.result) ? data.result : [];
        for (const u of updates) {
          offset = Math.max(offset, Number(u.update_id) + 1);
          await handleTelegramUpdate(u);
        }
      } catch (err) {
        const status = err.response?.status;
        if (status === 409) {
          logger.info('Telegram polling stopped because a webhook is active');
          pollingActive = false;
          break;
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };

  pollLoop();
  logger.info('Telegram bot polling started (localhost friendly)');
}

export async function setupTelegramWebhook() {
  if (!env.telegramBotToken || !env.publicApiUrl || env.telegramPolling) return false;
  const webhookUrl = `${env.publicApiUrl.replace(/\/$/, '')}/api/v1/telegram/webhook`;
  try {
    await axios.post(
      `https://api.telegram.org/bot${env.telegramBotToken}/setWebhook`,
      { url: webhookUrl },
      { timeout: 10000 }
    );
    logger.info('Telegram webhook registered', { webhookUrl });
    return true;
  } catch (err) {
    logger.warn('Failed to register Telegram webhook', { message: err.message });
    return false;
  }
}
