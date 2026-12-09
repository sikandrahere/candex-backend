import JobPlatform from '../../models/JobPlatform.js';
import AppError from '../../utils/AppError.js';
import { encryptSecret } from '../../services/crypto/keyVault.js';
import { resolvePlatformAdapter } from '../../services/platforms/adapterRegistry.js';

function sanitizePlatform(doc) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  return {
    ...obj,
    hasApiKey: Boolean(obj.encryptedApiKey),
    encryptedApiKey: undefined,
  };
}

function slugify(name) {
  return String(name || 'platform')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function listPlatforms(req, res, next) {
  try {
    const platforms = await JobPlatform.find({
      $or: [{ ownerId: null }, { ownerId: req.user._id }],
    }).sort({ ownerId: 1, createdAt: -1 });

    return res.json({
      success: true,
      platforms: platforms.map(sanitizePlatform),
    });
  } catch (err) {
    return next(err);
  }
}

export async function createPlatform(req, res, next) {
  try {
    const {
      name,
      providerType,
      description,
      baseUrl,
      authType,
      apiKey,
      config,
      responseMapping,
      rateLimitPerHour,
      isEnabled,
    } = req.body;

    if (!name || !providerType) {
      return next(new AppError('Platform name and providerType are required.', 400));
    }

    const slug = `${slugify(name)}-${Date.now().toString(36)}`;
    const platform = await JobPlatform.create({
      ownerId: req.user._id,
      name: String(name).trim(),
      slug,
      providerType,
      description: description || '',
      baseUrl: baseUrl || '',
      authType: authType || 'none',
      encryptedApiKey: apiKey ? encryptSecret(apiKey) : '',
      config: config || {},
      responseMapping: responseMapping || {},
      rateLimitPerHour: rateLimitPerHour || 30,
      isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
    });

    return res.status(201).json({ success: true, platform: sanitizePlatform(platform) });
  } catch (err) {
    return next(err);
  }
}

export async function updatePlatform(req, res, next) {
  try {
    const platform = await JobPlatform.findOne({
      _id: req.params.id,
      ownerId: req.user._id,
    });

    if (!platform) {
      return next(new AppError('Custom platform not found or read-only system preset.', 404));
    }

    const updatable = [
      'name',
      'providerType',
      'description',
      'baseUrl',
      'authType',
      'config',
      'responseMapping',
      'isEnabled',
      'rateLimitPerHour',
    ];

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        platform[key] = req.body[key];
      }
    }
    if (req.body.apiKey !== undefined) {
      platform.encryptedApiKey = req.body.apiKey ? encryptSecret(req.body.apiKey) : '';
    }

    await platform.save();
    return res.json({ success: true, platform: sanitizePlatform(platform) });
  } catch (err) {
    return next(err);
  }
}

export async function deletePlatform(req, res, next) {
  try {
    const deleted = await JobPlatform.findOneAndDelete({
      _id: req.params.id,
      ownerId: req.user._id,
    });
    if (!deleted) {
      return next(new AppError('Custom platform not found.', 404));
    }
    return res.json({ success: true, message: 'Platform deleted.' });
  } catch (err) {
    return next(err);
  }
}

export async function testPlatformConnection(req, res, next) {
  try {
    const platform = await JobPlatform.findOne({
      _id: req.params.id,
      $or: [{ ownerId: null }, { ownerId: req.user._id }],
    });
    if (!platform) {
      return next(new AppError('Platform not found.', 404));
    }

    const adapter = resolvePlatformAdapter(platform);
    const result = await adapter.testConnection({
      role: req.body?.role || 'software engineer',
      location: req.body?.location || 'remote',
    });

    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}
