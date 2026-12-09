import axios from 'axios';
import UserJobMatch from '../../models/UserJobMatch.js';
import JobPosting from '../../models/JobPosting.js';
import MasterResume from '../../models/MasterResume.js';
import AppError from '../../utils/AppError.js';
import { createFingerprintHash, inferWorkMode, stripHtml } from '../../services/platforms/baseAdapter.js';
import { extractJobDetails } from '../../services/ai/jdExtractor.js';
import { scoreJobForUser } from '../../services/ai/jobMatcher.js';

export async function listJobMatches(req, res, next) {
  try {
    const {
      status,
      minScore = 0,
      search = '',
      workMode,
      page = 1,
      limit = 20,
    } = req.query;

    const filter = {
      userId: req.user._id,
      matchScore: { $gte: Number(minScore) },
    };
    if (status && status !== 'all') {
      filter.trackerStatus = status;
    }

    const skip = (Math.max(1, Number(page)) - 1) * Math.min(50, Number(limit));
    let matches = await UserJobMatch.find(filter)
      .populate({
        path: 'jobId',
        select: '-__v',
      })
      .populate('tailoredResumeId', 'pdfUrl templateId createdAt')
      .sort({ matchScore: -1, createdAt: -1 })
      .skip(skip)
      .limit(Math.min(50, Number(limit)));

    if (search) {
      const q = String(search).toLowerCase();
      matches = matches.filter((m) => {
        const j = m.jobId;
        if (!j) return false;
        return (
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.location.toLowerCase().includes(q)
        );
      });
    }

    if (workMode && workMode !== 'all') {
      matches = matches.filter((m) => m.jobId?.workMode === workMode);
    }

    const total = await UserJobMatch.countDocuments(filter);

    return res.json({
      success: true,
      page: Number(page),
      total,
      matches,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getJobMatchById(req, res, next) {
  try {
    const match = await UserJobMatch.findOne({
      _id: req.params.matchId,
      userId: req.user._id,
    })
      .populate('jobId')
      .populate('tailoredResumeId')
      .populate('masterResumeId', 'label parsedProfile');

    if (!match) {
      return next(new AppError('Job match not found.', 404));
    }

    return res.json({ success: true, match });
  } catch (err) {
    return next(err);
  }
}

export async function importManualJob(req, res, next) {
  try {
    let { title, company, location, applyUrl, rawDescription, sourceName } = req.body;

    if (!rawDescription && applyUrl) {
      try {
        const resp = await axios.get(applyUrl, {
          timeout: 12000,
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        rawDescription = stripHtml(resp.data).slice(0, 12000);
      } catch {
        return next(
          new AppError(
            'Could not fetch that URL automatically (portal may block bots). Please paste the job description text directly.',
            400
          )
        );
      }
    }

    if (!rawDescription || String(rawDescription).trim().length < 30) {
      return next(new AppError('Please paste a job description (at least 30 characters).', 400));
    }

    const cleanTitle = String(title || 'Imported Role').trim();
    const cleanCompany = String(company || 'Target Company').trim();
    const cleanLocation = String(location || 'Remote').trim();
    const fingerprintHash = createFingerprintHash({
      company: cleanCompany,
      title: cleanTitle,
      location: cleanLocation,
    });

    let job = await JobPosting.findOne({ fingerprintHash });
    if (!job) {
      job = await JobPosting.create({
        fingerprintHash,
        sourceName: sourceName || 'manual_import',
        title: cleanTitle,
        company: cleanCompany,
        location: cleanLocation,
        workMode: inferWorkMode(cleanLocation, rawDescription),
        applyUrl: applyUrl || '',
        rawDescription: String(rawDescription).trim(),
      });
    }

    if (!job.aiExtracted?.isProcessed) {
      const extracted = await extractJobDetails(job, req.user);
      job.experienceRange = extracted.experienceRange;
      if (extracted.salary) job.salary = extracted.salary;
      job.aiExtracted = extracted.aiExtracted;
      await job.save();
    }

    const masterResume = await MasterResume.findOne({ userId: req.user._id }).sort({
      isDefault: -1,
      createdAt: -1,
    });

    const scored = await scoreJobForUser({
      job,
      profile: null,
      masterResume,
      user: req.user,
    });

    const match = await UserJobMatch.findOneAndUpdate(
      { userId: req.user._id, jobId: job._id },
      {
        $set: {
          masterResumeId: masterResume?._id || null,
          stage1Score: scored.stage1Score,
          matchScore: scored.matchScore,
          matchedSkills: scored.matchedSkills,
          missingSkills: scored.missingSkills,
          fitSummary: scored.fitSummary,
        },
      },
      { upsert: true, new: true }
    ).populate('jobId');

    return res.status(201).json({ success: true, match });
  } catch (err) {
    return next(err);
  }
}
