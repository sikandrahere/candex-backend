import { generateStructuredJson } from './aiRouter.js';

function runAntiHallucinationCheck(masterProfile, tailoredProfile) {
  const warnings = [];
  const masterCompanies = new Set(
    (masterProfile?.experience || []).map((e) => String(e.company || '').toLowerCase().trim())
  );
  const tailoredCompanies = (tailoredProfile?.experience || []).map((e) =>
    String(e.company || '').toLowerCase().trim()
  );

  for (const comp of tailoredCompanies) {
    if (comp && !masterCompanies.has(comp)) {
      warnings.push(`Unknown company detected in tailored experience: "${comp}"`);
    }
  }

  return { passed: warnings.length === 0, warnings };
}

function toBlockNoteBlocks(profile) {
  const blocks = [
    { type: 'heading', props: { level: 1 }, content: profile.fullName || 'Candidate Name' },
    {
      type: 'paragraph',
      content: [profile.headline, profile.email, profile.phone, profile.location]
        .filter(Boolean)
        .join(' | '),
    },
    { type: 'heading', props: { level: 2 }, content: 'Professional Summary' },
    { type: 'paragraph', content: profile.summary || '' },
    { type: 'heading', props: { level: 2 }, content: 'Core Skills' },
    { type: 'paragraph', content: (profile.skills || []).join(', ') },
    { type: 'heading', props: { level: 2 }, content: 'Experience' },
  ];

  for (const exp of profile.experience || []) {
    blocks.push({
      type: 'heading',
      props: { level: 3 },
      content: `${exp.title} — ${exp.company} (${exp.startDate || ''} - ${exp.endDate || 'Present'})`,
    });
    for (const bullet of exp.bullets || []) {
      blocks.push({ type: 'bulletListItem', content: bullet });
    }
  }

  if ((profile.projects || []).length) {
    blocks.push({ type: 'heading', props: { level: 2 }, content: 'Projects' });
    for (const proj of profile.projects) {
      blocks.push({
        type: 'heading',
        props: { level: 3 },
        content: `${proj.name}${proj.techStack?.length ? ` (${proj.techStack.join(', ')})` : ''}`,
      });
      for (const bullet of proj.bullets || []) {
        blocks.push({ type: 'bulletListItem', content: bullet });
      }
    }
  }

  return blocks;
}

function deterministicTailor(masterProfile, job) {
  const jdSkills = new Set(
    [...(job.aiExtracted?.mustHaveSkills || []), ...(job.aiExtracted?.atsKeywords || [])].map((s) =>
      String(s).toLowerCase()
    )
  );

  const sortedSkills = [...(masterProfile.skills || [])].sort((a, b) => {
    const aHit = jdSkills.has(String(a).toLowerCase()) ? 0 : 1;
    const bHit = jdSkills.has(String(b).toLowerCase()) ? 0 : 1;
    return aHit - bHit;
  });

  const tailoredProfile = {
    ...masterProfile,
    headline: `${masterProfile.headline || job.title} | Tailored for ${job.title}`,
    skills: sortedSkills,
  };

  return {
    tailoredProfile,
    diffHighlights: [
      {
        section: 'skills',
        original: (masterProfile.skills || []).slice(0, 6).join(', '),
        tailored: sortedSkills.slice(0, 6).join(', '),
        reason: 'Reordered skills to prioritize JD keywords first for ATS ranking.',
      },
    ],
    coverLetter: `Dear ${job.aiExtracted?.contacts?.hrName || 'Hiring Team'},\n\nI am excited to apply for the ${job.title} role at ${job.company}. With experience in ${sortedSkills.slice(0, 4).join(', ')}, I can contribute immediately to your team.\n\nBest regards,\n${masterProfile.fullName || 'Candidate'}`,
    recruiterOutreachMsg: `Hi ${job.aiExtracted?.contacts?.hrName || 'there'}, I saw the ${job.title} opening at ${job.company}. My background in ${sortedSkills.slice(0, 3).join(', ')} aligns closely with the role—would love to connect!`,
  };
}

export async function tailorResumeForJob({ masterResume, job, user }) {
  const masterProfile = masterResume.parsedProfile?.toObject
    ? masterResume.parsedProfile.toObject()
    : masterResume.parsedProfile || {};

  const aiRes = await generateStructuredJson({
    user,
    systemPrompt:
      'You are an ethical ATS Resume Architect. STRICT RULE: NEVER invent companies, job titles, employment dates, degrees, or unverified skills. Only reorder, clarify, and rephrase existing experience bullets from the candidate MasterProfile to highlight alignment with the TargetJob. Return valid JSON only.',
    userPrompt: JSON.stringify({
      targetJob: {
        title: job.title,
        company: job.company,
        location: job.location,
        mustHaveSkills: job.aiExtracted?.mustHaveSkills || [],
        atsKeywords: job.aiExtracted?.atsKeywords || [],
        responsibilities: job.aiExtracted?.responsibilities || [],
        hrName: job.aiExtracted?.contacts?.hrName || '',
      },
      masterProfile,
      expectedSchema: {
        tailoredProfile: 'same shape as masterProfile (keep exact company names & dates)',
        diffHighlights: [{ section: 'string', original: 'string', tailored: 'string', reason: 'string' }],
        coverLetter: 'string',
        recruiterOutreachMsg: 'string (under 300 chars)',
      },
    }),
  });

  const result =
    aiRes.ok && aiRes.data?.tailoredProfile
      ? aiRes.data
      : deterministicTailor(masterProfile, job);

  const guardrailCheck = runAntiHallucinationCheck(masterProfile, result.tailoredProfile);
  if (!guardrailCheck.passed) {
    result.tailoredProfile.experience = masterProfile.experience || [];
  }

  return {
    tailoredProfile: result.tailoredProfile,
    editorBlocks: toBlockNoteBlocks(result.tailoredProfile),
    diffHighlights: Array.isArray(result.diffHighlights) ? result.diffHighlights : [],
    guardrailCheck,
    coverLetter: String(result.coverLetter || ''),
    recruiterOutreachMsg: String(result.recruiterOutreachMsg || ''),
  };
}
