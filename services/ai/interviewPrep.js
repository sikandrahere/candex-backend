import { generateStructuredJson } from './aiRouter.js';

export async function generateInterviewPrep({ user, job, masterResume }) {
  const profile = masterResume?.parsedProfile || {};
  const aiRes = await generateStructuredJson({
    user,
    systemPrompt:
      'You are a Senior Technical Interview Coach. Generate practical interview questions and STAR-method sample answers grounded strictly in the candidate profile. Return valid JSON only.',
    userPrompt: JSON.stringify({
      job: {
        title: job.title,
        company: job.company,
        mustHaveSkills: job.aiExtracted?.mustHaveSkills || [],
        responsibilities: job.aiExtracted?.responsibilities || [],
      },
      candidate: {
        headline: profile.headline || '',
        skills: profile.skills || [],
        experience: (profile.experience || []).slice(0, 3),
        projects: (profile.projects || []).slice(0, 3),
      },
      expectedSchema: {
        technicalQuestions: [{ question: 'string', focusArea: 'string', sampleAnswer: 'string' }],
        behavioralQuestions: [{ question: 'string', starTip: 'string' }],
        gapPrepPlan: ['string (max 5 concise items)'],
      },
    }),
  });

  if (aiRes.ok && aiRes.data) {
    return aiRes.data;
  }

  const skills = (job.aiExtracted?.mustHaveSkills || ['System Architecture', 'Problem Solving']).slice(0, 4);
  return {
    technicalQuestions: skills.map((s) => ({
      question: `How have you used ${s} in a production project, and what tradeoffs did you make?`,
      focusArea: s,
      sampleAnswer: `Refer to your recent project experience from ${
        profile.experience?.[0]?.company || 'your portfolio'
      }, explaining the architecture, bottleneck, and measurable result.`,
    })),
    behavioralQuestions: [
      {
        question: `Tell me about a challenging bug or deadline you handled relevant to ${job.title}.`,
        starTip: 'Use STAR: Situation -> Task -> Action you took -> Quantified Result.',
      },
      {
        question: `Why ${job.company}, and how do your core skills fit this team?`,
        starTip: 'Connect their product/stack directly to your strongest past impact.',
      },
    ],
    gapPrepPlan: [
      `Review core concepts of ${skills.join(', ')} and prepare 2 architecture examples.`,
      'Prepare 3 metrics-backed stories from your Master Resume.',
    ],
  };
}
