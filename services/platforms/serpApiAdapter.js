import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class SerpApiAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    if (!this.apiKey) {
      throw new Error('SerpAPI key is required.');
    }
    const query = [searchParams.role || 'Software Engineer', searchParams.location || 'India']
      .filter(Boolean)
      .join(' in ');

    const { data } = await axios.get('https://serpapi.com/search.json', {
      params: {
        engine: 'google_jobs',
        q: query,
        api_key: this.apiKey,
        hl: 'en',
      },
      timeout: 20000,
    });

    const items = Array.isArray(data?.jobs_results) ? data.jobs_results : [];
    const limit = Number(searchParams.limit || 20);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.job_id,
        title: item.title,
        company: item.company_name,
        location: item.location || 'Remote',
        applyUrl: item.apply_options?.[0]?.link || item.share_link || '',
        postedAt: new Date(),
        salary: {
          min: null,
          max: null,
          currency: '',
          rawText: item.detected_extensions?.salary || '',
        },
        description: item.description || '',
      })
    );
  }
}
