import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class RemotiveAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const params = {
      limit: Number(searchParams.limit || 30),
    };
    if (searchParams.role) {
      params.search = searchParams.role;
    }

    const { data } = await axios.get('https://remotive.com/api/remote-jobs', {
      params,
      timeout: 15000,
    });
    const items = Array.isArray(data?.jobs) ? data.jobs : [];

    return items.map((item) =>
      this.normalize({
        externalJobId: item.id,
        title: item.title,
        company: item.company_name,
        location: item.candidate_required_location || 'Remote',
        workMode: 'remote',
        employmentType: item.job_type || 'full-time',
        applyUrl: item.url,
        postedAt: item.publication_date,
        salary: { min: null, max: null, currency: '', rawText: item.salary || '' },
        description: item.description || '',
      })
    );
  }
}
