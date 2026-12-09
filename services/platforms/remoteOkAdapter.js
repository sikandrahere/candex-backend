import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class RemoteOkAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const { data } = await axios.get('https://remoteok.com/api', {
      headers: { 'User-Agent': 'Candex/1.0' },
      timeout: 15000,
    });

    const items = Array.isArray(data) ? data.filter((item) => item?.id && item?.position) : [];
    const roleFilter = String(searchParams.role || '').toLowerCase();
    const filtered = roleFilter
      ? items.filter(
          (i) =>
            String(i.position).toLowerCase().includes(roleFilter) ||
            String(i.description || '').toLowerCase().includes(roleFilter)
        )
      : items;

    const limit = Number(searchParams.limit || 30);
    return filtered.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.position,
        company: item.company,
        location: item.location || 'Remote',
        workMode: 'remote',
        applyUrl: item.apply_url || item.url,
        postedAt: item.date || new Date(),
        salary: {
          min: item.salary_min || null,
          max: item.salary_max || null,
          currency: 'USD',
          rawText:
            item.salary_min || item.salary_max
              ? `$${item.salary_min || ''}-$${item.salary_max || ''}`
              : '',
        },
        description: item.description || '',
      })
    );
  }
}
