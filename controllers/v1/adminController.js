import User from '../../models/User.js';
import JobPosting from '../../models/JobPosting.js';
import UserJobMatch from '../../models/UserJobMatch.js';
import TailoredResume from '../../models/TailoredResume.js';
import MasterResume from '../../models/MasterResume.js';
import SearchProfile from '../../models/SearchProfile.js';
import JobPlatform from '../../models/JobPlatform.js';
import AppError from '../../utils/AppError.js';
import { encryptSecret } from '../../services/crypto/keyVault.js';
import { getQueueStats, retryFailedQueueJobs } from '../../workers/queueManager.js';

function slugify(name) {
  return String(name || 'platform')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function getAdminOverview(_req, res, next) {
  try {
    const [
      usersCount,
      jobsCount,
      matchesCount,
      tailoredCount,
      platformsCount,
      recentUsers,
      globalPlatforms,
      recentJobs,
      queueStats,
    ] = await Promise.all([
      User.countDocuments(),
      JobPosting.countDocuments(),
      UserJobMatch.countDocuments(),
      TailoredResume.countDocuments(),
      JobPlatform.countDocuments(),
      User.find()
        .select('name email role plan isSuspended quota createdAt')
        .sort({ createdAt: -1 })
        .limit(50),
      JobPlatform.find({ ownerId: null }).sort({ createdAt: -1 }),
      JobPosting.find()
        .select('title company location workMode sourceName postedAt aiExtracted.contacts')
        .sort({ createdAt: -1 })
        .limit(30),
      getQueueStats(),
    ]);

    return res.json({
      success: true,
      stats: { usersCount, jobsCount, matchesCount, tailoredCount, platformsCount },
      users: recentUsers,
      globalPlatforms: globalPlatforms.map((p) => {
        const obj = p.toObject();
        return { ...obj, hasApiKey: Boolean(obj.encryptedApiKey), encryptedApiKey: undefined };
      }),
      recentJobs,
      queueStats,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserPlan(req, res, next) {
  try {
    const { plan, dailyAiCallsLimit, role, isSuspended } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return next(new AppError('User not found.', 404));

    const isSelf = String(user._id) === String(req.user._id);
    if (isSelf && (isSuspended === true || (role && role !== 'admin'))) {
      return next(new AppError('You cannot suspend or demote your own admin account.', 400));
    }

    if (plan) user.plan = plan;
    if (role) user.role = role;
    if (isSuspended !== undefined) user.isSuspended = Boolean(isSuspended);
    if (dailyAiCallsLimit !== undefined) {
      user.quota.dailyAiCallsLimit = Number(dailyAiCallsLimit);
    }

    await user.save();
    return res.json({
      success: true,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        plan: user.plan,
        isSuspended: user.isSuspended,
        quota: user.quota,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteUserByAdmin(req, res, next) {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return next(new AppError('You cannot delete your own admin account.', 400));
    }
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) return next(new AppError('User not found.', 404));

    await Promise.all([
      SearchProfile.deleteMany({ userId: req.params.id }),
      UserJobMatch.deleteMany({ userId: req.params.id }),
      MasterResume.deleteMany({ userId: req.params.id }),
      TailoredResume.deleteMany({ userId: req.params.id }),
      JobPlatform.deleteMany({ ownerId: req.params.id }),
    ]);

    return res.json({ success: true, message: 'User and all tenant records deleted.' });
  } catch (err) {
    return next(err);
  }
}

export async function createGlobalPlatform(req, res, next) {
  try {
    const { name, providerType, description, baseUrl, authType, apiKey, config, isEnabled } =
      req.body;
    if (!name || !providerType) {
      return next(new AppError('Platform name and providerType are required.', 400));
    }

    const platform = await JobPlatform.create({
      ownerId: null,
      name: String(name).trim(),
      slug: `${slugify(name)}-${Date.now().toString(36)}`,
      providerType,
      description: description || '',
      baseUrl: baseUrl || '',
      authType: authType || 'none',
      encryptedApiKey: apiKey ? encryptSecret(apiKey) : '',
      config: config || {},
      isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
    });

    return res.status(201).json({ success: true, platform });
  } catch (err) {
    return next(err);
  }
}

export async function updateGlobalPlatform(req, res, next) {
  try {
    const platform = await JobPlatform.findOne({ _id: req.params.id, ownerId: null });
    if (!platform) return next(new AppError('Global platform not found.', 404));

    const updatable = ['name', 'description', 'baseUrl', 'isEnabled', 'config', 'rateLimitPerHour'];
    for (const key of updatable) {
      if (req.body[key] !== undefined) platform[key] = req.body[key];
    }
    if (req.body.apiKey !== undefined) {
      platform.encryptedApiKey = req.body.apiKey ? encryptSecret(req.body.apiKey) : '';
    }

    await platform.save();
    return res.json({ success: true, platform });
  } catch (err) {
    return next(err);
  }
}

export async function deleteGlobalPlatform(req, res, next) {
  try {
    const deleted = await JobPlatform.findOneAndDelete({ _id: req.params.id, ownerId: null });
    if (!deleted) return next(new AppError('Global platform not found.', 404));
    return res.json({ success: true, message: 'Global platform deleted.' });
  } catch (err) {
    return next(err);
  }
}

export async function deleteGlobalJob(req, res, next) {
  try {
    const deleted = await JobPosting.findByIdAndDelete(req.params.id);
    if (!deleted) return next(new AppError('Job posting not found.', 404));
    await UserJobMatch.deleteMany({ jobId: req.params.id });
    return res.json({ success: true, message: 'Job removed from global pool.' });
  } catch (err) {
    return next(err);
  }
}

export async function retryQueueJobs(req, res, next) {
  try {
    const result = await retryFailedQueueJobs(req.params.name);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}
