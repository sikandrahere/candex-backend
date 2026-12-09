import crypto from 'crypto';
import * as cheerio from 'cheerio';

export function stripHtml(html) {
  if (!html) return '';
  const $ = cheerio.load(String(html));
  return $.text().replace(/\s+/g, ' ').trim();
}

export function extractByPath(obj, pathStr) {
  if (!obj || !pathStr) return undefined;
  return String(pathStr)
    .split('.')
    .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

export function createFingerprintHash({ company = '', title = '', location = '' }) {
  const norm = [company, title, location]
    .map((s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
    )
    .join('|');
  return crypto.createHash('sha256').update(norm).digest('hex');
}

export function inferWorkMode(location = '', description = '') {
  const text = `${location} ${description}`.toLowerCase();
  if (/\bremote\b|\bwork from home\b|\bwfh\b/.test(text)) return 'remote';
  if (/\bhybrid\b/.test(text)) return 'hybrid';
  if (/\bonsite\b|\bon-site\b|\bin[- ]office\b/.test(text)) return 'onsite';
  return 'unknown';
}

export default class BasePlatformAdapter {
  constructor(platform, decryptedApiKey = '') {
    this.platform = platform;
    this.apiKey = decryptedApiKey;
  }

  async fetchJobs(_searchParams = {}) {
    throw new Error(`fetchJobs() not implemented for ${this.platform?.providerType}`);
  }

  normalize(raw) {
    const title = String(raw.title || 'Untitled Role').trim();
    const company = String(raw.company || 'Unknown Company').trim();
    const location = String(raw.location || 'Remote').trim();
    const rawDescription = stripHtml(raw.description || raw.rawDescription || '');
    return {
      fingerprintHash: createFingerprintHash({ company, title, location }),
      platformId: this.platform?._id || null,
      externalJobId: String(raw.externalJobId || raw.id || ''),
      sourceName: this.platform?.slug || this.platform?.providerType || 'custom',
      title,
      company,
      location,
      workMode: raw.workMode || inferWorkMode(location, rawDescription),
      employmentType: String(raw.employmentType || 'full-time').toLowerCase(),
      applyUrl: String(raw.applyUrl || raw.url || '').trim(),
      postedAt: raw.postedAt ? new Date(raw.postedAt) : new Date(),
      salary: raw.salary || { min: null, max: null, currency: '', rawText: '' },
      rawDescription: rawDescription || `${title} at ${company} (${location})`,
    };
  }

  async testConnection(searchParams = { role: 'software' }) {
    const jobs = await this.fetchJobs({ ...searchParams, limit: 3 });
    return {
      ok: true,
      count: jobs.length,
      sample: jobs.slice(0, 3),
    };
  }
}
