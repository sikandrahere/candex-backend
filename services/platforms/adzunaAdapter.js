import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class AdzunaAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const appId = this.platform.config?.appId;
    const appKey = this.apiKey;
    const country = this.platform.config?.country || 'in';

    if (!appId || !appKey) {
      throw new Error('Adzuna requires config.appId and API key.');
    }

    const url = `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1`;
    const { data } = await axios.get(url, {
      params: {
        app_id: appId,
        app_key: appKey,
        results_per_page: Number(searchParams.limit || 25),
        what: searchParams.role || 'software engineer',
        ...(searchParams.location ? { where: searchParams.location } : {}),
      },
      timeout: 15000,
    });

    const items = Array.isArray(data?.results) ? data.results : [];
    return items.map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.title,
        company: item.company?.display_name || 'Company',
        location: item.location?.display_name || country.toUpperCase(),
        applyUrl: item.redirect_url,
        postedAt: item.created,
        salary: {
          min: item.salary_min || null,
          max: item.salary_max || null,
          currency: country === 'in' ? 'INR' : 'USD',
          rawText:
            item.salary_min || item.salary_max
              ? `${item.salary_min || ''}-${item.salary_max || ''}`
              : '',
        },
        description: item.description || '',
      })
    );
  }
}
