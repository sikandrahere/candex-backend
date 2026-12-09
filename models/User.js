import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: false, select: false },
    googleId: { type: String, default: '' },
    resetPasswordTokenHash: { type: String, default: '', select: false },
    resetPasswordExpiresAt: { type: Date, default: null, select: false },
    telegramLinkCode: { type: String, default: '' },
    isSuspended: { type: Boolean, default: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    plan: { type: String, enum: ['free', 'pro'], default: 'free' },
    quota: {
      dailyAiCallsLimit: { type: Number, default: 50 },
      dailyAiCallsUsed: { type: Number, default: 0 },
      resetAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
    },
    aiConfig: {
      preferredProvider: {
        type: String,
        enum: ['gemini', 'groq', 'openai'],
        default: 'gemini',
      },
      encryptedGeminiKey: { type: String, default: '' },
      encryptedGroqKey: { type: String, default: '' },
      encryptedOpenAiKey: { type: String, default: '' },
      modelPreference: { type: String, default: '' },
    },
    notifications: {
      emailAlerts: { type: Boolean, default: true },
      telegramChatId: { type: String, default: '' },
      minAlertScore: { type: Number, default: 80, min: 0, max: 100 },
    },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.statics.hashPassword = async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 12);
};

const User = mongoose.model('User', userSchema);
export default User;
