import axios from 'axios';
import BasePlatformAdapter from './baseAdapter.js';

export default class HackerNewsAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    const query = searchParams.role || 'hiring';
    const { data } = await axios.get('https://hn.algolia.com/api/v1/search_by_date', {
      params: {
        tags: 'job',
        query,
        hitsPerPage: Number(searchParams.limit || 25),
      },
      timeout: 15000,
    });

    const items = Array.isArray(data?.hits) ? data.hits : [];
    return items.map((item) => {
      const titleStr = String(item.title || 'Startup Role');
      const parts = titleStr.split(/\bis hiring\b/i);
      const company = parts[0]?.trim() || 'YC Startup';
      const title = parts[1]?.trim() || titleStr;
      return this.normalize({
        externalJobId: item.objectID,
        title,
        company,
        location: 'Remote / Global',
        applyUrl: item.url || `https://news.ycombinator.com/item?id=${item.objectID}`,
        postedAt: item.created_at || new Date(),
        description: item.story_text || titleStr,
      });
    });
  }
}
