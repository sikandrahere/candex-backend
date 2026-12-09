import SearchProfile from '../../models/SearchProfile.js';
import AppError from '../../utils/AppError.js';
import { enqueueSearchProfileRun } from '../../workers/queueManager.js';

export async function listProfiles(req, res, next) {
  try {
    const profiles = await SearchProfile.find({ userId: req.user._id })
      .populate('platformIds', 'name providerType isEnabled')
      .populate('masterResumeId', 'label isDefault')
      .sort({ createdAt: -1 });
    return res.json({ success: true, profiles });
  } catch (err) {
    return next(err);
  }
}

export async function createProfile(req, res, next) {
  try {
    const {
      name,
      roles,
      experience,
      locations,
      workModes,
      skillsInclude,
      skillsExclude,
      salaryMin,
      platformIds,
      masterResumeId,
      scheduleCron,
      autoTailorMinScore,
      isActive,
    } = req.body;

    if (!name) {
      return next(new AppError('Search profile name is required.', 400));
    }

    const profile = await SearchProfile.create({
      userId: req.user._id,
      name: String(name).trim(),
      roles: Array.isArray(roles) ? roles : [],
      experience: experience || {},
      locations: Array.isArray(locations) ? locations : ['Remote'],
      workModes: Array.isArray(workModes) ? workModes : ['remote', 'hybrid', 'onsite'],
      skillsInclude: Array.isArray(skillsInclude) ? skillsInclude : [],
      skillsExclude: Array.isArray(skillsExclude) ? skillsExclude : [],
      salaryMin: salaryMin || {},
      platformIds: Array.isArray(platformIds) ? platformIds : [],
      masterResumeId: masterResumeId || null,
      scheduleCron: scheduleCron || '0 */6 * * *',
      autoTailorMinScore: autoTailorMinScore ?? 82,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    return res.status(201).json({ success: true, profile });
  } catch (err) {
    return next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const profile = await SearchProfile.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!profile) {
      return next(new AppError('Search profile not found.', 404));
    }
    return res.json({ success: true, profile });
  } catch (err) {
    return next(err);
  }
}

export async function deleteProfile(req, res, next) {
  try {
    const deleted = await SearchProfile.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return next(new AppError('Search profile not found.', 404));
    }
    return res.json({ success: true, message: 'Search profile deleted.' });
  } catch (err) {
    return next(err);
  }
}

export async function runProfileNow(req, res, next) {
  try {
    const profile = await SearchProfile.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!profile) {
      return next(new AppError('Search profile not found.', 404));
    }
    const queueRes = await enqueueSearchProfileRun(profile._id);
    return res.json({ success: true, ...queueRes });
  } catch (err) {
    return next(err);
  }
}
