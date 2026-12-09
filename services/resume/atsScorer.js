export function computeAtsScore(profile = {}, job = {}) {
  const resumeText = JSON.stringify(profile).toLowerCase();
  const keywords = [
    ...(job.aiExtracted?.mustHaveSkills || []),
    ...(job.aiExtracted?.atsKeywords || []),
  ]
    .map((k) => String(k).trim())
    .filter(Boolean);

  const uniqueKeywords = [...new Set(keywords.map((k) => k.toLowerCase()))];
  const coveredKeywords = [];
  const missingKeywords = [];

  for (const kw of uniqueKeywords) {
    if (resumeText.includes(kw)) {
      coveredKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const keywordScore = uniqueKeywords.length
    ? Math.round((coveredKeywords.length / uniqueKeywords.length) * 70)
    : 55;

  const tips = [];
  let structureScore = 0;

  if (profile.summary && profile.summary.length >= 60) structureScore += 8;
  else tips.push('Add a 2-3 sentence targeted Professional Summary.');

  if ((profile.skills || []).length >= 5) structureScore += 8;
  else tips.push('Include at least 5 relevant technical skills.');

  const hasMetrics = (profile.experience || []).some((e) =>
    (e.bullets || []).some((b) => /\d+%|\d+x|\$\d+|\d+\+/.test(b))
  );
  if (hasMetrics) structureScore += 8;
  else tips.push('Add measurable impact numbers (%, x, latency, revenue) in experience bullets.');

  if (profile.email && profile.fullName) structureScore += 6;
  else tips.push('Ensure Full Name and Email are clearly present.');

  const totalScore = Math.min(100, keywordScore + structureScore);

  return {
    score: totalScore,
    coveredKeywords,
    missingKeywords,
    tips,
  };
}
