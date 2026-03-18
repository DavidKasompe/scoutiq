import { ApifyClient } from 'apify-client';

const client = new ApifyClient({
  token: process.env.APIFY_API_TOKEN,
});

const DEFAULT_WEBSITE_ACTOR_ID = process.env.APIFY_WEBSITE_ACTOR_ID || 'apify/website-content-crawler';
const LINKEDIN_ACTOR_ID = process.env.APIFY_LINKEDIN_ACTOR_ID;
const YOUTUBE_RESULTS_LIMIT = 8;

export interface ScrapedItem {
  url: string;
  title?: string;
  text: string;
  source: string;
}

type WebsiteActorMap = Record<string, string>;
type WebsiteScrapeOptions = {
  actorId?: string | null;
  companyName?: string;
};

function parseDomainActorMap(): WebsiteActorMap {
  const raw = process.env.APIFY_DOMAIN_ACTORS;
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw) as WebsiteActorMap;
    return Object.fromEntries(
      Object.entries(parsed).map(([domain, actorId]) => [domain.toLowerCase(), actorId])
    );
  } catch {
    console.warn('Invalid APIFY_DOMAIN_ACTORS JSON. Falling back to the default website actor.');
    return {};
  }
}

function getHostname(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function isYouTubeHost(hostname: string | null): boolean {
  return hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtu.be' || hostname?.endsWith('.youtube.com') === true;
}

function normalizeYouTubeQuery(query: string): string {
  const cleaned = query
    .replace(/\byoutube\b/gi, ' ')
    .replace(/\bvideo links?\b/gi, ' ')
    .replace(/\bvideos?\b/gi, ' ')
    .replace(/\blinks?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || query.trim();
}

function resolveWebsiteActorId(url: string, options?: WebsiteScrapeOptions): string {
  const hostname = getHostname(url);
  if (options?.actorId) return options.actorId;
  if (hostname?.includes('linkedin.com') && LINKEDIN_ACTOR_ID) {
    return LINKEDIN_ACTOR_ID;
  }
  const actorMap = parseDomainActorMap();

  if (!hostname) return DEFAULT_WEBSITE_ACTOR_ID;

  for (const [domain, actorId] of Object.entries(actorMap)) {
    if (hostname === domain || hostname.endsWith(`.${domain}`)) {
      return actorId;
    }
  }

  return DEFAULT_WEBSITE_ACTOR_ID;
}

function normalizeActorItems(items: any[], fallbackUrl: string, source: string): ScrapedItem[] {
  return items
    .map((item: any): ScrapedItem | null => {
      const text =
        item.markdown ||
        item.text ||
        item.description ||
        item.summary ||
        item.content ||
        item.body ||
        '';

      if (!text || typeof text !== 'string') return null;

      return {
        url: item.url || item.link || fallbackUrl,
        title: item.metadata?.title || item.title || item.name || item.headline || '',
        text,
        source,
      };
    })
    .filter((item): item is ScrapedItem => item !== null && item.text.trim().length > 0);
}

async function runWebsiteActor(actorId: string, url: string): Promise<ScrapedItem[]> {
  if (LINKEDIN_ACTOR_ID && actorId === LINKEDIN_ACTOR_ID) {
    return runLinkedInActor(url);
  }

  const run = await client.actor(actorId).call({
    startUrls: [{ url }],
    maxCrawlDepth: 2,
    maxCrawlPages: 10,
    crawlerType: 'cheerio',
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  return normalizeActorItems(items, url, 'website');
}

async function runLinkedInActor(url: string): Promise<ScrapedItem[]> {
  if (!LINKEDIN_ACTOR_ID) return [];

  const run = await client.actor(LINKEDIN_ACTOR_ID).call({
    startUrls: [{ url }],
    urls: [url],
    url,
    maxItems: 20,
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  return normalizeActorItems(items, url, 'website');
}

export async function scrapeWebsite(url: string, options?: WebsiteScrapeOptions): Promise<ScrapedItem[]> {
  const hostname = getHostname(url);
  if (isYouTubeHost(hostname)) {
    const query = options?.companyName || hostname || url;
    return scrapeYouTubeVideos(query);
  }

  const actorId = resolveWebsiteActorId(url, options);

  try {
    const items = await runWebsiteActor(actorId, url);
    if (items.length > 0 || actorId === DEFAULT_WEBSITE_ACTOR_ID) {
      return items;
    }
  } catch (error) {
    if (actorId === DEFAULT_WEBSITE_ACTOR_ID) {
      throw error;
    }

    console.warn(`Domain actor ${actorId} failed for ${url}. Falling back to ${DEFAULT_WEBSITE_ACTOR_ID}.`);
  }

  return runWebsiteActor(DEFAULT_WEBSITE_ACTOR_ID, url);
}

export async function scrapeYouTubeVideos(query: string): Promise<ScrapedItem[]> {
  const normalizedQuery = normalizeYouTubeQuery(query);
  if (!normalizedQuery) return [];

  const run = await client.actor('apify/google-search-scraper').call({
    queries: `site:youtube.com/watch ${normalizedQuery}`,
    maxPagesPerQuery: 1,
    resultsPerPage: YOUTUBE_RESULTS_LIMIT,
    languageCode: 'en',
    countryCode: 'us',
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  const results: ScrapedItem[] = [];

  for (const item of items) {
    const organicResults = (item as any).organicResults || [];
    for (const result of organicResults) {
      const url = result.url || '';
      if (!/youtube\.com\/watch|youtu\.be\//i.test(url)) continue;

      const title = result.title || 'Untitled YouTube video';
      const description = result.description || '';
      results.push({
        url,
        title,
        text: `Title: ${title}\nSnippet: ${description}\nURL: ${url}`,
        source: 'youtube_video',
      });
    }
  }

  return results.slice(0, YOUTUBE_RESULTS_LIMIT);
}

export async function scrapeGoogleSearch(query: string): Promise<ScrapedItem[]> {
  const run = await client.actor('apify/google-search-scraper').call({
    queries: query,
    maxPagesPerQuery: 1,
    resultsPerPage: 10,
    languageCode: 'en',
    countryCode: 'us',
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  const results: ScrapedItem[] = [];
  for (const item of items) {
    const organicResults = (item as any).organicResults || [];
    for (const result of organicResults.slice(0, 5)) {
      results.push({
        url: result.url || '',
        title: result.title || '',
        text: `${result.title}\n${result.description || ''}`,
        source: 'search',
      });
    }
  }
  return results;
}

export async function scrapeGoogleNews(query: string): Promise<ScrapedItem[]> {
  console.log(`Google News scraping disabled for query: ${query}`);
  return [];
}

export async function scrapeTrustpilot(companyDomain: string): Promise<ScrapedItem[]> {
  try {
    const run = await client.actor('apify/trustpilot-scraper').call({
      startUrls: [{ url: `https://www.trustpilot.com/review/${companyDomain}` }],
      maxReviews: 20,
    });

    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return items.slice(0, 20).map((item: any) => ({
      url: `https://www.trustpilot.com/review/${companyDomain}`,
      title: `Trustpilot review: ${item.rating}/5 stars`,
      text: `Rating: ${item.rating}/5\n${item.title || ''}\n${item.text || item.reviewBody || ''}`,
      source: 'reviews',
    }));
  } catch {
    return [];
  }
}

export type { ApifyClient };
