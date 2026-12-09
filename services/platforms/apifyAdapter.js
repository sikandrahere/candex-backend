import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class ApifyAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    if (!this.apiKey) {
      throw new Error('Apify API token is required (supports Apify free monthly credits).');
    }
    const actorId = this.platform.config?.actorId || 'curious_coder~linkedin-jobs-scraper';
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
      actorId
    )}/run-sync-get-dataset-items`;

    const inputPayload = {
      title: searchParams.role || 'Software Engineer',
      location: searchParams.location || 'India',
      rows: Number(searchParams.limit || 20),
    };

    const { data } = await axios.post(endpoint, inputPayload, {
      params: { token: this.apiKey },
      timeout: 45000,
    });

    const items = Array.isArray(data) ? data : [];
    return items.map((item) =>
      this.normalize({
        externalJobId: item.id || item.jobId,
        title: item.title || item.jobTitle,
        company: item.companyName || item.company,
        location: item.location,
        applyUrl: item.applyUrl || item.link || item.jobUrl,
        postedAt: item.postedAt || item.publishedAt,
        salary: { min: null, max: null, currency: '', rawText: item.salary || '' },
        description: item.descriptionText || item.description || '',
      })
    );
  }
}
