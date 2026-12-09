import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class LeverAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const companySlug =
      this.platform.config?.boardToken ||
      this.platform.baseUrl?.split('/').filter(Boolean).pop();

    if (!companySlug) {
      throw new Error('Lever boardToken / company slug is required.');
    }

    const url = `https://api.lever.co/v0/postings/${encodeURIComponent(companySlug)}?mode=json`;
    const { data } = await axios.get(url, { timeout: 15000 });
    const items = Array.isArray(data) ? data : [];
    const limit = Number(searchParams.limit || 40);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.text,
        company: companySlug,
        location: item.categories?.location || 'Remote',
        employmentType: item.categories?.commitment || 'full-time',
        applyUrl: item.hostedUrl || item.applyUrl,
        postedAt: item.createdAt ? new Date(item.createdAt) : new Date(),
        description: item.descriptionPlain || item.description || '',
      })
    );
  }
}
