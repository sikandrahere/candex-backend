import { generateStructuredJson } from './aiRouter.js';

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9.+#]+/)
    .filter((w) => w.length >= 2);
}

function checkExperienceCompatibility(jobRange, profileRange) {
  if (!profileRange || !jobRange) return { compatible: true, hasRange: false };
  const jMin = jobRange.minYears ?? null;
  const jMax = jobRange.maxYears ?? jMin;
  if (jMin === null && jMax === null) return { compatible: true, hasRange: false };

  const pMin = Number(profileRange.minYears ?? 0);
  const pMax = Number(profileRange.maxYears ?? 50);

  const effectiveJobMin = Number(jMin ?? 0);
  const effectiveJobMax = Number(jMax ?? effectiveJobMin);

  // Allow +/- 1 year tolerance for borderline job postings
  const compatible = effectiveJobMin <= pMax + 1 && effectiveJobMax >= Math.max(0, pMin - 1);
  return { compatible, hasRange: true };
}

function checkSalaryCompatibility(jobSalary, profileSalaryMin) {
  const minWanted = Number(profileSalaryMin?.amount ?? 0);
  if (minWanted <= 0 || !jobSalary) return true;
  const offeredMax = Number(jobSalary.max ?? jobSalary.min ?? 0);
  if (offeredMax <= 0) return true;

  const jobCurr = String(jobSalary.currency || '').toUpperCase();
  const wantedCurr = String(profileSalaryMin?.currency || '').toUpperCase();
  if (jobCurr && wantedCurr && jobCurr !== wantedCurr) return true;

  return offeredMax >= minWanted;
}

export function computeStage1Match({ job, profile, masterResume }) {
  const jobText = `${job.title} ${job.location} ${job.rawDescription}`.toLowerCase();
  const excluded = (profile?.skillsExclude || []).some((s) =>
    jobText.includes(String(s).toLowerCase())
  );
  if (excluded) {
    return {
      pass: false,
      stage1Score: 0,
      matchedSkills: [],
      missingSkills: [],
      rejectionReason: 'Excluded keyword found',
    };
  }

  // Strict Work Mode filter
  const allowedModes = profile?.workModes || [];
  if (
    allowedModes.length &&
    job.workMode &&
    job.workMode !== 'unknown' &&
    !allowedModes.includes(job.workMode)
  ) {
    return {
      pass: false,
      stage1Score: 0,
      matchedSkills: [],
      missingSkills: [],
      rejectionReason: `Work mode "${job.workMode}" excluded`,
    };
  }

  // Strict Experience range filter
  const expCheck = checkExperienceCompatibility(job.experienceRange, profile?.experience);
  if (!expCheck.compatible) {
    return {
      pass: false,
      stage1Score: 0,
      matchedSkills: [],
      missingSkills: [],
      rejectionReason: 'Experience range mismatch',
    };
  }

  // Strict Salary floor filter
  if (!checkSalaryCompatibility(job.salary, profile?.salaryMin)) {
    return {
      pass: false,
      stage1Score: 0,
      matchedSkills: [],
      missingSkills: [],
      rejectionReason: 'Below minimum salary',
    };
  }

  let score = expCheck.hasRange ? 38 : 35;

  // Role match
  const roles = profile?.roles || [];
  if (roles.length) {
    const roleHit = roles.some((r) => job.title.toLowerCase().includes(r.toLowerCase()));
    score += roleHit ? 22 : 0;
  } else {
    score += 15;
  }

  // Location / work mode match
  const locs = profile?.locations || [];
  if (locs.length) {
    const locHit = locs.some(
      (l) =>
        job.location.toLowerCase().includes(l.toLowerCase()) ||
        (l.toLowerCase() === 'remote' && job.workMode === 'remote')
    );
    score += locHit ? 15 : 0;
  } else {
    score += 10;
  }

  // Skills overlap
  const candidateSkills = new Set([
    ...(masterResume?.parsedProfile?.skills || []).map((s) => s.toLowerCase()),
    ...(profile?.skillsInclude || []).map((s) => s.toLowerCase()),
  ]);
  const requiredSkills = [
    ...(job.aiExtracted?.mustHaveSkills || []),
    ...(job.aiExtracted?.atsKeywords || []),
  ].map((s) => String(s).toLowerCase());

  const uniqueReq = [...new Set(requiredSkills)];
  const matched = [];
  const missing = [];

  if (uniqueReq.length) {
    const jobTokens = new Set(tokenize(jobText));
    for (const req of uniqueReq) {
      if (
        candidateSkills.has(req) ||
        [...candidateSkills].some((cs) => req.includes(cs) || cs.includes(req))
      ) {
        matched.push(req);
      } else if (jobTokens.has(req) || jobText.includes(req)) {
        missing.push(req);
      }
    }
    const ratio = matched.length / Math.max(uniqueReq.length, 1);
    score += Math.round(ratio * 25);
  } else {
    score += 15;
  }

  const bounded = Math.min(100, Math.max(0, score));
  return {
    pass: bounded >= 40,
    stage1Score: bounded,
    matchedSkills: [...new Set(matched)].slice(0, 15),
    missingSkills: [...new Set(missing)].slice(0, 12),
  };
}

export async function scoreJobForUser({ job, profile, masterResume, user }) {
  const stage1 = computeStage1Match({ job, profile, masterResume });
  if (!stage1.pass || !masterResume) {
    return {
      ...stage1,
      matchScore: stage1.stage1Score,
      fitSummary: stage1.pass
        ? 'Matched via role, location, and skill overlap.'
        : stage1.rejectionReason || 'Filtered out by search criteria.',
    };
  }

  const aiRes = await generateStructuredJson({
    user,
    systemPrompt:
      'You are an ATS recruiter evaluating candidate-to-job fit. Output strict JSON only.',
    userPrompt: JSON.stringify({
      job: {
        title: job.title,
        company: job.company,
        location: job.location,
        mustHaveSkills: job.aiExtracted?.mustHaveSkills || [],
        experienceRange: job.experienceRange,
        descriptionSnippet: String(job.rawDescription || '').slice(0, 3500),
      },
      candidate: {
        headline: masterResume.parsedProfile?.headline || '',
        totalYearsExperience: masterResume.parsedProfile?.totalYearsExperience || 0,
        skills: masterResume.parsedProfile?.skills || [],
        experienceTitles: (masterResume.parsedProfile?.experience || []).map((e) => e.title),
      },
      expectedSchema: {
        matchScore: 'number 0-100',
        matchedSkills: ['string'],
        missingSkills: ['string'],
        fitSummary: 'string (2 concise sentences)',
      },
    }),
  });

  if (!aiRes.ok || !aiRes.data) {
    return {
      ...stage1,
      matchScore: stage1.stage1Score,
      fitSummary: 'Scored via deterministic skill, role, and location matcher.',
    };
  }

  const d = aiRes.data;
  return {
    pass: true,
    stage1Score: stage1.stage1Score,
    matchScore: Math.min(100, Math.max(0, Number(d.matchScore ?? stage1.stage1Score))),
    matchedSkills: Array.isArray(d.matchedSkills) ? d.matchedSkills : stage1.matchedSkills,
    missingSkills: Array.isArray(d.missingSkills) ? d.missingSkills : stage1.missingSkills,
    fitSummary: String(d.fitSummary || 'Evaluated by AI matcher.'),
  };
}
