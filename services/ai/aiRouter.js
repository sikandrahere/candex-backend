import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import env from '../../config/env.js';
import User from '../../models/User.js';
import { decryptSecret } from '../crypto/keyVault.js';
import logger from '../../logger/winston.js';

export function evaluateQuotaState(quota = {}, now = new Date()) {
  const limit = Number(quota.dailyAiCallsLimit ?? 50);
  const used = Number(quota.dailyAiCallsUsed ?? 0);
  const resetAt = quota.resetAt ? new Date(quota.resetAt) : null;

  if (!resetAt || Number.isNaN(resetAt.getTime()) || now >= resetAt) {
    return {
      needsReset: true,
      allowed: limit > 0,
      remaining: limit,
      nextResetAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    };
  }

  return {
    needsReset: false,
    allowed: used < limit,
    remaining: Math.max(0, limit - used),
    nextResetAt: resetAt,
  };
}

function resolveProviderCredentials(user) {
  const preferred = user?.aiConfig?.preferredProvider || env.defaultAiProvider || 'gemini';
  const userGemini = decryptSecret(user?.aiConfig?.encryptedGeminiKey);
  const userGroq = decryptSecret(user?.aiConfig?.encryptedGroqKey);
  const userOpenAi = decryptSecret(user?.aiConfig?.encryptedOpenAiKey);

  const candidates = [
    {
      provider: 'gemini',
      key: userGemini || env.geminiApiKey,
      isByok: Boolean(userGemini),
      model: user?.aiConfig?.modelPreference || 'gemini-2.0-flash',
    },
    {
      provider: 'groq',
      key: userGroq || env.groqApiKey,
      isByok: Boolean(userGroq),
      model: 'llama-3.3-70b-versatile',
    },
    {
      provider: 'openai',
      key: userOpenAi || env.openaiApiKey,
      isByok: Boolean(userOpenAi),
      model: user?.aiConfig?.modelPreference || 'gpt-4o-mini',
    },
  ];

  return [
    ...candidates.filter((c) => c.provider === preferred && c.key),
    ...candidates.filter((c) => c.provider !== preferred && c.key),
  ];
}

function safeParseJson(text) {
  const cleaned = String(text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGemini({ key, model, systemPrompt, userPrompt }) {
  const genAI = new GoogleGenerativeAI(key);
  const geminiModel = genAI.getGenerativeModel({
    model,
    generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
  });
  const result = await geminiModel.generateContent(userPrompt);
  const raw = result.response.text();
  return safeParseJson(raw);
}

async function callOpenAiCompatible({ key, model, baseURL, systemPrompt, userPrompt }) {
  const client = new OpenAI({ apiKey: key, ...(baseURL ? { baseURL } : {}) });
  const completion = await client.chat.completions.create({
    model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      { role: 'user', content: userPrompt },
    ],
  });
  return safeParseJson(completion.choices?.[0]?.message?.content || '{}');
}

async function checkSystemQuota(user) {
  if (!user?._id) return true;
  const state = evaluateQuotaState(user.quota);
  if (state.needsReset) {
    user.quota = {
      dailyAiCallsLimit: user.quota?.dailyAiCallsLimit ?? 50,
      dailyAiCallsUsed: 0,
      resetAt: state.nextResetAt,
    };
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          'quota.dailyAiCallsUsed': 0,
          'quota.resetAt': state.nextResetAt,
        },
      }
    ).catch(() => {});
  }
  return state.allowed;
}

async function recordSystemQuotaUsage(user) {
  if (!user?._id) return;
  if (!user.quota) user.quota = { dailyAiCallsLimit: 50, dailyAiCallsUsed: 0 };
  user.quota.dailyAiCallsUsed = Number(user.quota.dailyAiCallsUsed || 0) + 1;
  await User.updateOne({ _id: user._id }, { $inc: { 'quota.dailyAiCallsUsed': 1 } }).catch(
    () => {}
  );
}

export async function generateStructuredJson({ user = null, systemPrompt, userPrompt }) {
  const candidates = resolveProviderCredentials(user);
  if (!candidates.length) {
    return { ok: false, fallbackReason: 'No AI API key configured', data: null };
  }

  let systemQuotaAllowed = null;

  for (const candidate of candidates) {
    if (!candidate.isByok) {
      if (systemQuotaAllowed === null) {
        systemQuotaAllowed = await checkSystemQuota(user);
      }
      if (!systemQuotaAllowed) {
        continue;
      }
    }

    try {
      let data;
      if (candidate.provider === 'gemini') {
        data = await callGemini({ ...candidate, systemPrompt, userPrompt });
      } else if (candidate.provider === 'groq') {
        data = await callOpenAiCompatible({
          ...candidate,
          baseURL: 'https://api.groq.com/openai/v1',
          systemPrompt,
          userPrompt,
        });
      } else {
        data = await callOpenAiCompatible({ ...candidate, systemPrompt, userPrompt });
      }

      if (!candidate.isByok) {
        await recordSystemQuotaUsage(user);
      }

      return {
        ok: true,
        provider: candidate.provider,
        model: candidate.model,
        usedByok: candidate.isByok,
        data,
      };
    } catch (err) {
      logger.warn(`AI provider ${candidate.provider} failed, trying fallback`, {
        message: err.message,
      });
    }
  }

  if (systemQuotaAllowed === false) {
    return {
      ok: false,
      quotaExceeded: true,
      fallbackReason: 'Daily AI quota exceeded. Add your own BYOK key in Settings or wait for reset.',
      data: null,
    };
  }

  return { ok: false, fallbackReason: 'All configured AI providers failed', data: null };
}
