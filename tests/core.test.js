import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSecret, decryptSecret, maskSecret } from '../services/crypto/keyVault.js';
import { createFingerprintHash, inferWorkMode } from '../services/platforms/baseAdapter.js';
import { extractContactsByRegex } from '../services/ai/jdExtractor.js';
import { computeStage1Match } from '../services/ai/jobMatcher.js';
import { evaluateQuotaState } from '../services/ai/aiRouter.js';
import { renderResumePdfBuffer } from '../services/resume/pdfGenerator.js';
import { renderResumeDocxBuffer } from '../services/resume/docxGenerator.js';
import { computeAtsScore } from '../services/resume/atsScorer.js';
import {
  buildJobMatchAlertEmail,
  buildPasswordResetEmail,
} from '../services/notifications/emailTemplates.js';

test('AES-256-GCM keyVault encrypts, decrypts, and masks secrets', () => {
  const original = 'sk-test-1234567890abcdef';
  const encrypted = encryptSecret(original);
  assert.notEqual(encrypted, original);
  assert.equal(decryptSecret(encrypted), original);
  assert.equal(decryptSecret('bad:cipher:payload'), '');
  assert.equal(maskSecret(original), 'sk-t...cdef');
});

test('Fingerprint hash normalizes case and punctuation for deduplication', () => {
  const h1 = createFingerprintHash({
    company: 'Acme Corp.',
    title: 'Senior Node.js Engineer',
    location: 'Bengaluru, India',
  });
  const h2 = createFingerprintHash({
    company: 'acme corp',
    title: 'senior node js engineer',
    location: 'bengaluru india',
  });
  assert.equal(h1, h2);
  assert.equal(inferWorkMode('Remote - India', ''), 'remote');
});

test('Regex contact extractor finds emails and LinkedIn URLs', () => {
  const res = extractContactsByRegex(
    'Send resume to hr@acme.io or connect at https://www.linkedin.com/in/jane-doe-hr'
  );
  assert.deepEqual(res.emails, ['hr@acme.io']);
  assert.ok(res.linkedinUrls[0].includes('linkedin.com/in/jane-doe-hr'));
});

test('Stage-1 matcher scores matching role and skills accurately', () => {
  const result = computeStage1Match({
    job: {
      title: 'Senior Full Stack Engineer (Next.js / Node.js)',
      location: 'Remote',
      workMode: 'remote',
      rawDescription: 'Looking for TypeScript, Next.js, Node.js, MongoDB, Redis experience.',
      aiExtracted: { mustHaveSkills: ['typescript', 'next.js', 'node.js', 'mongodb'] },
    },
    profile: {
      roles: ['Full Stack Engineer'],
      locations: ['Remote'],
      skillsInclude: ['next.js', 'node.js'],
      skillsExclude: ['php'],
    },
    masterResume: {
      parsedProfile: { skills: ['TypeScript', 'Next.js', 'Node.js', 'MongoDB', 'Redis'] },
    },
  });
  assert.equal(result.pass, true);
  assert.ok(result.stage1Score >= 85);
});

test('Lightweight PDFKit generator outputs valid PDF buffer', async () => {
  const buf = await renderResumePdfBuffer(
    {
      fullName: 'Aarav Sharma',
      headline: 'Full Stack Developer',
      email: 'aarav@example.com',
      skills: ['Next.js', 'Node.js', 'MongoDB'],
      summary: 'Built scalable SaaS products.',
      experience: [
        {
          company: 'TechCo',
          title: 'Software Engineer',
          startDate: '2022',
          endDate: 'Present',
          bullets: ['Designed GraphQL & Express APIs serving 100k+ users.'],
        },
      ],
    },
    'ats_classic'
  );
  assert.ok(Buffer.isBuffer(buf));
  assert.equal(buf.subarray(0, 4).toString('utf8'), '%PDF');
});

