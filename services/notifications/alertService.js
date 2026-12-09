import axios from 'axios';
import nodemailer from 'nodemailer';
import env from '../../config/env.js';
import logger from '../../logger/winston.js';
import { buildJobMatchAlertEmail } from './emailTemplates.js';

let ioInstance = null;
let mailTransporter = null;

export function setSocketIo(io) {
  ioInstance = io;
}

export function emitUserEvent(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

function getTransporter() {
  if (mailTransporter) return mailTransporter;
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) return null;
  mailTransporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  return mailTransporter;
}

export async function sendTelegramAlertDetailed(chatId, text) {
  if (!env.telegramBotToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured in backend .env' };
  }
  if (!chatId) {
    return { ok: false, error: 'Telegram Chat ID is required' };
  }
  try {
    await axios.post(
      `https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`,
      { chat_id: chatId, text, parse_mode: 'Markdown', disable_web_page_preview: true },
      { timeout: 10000 }
    );
    return { ok: true };
  } catch (err) {
    const apiMsg = err.response?.data?.description || err.message;
    logger.warn('Telegram alert failed', { message: apiMsg });
    return { ok: false, error: apiMsg };
  }
}

export async function sendTelegramAlert(chatId, text) {
  const res = await sendTelegramAlertDetailed(chatId, text);
  return res.ok;
}

function parseSender(fromStr = '') {
  const match = String(fromStr).match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim(), email: match[2].trim() };
  return { name: 'Candex', email: String(fromStr).trim() };
}

async function sendViaBrevoApi({ to, subject, html, text, attachments = [], replyTo }) {
  try {
    const sender = parseSender(env.smtp.from);
    const payload = {
      sender,
      to: [{ email: to }],
      subject,
      ...(html ? { htmlContent: html } : {}),
      ...(text ? { textContent: text } : {}),
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      ...(attachments.length
        ? {
            attachment: attachments.map((a) => ({
              name: a.filename || 'attachment.pdf',
              content: Buffer.isBuffer(a.content)
                ? a.content.toString('base64')
                : Buffer.from(a.content).toString('base64'),
            })),
          }
        : {}),
    };

    await axios.post('https://api.brevo.com/v3/smtp/email', payload, {
      headers: {
        'api-key': env.brevoApiKey,
        'Content-Type': 'application/json',
      },
      timeout: 12000,
    });
    return true;
  } catch (err) {
    logger.warn('Brevo API email failed', {
      message: err.response?.data?.message || err.message,
    });
    return false;
  }
}

export async function sendEmailAlert({ to, subject, html, text, attachments = [], replyTo }) {
  if (!to) return false;

  if (env.brevoApiKey) {
    return sendViaBrevoApi({ to, subject, html, text, attachments, replyTo });
  }

  const transporter = getTransporter();
  if (!transporter) return false;
  try {
    await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(attachments.length ? { attachments } : {}),
    });
    return true;
  } catch (err) {
    logger.warn('Email alert failed', { message: err.message });
    return false;
  }
}

export function isSmtpConfigured() {
  return Boolean(env.brevoApiKey || getTransporter());
}

export async function notifyHighMatch({ user, job, match }) {
  emitUserEvent(user._id, 'job:matched', {
    matchId: String(match._id),
    jobId: String(job._id),
    title: job.title,
    company: job.company,
    location: job.location,
    matchScore: match.matchScore,
  });

  const minScore = user?.notifications?.minAlertScore ?? 80;
  if (match.matchScore < minScore) return;

  if (user?.notifications?.telegramChatId) {
    const msg = `*New ${match.matchScore}% Job Match!*\n*${job.title}* at *${job.company}*\nLocation: ${job.location}\nApply: ${job.applyUrl || 'See Dashboard'}`;
    await sendTelegramAlert(user.notifications.telegramChatId, msg);
  }

  if (user?.notifications?.emailAlerts && user?.email) {
    await sendEmailAlert({
      to: user.email,
      subject: `[${match.matchScore}% Match] ${job.title} at ${job.company}`,
      html: buildJobMatchAlertEmail({
        userName: user.name,
        matchScore: match.matchScore,
        title: job.title,
        company: job.company,
        location: job.location,
        workMode: job.workMode,
        sourceName: job.sourceName,
        matchedSkills: match.matchedSkills || [],
        missingSkills: match.missingSkills || [],
        applyUrl: job.applyUrl || '',
      }),
    });
  }
}
