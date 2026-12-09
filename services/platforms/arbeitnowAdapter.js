import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class ArbeitnowAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const { data } = await axios.get('https://www.arbeitnow.com/api/job-board-api', {
      timeout: 15000,
    });
    const items = Array.isArray(data?.data) ? data.data : [];
    const limit = Number(searchParams.limit || 35);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.slug,
        title: item.title,
        company: item.company_name,
        location: item.location || (item.remote ? 'Remote' : 'Onsite'),
        workMode: item.remote ? 'remote' : undefined,
        applyUrl: item.url,
        postedAt: item.created_at ? new Date(item.created_at * 1000) : new Date(),
        description: item.description || '',
      })
    );
  }
}