test('Quota evaluator tracks limits and resets after 24 hours', () => {
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const ok = evaluateQuotaState({ dailyAiCallsLimit: 50, dailyAiCallsUsed: 10, resetAt: future });
  assert.equal(ok.allowed, true);
  assert.equal(ok.remaining, 40);

  const blocked = evaluateQuotaState({ dailyAiCallsLimit: 50, dailyAiCallsUsed: 50, resetAt: future });
  assert.equal(blocked.allowed, false);

  const past = new Date(Date.now() - 60 * 1000);
  const reset = evaluateQuotaState({ dailyAiCallsLimit: 50, dailyAiCallsUsed: 50, resetAt: past });
  assert.equal(reset.needsReset, true);
  assert.equal(reset.allowed, true);
});

test('Stage-1 matcher rejects mismatched workMode, experience, or salary', () => {
  const baseJob = {
    title: 'Node.js Developer',
    location: 'Bangalore',
    workMode: 'onsite',
    experienceRange: { minYears: 8, maxYears: 12 },
    salary: { min: 400000, max: 600000, currency: 'INR' },
    rawDescription: 'Node.js MongoDB',
    aiExtracted: { mustHaveSkills: ['node.js'] },
  };

  const modeReject = computeStage1Match({
    job: baseJob,
    profile: { workModes: ['remote'] },
    masterResume: null,
  });
  assert.equal(modeReject.pass, false);

  const expReject = computeStage1Match({
    job: baseJob,
    profile: { workModes: ['onsite'], experience: { minYears: 1, maxYears: 3 } },
    masterResume: null,
  });
  assert.equal(expReject.pass, false);

  const salaryReject = computeStage1Match({
    job: { ...baseJob, experienceRange: { minYears: 2, maxYears: 4 } },
    profile: {
      workModes: ['onsite'],
      experience: { minYears: 1, maxYears: 4 },
      salaryMin: { amount: 1200000, currency: 'INR' },
    },
    masterResume: null,
  });
  assert.equal(salaryReject.pass, false);
});

test('DOCX generator and ATS scorer work cleanly', async () => {
  const profile = {
    fullName: 'Aarav Sharma',
    email: 'aarav@example.com',
    summary: 'Senior Full Stack Engineer building high-throughput Next.js and Node.js systems.',
    skills: ['TypeScript', 'Next.js', 'Node.js', 'MongoDB', 'Redis'],
    experience: [
      {
        company: 'TechCo',
        title: 'Senior Engineer',
        startDate: '2022',
        endDate: 'Present',
        bullets: ['Reduced API latency by 45% across 1M+ daily requests.'],
      },
    ],
  };

  const docxBuf = await renderResumeDocxBuffer(profile);
  assert.ok(Buffer.isBuffer(docxBuf));
  assert.equal(docxBuf.subarray(0, 2).toString('utf8'), 'PK');

  const ats = computeAtsScore(profile, {
    aiExtracted: { mustHaveSkills: ['TypeScript', 'Node.js', 'Redis'], atsKeywords: ['GraphQL'] },
  });
  assert.ok(ats.score >= 70);
  assert.ok(ats.coveredKeywords.includes('typescript'));
  assert.ok(ats.missingKeywords.includes('graphql'));
});

test('Branded Candex email templates render responsive HTML with escaped fields', () => {
  const resetHtml = buildPasswordResetEmail({
    name: 'CKNDR <Admin>',
    resetUrl: 'https://candex.app/reset-password?token=abc',
  });
  assert.ok(resetHtml.includes('Candex'));
  assert.ok(resetHtml.includes('Reset Password'));
  assert.ok(resetHtml.includes('CKNDR &lt;Admin&gt;'));

  const alertHtml = buildJobMatchAlertEmail({
    userName: 'CKNDR',
    matchScore: 92,
    title: 'Senior Full Stack Engineer',
    company: 'Acme Cloud',
    location: 'Remote',
    matchedSkills: ['Next.js', 'Node.js'],
    missingSkills: ['Kubernetes'],
    applyUrl: 'https://acme.example.com/jobs/1',
  });
  assert.ok(alertHtml.includes('92% Match'));
  assert.ok(alertHtml.includes('Senior Full Stack Engineer'));
  assert.ok(alertHtml.includes('Direct Apply Link'));
});
