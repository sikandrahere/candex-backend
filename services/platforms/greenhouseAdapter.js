import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class GreenhouseAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const boardToken =
      this.platform.config?.boardToken ||
      this.platform.baseUrl?.split('/').filter(Boolean).pop();

    if (!boardToken) {
      throw new Error('Greenhouse boardToken is required (e.g. "stripe", "razorpay").');
    }

    const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardToken)}/jobs?content=true`;
    const { data } = await axios.get(url, { timeout: 15000 });
    const items = Array.isArray(data?.jobs) ? data.jobs : [];
    const limit = Number(searchParams.limit || 40);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.title,
        company: boardToken,
        location: item.location?.name || 'Remote',
        applyUrl: item.absolute_url,
        postedAt: item.updated_at,
        description: item.content || '',
      })
    );
  }
}
