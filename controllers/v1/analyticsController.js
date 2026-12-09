import UserJobMatch from '../../models/UserJobMatch.js';
import TailoredResume from '../../models/TailoredResume.js';

export async function getAnalyticsOverview(req, res, next) {
  try {
    const userId = req.user._id;
    const matches = await UserJobMatch.find({ userId })
      .populate('tailoredResumeId', 'templateId')
      .lean();

    const statusCounts = {};
    const missingSkillFreq = {};
    const templateBreakdown = {};
    let scoreSum = 0;

    for (const m of matches) {
      statusCounts[m.trackerStatus] = (statusCounts[m.trackerStatus] || 0) + 1;
      scoreSum += Number(m.matchScore || 0);

      for (const skill of m.missingSkills || []) {
        const key = String(skill).toLowerCase().trim();
        if (key) missingSkillFreq[key] = (missingSkillFreq[key] || 0) + 1;
      }

      const tpl = m.tailoredResumeId?.templateId;
      if (tpl) {
        if (!templateBreakdown[tpl]) {
          templateBreakdown[tpl] = { total: 0, interviewsOrOffers: 0 };
        }
        templateBreakdown[tpl].total += 1;
        if (['interview', 'offer'].includes(m.trackerStatus)) {
          templateBreakdown[tpl].interviewsOrOffers += 1;
        }
      }
    }

    const topSkillGaps = Object.entries(missingSkillFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([skill, count]) => ({ skill, count }));

    const tailoredCount = await TailoredResume.countDocuments({ userId });

    return res.json({
      success: true,
      analytics: {
        totalMatches: matches.length,
        averageMatchScore: matches.length ? Math.round(scoreSum / matches.length) : 0,
        tailoredCount,
        statusCounts,
        topSkillGaps,
        templateBreakdown,
      },
    });
  } catch (err) {
    return next(err);
  }
}
