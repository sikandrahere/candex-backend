import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class RapidApiJSearchAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    if (!this.apiKey) {
      throw new Error('RapidAPI key is required for JSearch.');
    }
    const query = [searchParams.role || 'Software Developer', searchParams.location || 'India']
      .filter(Boolean)
      .join(' in ');

    const { data } = await axios.get('https://jsearch.p.rapidapi.com/search', {
      params: {
        query,
        page: '1',
        num_pages: '1',
        date_posted: 'week',
      },
      headers: {
        'X-RapidAPI-Key': this.apiKey,
        'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
      },
      timeout: 20000,
    });

    const items = Array.isArray(data?.data) ? data.data : [];
    const limit = Number(searchParams.limit || 20);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: item.job_id,
        title: item.job_title,
        company: item.employer_name,
        location: [item.job_city, item.job_state, item.job_country].filter(Boolean).join(', ') || 'Remote',
        workMode: item.job_is_remote ? 'remote' : undefined,
        employmentType: item.job_employment_type || 'full-time',
        applyUrl: item.job_apply_link,
        postedAt: item.job_posted_at_datetime_utc || new Date(),
        salary: {
          min: item.job_min_salary || null,
          max: item.job_max_salary || null,
          currency: item.job_salary_currency || '',
          rawText:
            item.job_min_salary || item.job_max_salary
              ? `${item.job_min_salary || ''}-${item.job_max_salary || ''} ${item.job_salary_currency || ''}`
              : '',
        },
        description: item.job_description || '',
      })
    );
  }
}
