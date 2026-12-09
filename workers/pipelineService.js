import JobPlatform from '../models/JobPlatform.js';
import SearchProfile from '../models/SearchProfile.js';
import JobPosting from '../models/JobPosting.js';
import UserJobMatch from '../models/UserJobMatch.js';
import MasterResume from '../models/MasterResume.js';
import TailoredResume from '../models/TailoredResume.js';
import User from '../models/User.js';
import { resolvePlatformAdapter } from '../services/platforms/adapterRegistry.js';
import { extractJobDetails } from '../services/ai/jdExtractor.js';
import { scoreJobForUser } from '../services/ai/jobMatcher.js';
import { tailorResumeForJob } from '../services/ai/resumeTailor.js';
import { renderResumePdfBuffer } from '../services/resume/pdfGenerator.js';
import { computeAtsScore } from '../services/resume/atsScorer.js';
import { uploadBuffer } from '../config/storage.js';
import { emitUserEvent, notifyHighMatch } from '../services/notifications/alertService.js';
import logger from '../logger/winston.js';

export async function generateTailoredResumeAsset({
  user,
  job,
  masterResume,
  templateId = 'ats_classic',
}) {
  const tailored = await tailorResumeForJob({ masterResume, job, user });
  const atsAnalysis = computeAtsScore(tailored.tailoredProfile, job);
  const pdfBuffer = await renderResumePdfBuffer(tailored.tailoredProfile, templateId);
  const fileKey = `resumes/${user._id}/${job._id}-${Date.now()}.pdf`;
  const uploaded = await uploadBuffer({
    buffer: pdfBuffer,
    key: fileKey,
    contentType: 'application/pdf',
  });

  const doc = await TailoredResume.create({
    userId: user._id,
    jobId: job._id,
    masterResumeId: masterResume._id,
    templateId,
    tailoredProfile: tailored.tailoredProfile,
    editorBlocks: tailored.editorBlocks,
    diffHighlights: tailored.diffHighlights,
    guardrailCheck: tailored.guardrailCheck,
    atsAnalysis,
    coverLetter: tailored.coverLetter,
    recruiterOutreachMsg: tailored.recruiterOutreachMsg,
    storageDriver: uploaded.driver,
    pdfStorageKey: uploaded.key,
    pdfUrl: uploaded.url,
  });

  await UserJobMatch.updateOne(
    { userId: user._id, jobId: job._id },
    {
      $set: {
        tailoredResumeId: doc._id,
        trackerStatus: 'tailored',
      },
    }
  );

  emitUserEvent(user._id, 'resume:ready', {
    tailoredResumeId: String(doc._id),
    jobId: String(job._id),
    pdfUrl: doc.pdfUrl,
  });

  return doc;
}

export async function ingestAndMatchJob({ normalizedJob, profileIds = [], userHint = null }) {
  let job = await JobPosting.findOne({ fingerprintHash: normalizedJob.fingerprintHash });
  if (!job) {
    job = await JobPosting.create(normalizedJob);
  }

  if (!job.aiExtracted?.isProcessed) {
    const extracted = await extractJobDetails(job, userHint);
    job.experienceRange = extracted.experienceRange;
    if (extracted.salary) job.salary = extracted.salary;
    job.aiExtracted = extracted.aiExtracted;
    await job.save();
  }

  const profileQuery = profileIds.length
    ? { _id: { $in: profileIds }, isActive: true }
    : { isActive: true };
  const profiles = await SearchProfile.find(profileQuery);

  const matches = [];
  for (const profile of profiles) {
    const user = await User.findById(profile.userId);
    if (!user) continue;

    const masterResume = profile.masterResumeId
      ? await MasterResume.findById(profile.masterResumeId)
      : await MasterResume.findOne({ userId: user._id, isDefault: true });

    const scored = await scoreJobForUser({ job, profile, masterResume, user });
    if (!scored.pass && scored.matchScore < 45) continue;

    const match = await UserJobMatch.findOneAndUpdate(
      { userId: user._id, jobId: job._id },
      {
        $set: {
          searchProfileId: profile._id,
          masterResumeId: masterResume?._id || null,
          stage1Score: scored.stage1Score,
          matchScore: scored.matchScore,
          matchedSkills: scored.matchedSkills,
          missingSkills: scored.missingSkills,
          fitSummary: scored.fitSummary,
        },
      },
      { upsert: true, new: true }
    );

    matches.push(match);
    await notifyHighMatch({ user, job, match });

    if (
      masterResume &&
      profile.autoTailorMinScore > 0 &&
      match.matchScore >= profile.autoTailorMinScore &&
      !match.tailoredResumeId
    ) {
      await generateTailoredResumeAsset({ user, job, masterResume }).catch((err) =>
        logger.warn('Auto-tailor failed', { message: err.message })
      );
    }
  }

  return { job, matchesCount: matches.length };
}

