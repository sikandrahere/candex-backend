import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import User from '../../models/User.js';
import env from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import { signTokens } from '../../middlewares/auth.js';
import { decryptSecret, encryptSecret, maskSecret } from '../../services/crypto/keyVault.js';
import { isSmtpConfigured, sendEmailAlert } from '../../services/notifications/alertService.js';
import { buildPasswordResetEmail } from '../../services/notifications/emailTemplates.js';

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    plan: user.plan,
    quota: user.quota,
    telegramLinkCode: user.telegramLinkCode || '',
    aiConfig: {
      preferredProvider: user.aiConfig?.preferredProvider || 'gemini',
      modelPreference: user.aiConfig?.modelPreference || '',
      hasGeminiKey: Boolean(user.aiConfig?.encryptedGeminiKey),
      hasGroqKey: Boolean(user.aiConfig?.encryptedGroqKey),
      hasOpenAiKey: Boolean(user.aiConfig?.encryptedOpenAiKey),
      geminiKeyMasked: maskSecret(decryptSecret(user.aiConfig?.encryptedGeminiKey)),
      groqKeyMasked: maskSecret(decryptSecret(user.aiConfig?.encryptedGroqKey)),
      openAiKeyMasked: maskSecret(decryptSecret(user.aiConfig?.encryptedOpenAiKey)),
    },
    notifications: user.notifications,
    createdAt: user.createdAt,
  };
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || String(password).length < 6) {
      return next(new AppError('Name, valid email, and password (min 6 chars) are required.', 400));
    }

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return next(new AppError('An account with this email already exists.', 409));
    }

    const passwordHash = await User.hashPassword(password);
    const totalUsers = await User.countDocuments();
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: totalUsers === 0 ? 'admin' : 'user',
    });
    const tokens = signTokens(user);

    return res.status(201).json({
      success: true,
      user: sanitizeUser(user),
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return next(new AppError('Email and password are required.', 400));
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
      '+passwordHash'
    );
    if (!user || !user.passwordHash || !(await user.comparePassword(password))) {
      return next(new AppError('Invalid email or password.', 401));
    }
    if (user.isSuspended) {
      return next(new AppError('Your account has been suspended by an administrator.', 403));
    }

    const tokens = signTokens(user);
    return res.json({
      success: true,
      user: sanitizeUser(user),
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
}

export async function googleAuth(req, res, next) {
  try {
    const { idToken } = req.body;
    if (!idToken) return next(new AppError('Google idToken is required.', 400));
    if (!googleClient) {
      return next(
        new AppError('Google OAuth is not configured on the server (set GOOGLE_CLIENT_ID).', 400)
      );
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.googleClientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.email) {
      return next(new AppError('Invalid Google token payload.', 401));
    }

    let user = await User.findOne({ email: payload.email.toLowerCase() });
    if (!user) {
      const totalUsers = await User.countDocuments();
      user = await User.create({
        name: payload.name || payload.email.split('@')[0],
        email: payload.email.toLowerCase(),
        googleId: payload.sub,
        role: totalUsers === 0 ? 'admin' : 'user',
      });
    } else if (!user.googleId) {
      user.googleId = payload.sub;
      await user.save();
    }

    const tokens = signTokens(user);
    return res.json({ success: true, user: sanitizeUser(user), ...tokens });
  } catch (err) {
    return next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;
    if (!email) return next(new AppError('Email is required.', 400));

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account exists for that email, a reset link has been sent.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}`;
    let emailSent = false;
    if (isSmtpConfigured()) {
      emailSent = await sendEmailAlert({
        to: user.email,
        subject: 'Reset your Candex password',
        html: buildPasswordResetEmail({ name: user.name, resetUrl, expiresMinutes: 30 }),
      });
    }

    return res.json({
      success: true,
      message: 'If an account exists for that email, a reset link has been sent.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || String(newPassword).length < 6) {
      return next(new AppError('Valid token and new password (min 6 chars) are required.', 400));
    }

    const tokenHash = crypto.createHash('sha256').update(String(token)).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

    if (!user) {
      return next(new AppError('Reset token is invalid or expired.', 400));
    }

    user.passwordHash = await User.hashPassword(newPassword);
    user.resetPasswordTokenHash = '';
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({
      success: true,
      message: 'Password updated successfully. You can now sign in.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function refreshToken(req, res, next) {
  try {
    const { refreshToken: token } = req.body;
    if (!token) {
      return next(new AppError('Refresh token is required.', 400));
    }
    const decoded = jwt.verify(token, env.jwtRefreshSecret);
    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('User not found.', 401));
    }
    const tokens = signTokens(user);
    return res.json({ success: true, ...tokens });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    return res.json({ success: true, user: sanitizeUser(req.user) });
  } catch (err) {
    return next(err);
  }
}

export async function generateTelegramLinkCode(req, res, next) {
  try {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    req.user.telegramLinkCode = code;
    await req.user.save();
    return res.json({ success: true, telegramLinkCode: code });
  } catch (err) {
    return next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const { name, aiConfig, notifications } = req.body;
    const user = req.user;

    if (name) user.name = String(name).trim();

    if (aiConfig) {
      if (aiConfig.preferredProvider) {
        user.aiConfig.preferredProvider = aiConfig.preferredProvider;
      }
      if (aiConfig.modelPreference !== undefined) {
        user.aiConfig.modelPreference = String(aiConfig.modelPreference).trim();
      }
      if (aiConfig.geminiApiKey !== undefined) {
        user.aiConfig.encryptedGeminiKey = aiConfig.geminiApiKey
          ? encryptSecret(aiConfig.geminiApiKey.trim())
          : '';
      }
      if (aiConfig.groqApiKey !== undefined) {
        user.aiConfig.encryptedGroqKey = aiConfig.groqApiKey
          ? encryptSecret(aiConfig.groqApiKey.trim())
          : '';
      }
      if (aiConfig.openAiApiKey !== undefined) {
        user.aiConfig.encryptedOpenAiKey = aiConfig.openAiApiKey
          ? encryptSecret(aiConfig.openAiApiKey.trim())
          : '';
      }
    }

    if (notifications) {
      if (notifications.emailAlerts !== undefined) {
        user.notifications.emailAlerts = Boolean(notifications.emailAlerts);
      }
      if (notifications.telegramChatId !== undefined) {
        user.notifications.telegramChatId = String(notifications.telegramChatId).trim();
      }
      if (notifications.minAlertScore !== undefined) {
        user.notifications.minAlertScore = Number(notifications.minAlertScore);
      }
    }

    await user.save();
    return res.json({ success: true, user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
}
