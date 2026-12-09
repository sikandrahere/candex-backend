import Parser from 'rss-parser';
import BasePlatformAdapter from './baseAdapter.js';

const parser = new Parser({ timeout: 15000 });

export default class RssAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    if (!this.platform.baseUrl) {
      throw new Error('RSS feed baseUrl is required.');
    }
    const feed = await parser.parseURL(this.platform.baseUrl);
    const items = Array.isArray(feed?.items) ? feed.items : [];
    const limit = Number(searchParams.limit || 30);

    return items.slice(0, limit).map((item) => {
      const titleParts = String(item.title || '').split(' at ');
      const title = titleParts[0] || item.title || 'Role';
      const company = item.creator || item.author || titleParts[1] || feed.title || 'RSS Source';
      return this.normalize({
        externalJobId: item.guid || item.link,
        title,
        company,
        location: item.location || 'Remote',
        applyUrl: item.link,
        postedAt: item.isoDate || item.pubDate,
        description: item.content || item.contentSnippet || item.summary || '',
      });
    });
  }
}
