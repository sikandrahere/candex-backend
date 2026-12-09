import { createRequire } from 'module';
import mammoth from 'mammoth';
import { generateStructuredJson } from '../ai/aiRouter.js';
import { extractContactsByRegex, extractKeywordsHeuristic } from '../ai/jdExtractor.js';

const require = createRequire(import.meta.url);

export async function extractTextFromBuffer(buffer, mimeType, fileName = '') {
  const lowerName = fileName.toLowerCase();
  if (mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const parsed = await pdfParse(buffer);
    return String(parsed?.text || '').trim();
  }
  const result = await mammoth.extractRawText({ buffer });
  return String(result?.value || '').trim();
}

export async function parseResumeToProfile(rawText, user = null) {
  const contacts = extractContactsByRegex(rawText);
  const heuristic = extractKeywordsHeuristic(rawText);

  const aiRes = await generateStructuredJson({
    user,
    systemPrompt:
      'Parse this resume text into clean structured JSON. Preserve all companies, dates, skills, and bullet points faithfully. Output valid JSON only.',
    userPrompt: JSON.stringify({
      resumeText: String(rawText || '').slice(0, 12000),
      expectedSchema: {
        fullName: 'string',
        email: 'string',
        phone: 'string',
        location: 'string',
        links: ['string'],
        headline: 'string',
        summary: 'string',
        totalYearsExperience: 'number',
        skills: ['string'],
        experience: [
          {
            company: 'string',
            title: 'string',
            location: 'string',
            startDate: 'string',
            endDate: 'string',
            bullets: ['string'],
          },
        ],
        projects: [{ name: 'string', techStack: ['string'], url: 'string', bullets: ['string'] }],
        education: [{ institution: 'string', degree: 'string', year: 'string', score: 'string' }],
        certifications: ['string'],
      },
    }),
  });

  if (aiRes.ok && aiRes.data) {
    return aiRes.data;
  }

  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    fullName: lines[0] || 'Candidate',
    email: contacts.emails[0] || '',
    phone: contacts.phones[0] || '',
    location: '',
    links: contacts.linkedinUrls || [],
    headline: lines[1] || 'Software Professional',
    summary: lines.slice(2, 6).join(' '),
    totalYearsExperience: heuristic.experienceRange.minYears || 0,
    skills: heuristic.skills,
    experience: [],
    projects: [],
    education: [],
    certifications: [],
  };
}