const QUERY_BASED_PROVIDERS = new Set([
  'remotive',
  'adzuna',
  'apify',
  'serpapi',
  'jsearch',
  'remoteok',
  'hackernews',
  'custom_http',
]);

function buildQueryCombinations(profile, providerType) {
  if (!QUERY_BASED_PROVIDERS.has(providerType)) {
    return [{ role: profile.roles?.[0] || '', location: profile.locations?.[0] || '' }];
  }
  const roles = (profile.roles?.length ? profile.roles : ['']).slice(0, 3);
  const locations = (profile.locations?.length ? profile.locations : ['']).slice(0, 2);
  const combos = [];
  for (const role of roles) {
    for (const location of locations) {
      combos.push({ role, location });
    }
  }
  return combos.slice(0, 6);
}

export async function runSearchProfilePipeline(profileId) {
  const profile = await SearchProfile.findById(profileId);
  if (!profile) throw new Error('SearchProfile not found');

  const user = await User.findById(profile.userId);
  const platformFilter = profile.platformIds?.length
    ? { _id: { $in: profile.platformIds }, isEnabled: true }
    : { $or: [{ ownerId: null }, { ownerId: profile.userId }], isEnabled: true };

  const platforms = await JobPlatform.find(platformFilter);
  let totalFetched = 0;
  let totalMatched = 0;
  const seenFingerprints = new Set();

  emitUserEvent(profile.userId, 'scrape:progress', {
    profileId: String(profile._id),
    status: 'started',
    platformsCount: platforms.length,
  });

  for (const platform of platforms) {
    try {
      const adapter = resolvePlatformAdapter(platform);
      const queries = buildQueryCombinations(profile, platform.providerType);
      const fetchedForPlatform = [];

      for (const q of queries) {
        const batch = await adapter.fetchJobs({
          role: q.role,
          location: q.location,
          limit: 20,
        });
        for (const item of batch) {
          if (!seenFingerprints.has(item.fingerprintHash)) {
            seenFingerprints.add(item.fingerprintHash);
            fetchedForPlatform.push(item);
          }
        }
      }

      platform.lastRunAt = new Date();
      platform.lastStatus = 'ok';
      platform.lastError = '';
      await platform.save();

      totalFetched += fetchedForPlatform.length;
      for (const normalizedJob of fetchedForPlatform) {
        const res = await ingestAndMatchJob({
          normalizedJob,
          profileIds: [profile._id],
          userHint: user,
        });
        totalMatched += res.matchesCount;
      }
    } catch (err) {
      platform.lastRunAt = new Date();
      platform.lastStatus = 'error';
      platform.lastError = err.message;
      await platform.save();
      logger.warn('Platform scrape failed', { platform: platform.slug, message: err.message });
    }
  }

  profile.lastTriggeredAt = new Date();
  await profile.save();

  emitUserEvent(profile.userId, 'scrape:progress', {
    profileId: String(profile._id),
    status: 'completed',
    totalFetched,
    totalMatched,
  });

  return { totalFetched, totalMatched };
}
