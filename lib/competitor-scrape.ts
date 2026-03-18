import { db } from '@/lib/db';
import { competitors } from '@/lib/db/schema';
import { and, eq } from 'drizzle-orm';
import { clearCompetitorData, ingestScrapedItems } from '@/lib/ingest';
import { scrapeGoogleNews, scrapeGoogleSearch, scrapeTrustpilot, scrapeWebsite, scrapeYouTubeVideos } from '@/lib/apify';
import type { ScrapedItem } from '@/lib/apify';

type CompetitorRecord = {
  id: string;
  userId: string;
  name: string;
  website: string | null;
  customActorId: string | null;
};

export async function getOwnedCompetitor(competitorId: string, userId: string): Promise<CompetitorRecord | null> {
  const [competitor] = await db
    .select({
      id: competitors.id,
      userId: competitors.userId,
      name: competitors.name,
      website: competitors.website,
      customActorId: competitors.customActorId,
    })
    .from(competitors)
    .where(and(eq(competitors.id, competitorId), eq(competitors.userId, userId)));

  return competitor ?? null;
}

export async function scrapeCompetitorData(name: string, website?: string | null, customActorId?: string | null) {
  const allItems: ScrapedItem[] = [];
  const hostname = website ? new URL(website).hostname.replace('www.', '') : null;
  const isYouTubeTarget = hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtu.be';

  if (isYouTubeTarget) {
    const youtubeItems = await scrapeYouTubeVideos(name);
    allItems.push(...youtubeItems);
  } else if (website) {
    try {
      const websiteItems = await scrapeWebsite(website, { actorId: customActorId, companyName: name });
      allItems.push(...websiteItems);
    } catch (error) {
      console.warn(`Website crawl failed for ${website}. Falling back to search-driven collection.`, error);
    }
  }

  const searchItems = await scrapeGoogleSearch(`${name} pricing features reviews careers jobs`);
  allItems.push(...searchItems);

  const newsItems = await scrapeGoogleNews(`${name} latest news`);
  allItems.push(...newsItems);

  if (website && !isYouTubeTarget) {
    try {
      const domain = new URL(website).hostname.replace('www.', '');
      const reviewItems = await scrapeTrustpilot(domain);
      allItems.push(...reviewItems);
    } catch {}
  }

  return allItems;
}

export async function refreshCompetitorKnowledge(
  competitorId: string,
  userId: string,
  name: string,
  website?: string | null,
  customActorId?: string | null
) {
  await clearCompetitorData(competitorId);
  const allItems = await scrapeCompetitorData(name, website, customActorId);
  await ingestScrapedItems(competitorId, userId, allItems);
  return allItems;
}
