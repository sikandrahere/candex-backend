import JobPlatform from '../../models/JobPlatform.js';
import { decryptSecret } from '../crypto/keyVault.js';
import GreenhouseAdapter from './greenhouseAdapter.js';
import LeverAdapter from './leverAdapter.js';
import AshbyAdapter from './ashbyAdapter.js';
import RemotiveAdapter from './remotiveAdapter.js';
import ArbeitnowAdapter from './arbeitnowAdapter.js';
import AdzunaAdapter from './adzunaAdapter.js';
import RssAdapter from './rssAdapter.js';
import ApifyAdapter from './apifyAdapter.js';
import SerpApiAdapter from './serpApiAdapter.js';
import RapidApiJSearchAdapter from './jsearchAdapter.js';
import RemoteOkAdapter from './remoteOkAdapter.js';
import HackerNewsAdapter from './hackerNewsAdapter.js';
import CustomHttpAdapter from './customHttpAdapter.js';

const ADAPTER_MAP = {
  greenhouse: GreenhouseAdapter,
  lever: LeverAdapter,
  ashby: AshbyAdapter,
  remotive: RemotiveAdapter,
  arbeitnow: ArbeitnowAdapter,
  adzuna: AdzunaAdapter,
  rss: RssAdapter,
  apify: ApifyAdapter,
  serpapi: SerpApiAdapter,
  jsearch: RapidApiJSearchAdapter,
  remoteok: RemoteOkAdapter,
  hackernews: HackerNewsAdapter,
  custom_http: CustomHttpAdapter,
};

export function resolvePlatformAdapter(platform) {
  const AdapterClass = ADAPTER_MAP[platform.providerType];
  if (!AdapterClass) {
    throw new Error(`Unsupported platform providerType: ${platform.providerType}`);
  }
  const decryptedKey = platform.encryptedApiKey ? decryptSecret(platform.encryptedApiKey) : '';
  return new AdapterClass(platform, decryptedKey);
}

export async function seedDefaultPlatforms() {
  const defaults = [
    {
      ownerId: null,
      name: 'Remotive Remote Jobs',
      slug: 'remotive-remote',
      providerType: 'remotive',
      description: 'Free public remote tech jobs API (no API key needed)',
      baseUrl: 'https://remotive.com/api/remote-jobs',
      isEnabled: true,
    },
    {
      ownerId: null,
      name: 'Arbeitnow Job Board',
      slug: 'arbeitnow-global',
      providerType: 'arbeitnow',
      description: 'Free public remote & tech jobs feed',
      baseUrl: 'https://www.arbeitnow.com/api/job-board-api',
      isEnabled: true,
    },
    {
      ownerId: null,
      name: 'RemoteOK Jobs',
      slug: 'remoteok-feed',
      providerType: 'remoteok',
      description: 'Free remote engineering & product jobs feed',
      baseUrl: 'https://remoteok.com/api',
      isEnabled: true,
    },
    {
      ownerId: null,
      name: 'YC HackerNews Jobs',
      slug: 'hn-yc-jobs',
      providerType: 'hackernews',
      description: 'Free YCombinator startup jobs feed via Algolia API',
      baseUrl: 'https://hn.algolia.com/api/v1/search_by_date?tags=job',
      isEnabled: true,
    },
    {
      ownerId: null,
      name: 'We Work Remotely RSS',
      slug: 'weworkremotely-rss',
      providerType: 'rss',
      description: 'Free programming jobs RSS feed',
      baseUrl: 'https://weworkremotely.com/categories/remote-programming-jobs.rss',
      isEnabled: true,
    },
  ];

  for (const item of defaults) {
    await JobPlatform.updateOne(
      { ownerId: null, slug: item.slug },
      { $setOnInsert: item },
      { upsert: true }
    );
  }
}
