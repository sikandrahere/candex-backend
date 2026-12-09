import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class AshbyAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const boardName =
      this.platform.config?.boardToken ||
      this.platform.baseUrl?.split('/').filter(Boolean).pop();

    if (!boardName) {
      throw new Error('Ashby boardToken is required.');
    }

    const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(boardName)}`;
    const { data } = await axios.get(url, { timeout: 15000 });
    const items = Array.isArray(data?.jobs) ? data.jobs : [];
    const limit = Number(searchParams.limit || 40);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.title,
        company: boardName,
        location: item.location || (item.isRemote ? 'Remote' : 'Onsite'),
        workMode: item.isRemote ? 'remote' : undefined,
        employmentType: item.employmentType || 'full-time',
        applyUrl: item.jobUrl || item.applyUrl,
        postedAt: item.publishedAt,
        description: item.descriptionPlain || item.descriptionHtml || '',
      })
    );
  }
}
