import axios from 'axios';
import BasePlatformAdapter, { extractByPath } from './baseAdapter.js';

export default class CustomHttpAdapter extends BasePlatformAdapter {
  async fetchJobs(searchParams = {}) {
    if (!this.platform.baseUrl) {
      throw new Error('Custom HTTP platform requires baseUrl.');
    }

    const headers = { ...(this.platform.config?.headers || {}) };
    if (this.platform.authType === 'bearer' && this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    } else if (this.platform.authType === 'api_key' && this.apiKey) {
      headers['x-api-key'] = this.apiKey;
    }

    const queryParamMap = this.platform.config?.queryParamMap || {};
    const params = {};
    if (queryParamMap.role && searchParams.role) {
      params[queryParamMap.role] = searchParams.role;
    }
    if (queryParamMap.location && searchParams.location) {
      params[queryParamMap.location] = searchParams.location;
    }

    const method = (this.platform.config?.method || 'GET').toUpperCase();
    const { data } = await axios({
      method,
      url: this.platform.baseUrl,
      headers,
      ...(method === 'GET' ? { params } : { data: params }),
      timeout: 15000,
    });

    const mapping = this.platform.responseMapping || {};
    const rawItems = mapping.itemsPath ? extractByPath(data, mapping.itemsPath) : data;
    const items = Array.isArray(rawItems) ? rawItems : [];
    const limit = Number(searchParams.limit || 30);

    return items.slice(0, limit).map((item) =>
      this.normalize({
        externalJobId: extractByPath(item, mapping.id || 'id'),
        title: extractByPath(item, mapping.title || 'title'),
        company: extractByPath(item, mapping.company || 'company'),
        location: extractByPath(item, mapping.location || 'location'),
        applyUrl: extractByPath(item, mapping.url || 'url'),
        postedAt: extractByPath(item, mapping.postedAt || 'postedAt'),
        salary: {
          min: null,
          max: null,
          currency: '',
          rawText: String(extractByPath(item, mapping.salary || 'salary') || ''),
        },
        description: extractByPath(item, mapping.description || 'description'),
      })
    );
  }
}
