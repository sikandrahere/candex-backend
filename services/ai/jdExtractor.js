import { generateStructuredJson } from './aiRouter.js';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4}/g;
const LINKEDIN_REGEX = /https?:\/\/(?:www\.)?linkedin\.com\/(?:in|company)\/[a-zA-Z0-9_-]+/gi;

const COMMON_SKILLS = [
  'javascript', 'typescript', 'react', 'next.js', 'nextjs', 'node.js', 'nodejs',
  'express', 'graphql', 'apollo', 'mongodb', 'mongoose', 'postgresql', 'postgres',
  'redis', 'bullmq', 'docker', 'kubernetes', 'aws', 's3', 'tailwind', 'mantine',
  'python', 'django', 'fastapi', 'java', 'spring', 'go', 'rust', 'sql', 'git',
  'ci/cd', 'socket.io', 'rest', 'microservices', 'ai', 'llm', 'openai', 'gemini',
];

export function extractContactsByRegex(text = '') {
  const emails = [...new Set(String(text).match(EMAIL_REGEX) || [])].slice(0, 5);
  const phones = [...new Set(String(text).match(PHONE_REGEX) || [])]
    .filter((p) => p.replace(/\D/g, '').length >= 10)
    .slice(0, 3);
  const linkedinUrls = [...new Set(String(text).match(LINKEDIN_REGEX) || [])].slice(0, 5);
  return { hrName: '', emails, phones, linkedinUrls };
}

export function extractKeywordsHeuristic(text = '') {
  const lower = String(text).toLowerCase();
  const skills = COMMON_SKILLS.filter((skill) => lower.includes(skill));
  const expMatch = lower.match(/(\d+)\s*(?:\+|to|-)\s*(\d+)?\s*(?:years?|yrs?)/i);
  const minYears = expMatch ? Number(expMatch[1]) : null;
  const maxYears = expMatch && expMatch[2] ? Number(expMatch[2]) : minYears;

  return {
    skills: [...new Set(skills)],
    experienceRange: { minYears, maxYears },
  };
}

export async function extractJobDetails(job, user = null) {
  const regexContacts = extractContactsByRegex(job.rawDescription);
  const heuristic = extractKeywordsHeuristic(job.rawDescription);

  const aiRes = await generateStructuredJson({
    user,
    systemPrompt:
      'Extract structured job requirements accurately from the job description. Return valid JSON only.',
    userPrompt: JSON.stringify({
      task: 'Extract JD details',
      title: job.title,
      company: job.company,
      location: job.location,
      description: String(job.rawDescription || '').slice(0, 8000),
      expectedSchema: {
        roleCategory: 'string',
        minYearsExperience: 'number|null',
        maxYearsExperience: 'number|null',
        mustHaveSkills: ['string'],
        niceToHaveSkills: ['string'],
        responsibilities: ['string (max 6)'],
        atsKeywords: ['string'],
        salaryRaw: 'string',
        hrName: 'string',
        emails: ['string'],
      },
    }),
  });

  if (!aiRes.ok || !aiRes.data) {
    return {
      experienceRange: heuristic.experienceRange,
      aiExtracted: {
        isProcessed: true,
        roleCategory: job.title,
        mustHaveSkills: heuristic.skills,
        niceToHaveSkills: [],
        responsibilities: [],
        atsKeywords: heuristic.skills,
        contacts: regexContacts,
      },
    };
  }

  const d = aiRes.data;
  const mergedEmails = [...new Set([...(regexContacts.emails || []), ...(d.emails || [])])];

  return {
    experienceRange: {
      minYears: d.minYearsExperience ?? heuristic.experienceRange.minYears,
      maxYears: d.maxYearsExperience ?? heuristic.experienceRange.maxYears,
    },
    ...(d.salaryRaw && !job.salary?.rawText
      ? { salary: { ...job.salary, rawText: String(d.salaryRaw) } }
      : {}),
    aiExtracted: {
      isProcessed: true,
      roleCategory: String(d.roleCategory || job.title),
      mustHaveSkills: Array.isArray(d.mustHaveSkills) ? d.mustHaveSkills : heuristic.skills,
      niceToHaveSkills: Array.isArray(d.niceToHaveSkills) ? d.niceToHaveSkills : [],
      responsibilities: Array.isArray(d.responsibilities) ? d.responsibilities.slice(0, 6) : [],
      atsKeywords: Array.isArray(d.atsKeywords) ? d.atsKeywords : heuristic.skills,
      contacts: {
        hrName: String(d.hrName || ''),
        emails: mergedEmails,
        phones: regexContacts.phones,
        linkedinUrls: regexContacts.linkedinUrls,
      },
    },
  };
}
