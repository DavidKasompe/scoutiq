import { after, NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { competitors, scrapedPages } from '@/lib/db/schema';
import { eq, inArray, sql } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { refreshCompetitorKnowledge } from '@/lib/competitor-scrape';

const INVALID_WEBSITE_ACTORS = new Set([
  'apify/google-search-scraper',
]);

function getDbErrorMessage(error: unknown) {
  const dbError = error as { code?: string; message?: string; cause?: { code?: string } };
  const code = dbError?.code || dbError?.cause?.code;

  if (code === '42703') {
    return 'Database migration required: add the custom_actor_id column before using the custom Actor feature.';
  }

  return dbError?.message || 'Database request failed.';
}

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const userCompetitors = await db
      .select()
      .from(competitors)
      .where(eq(competitors.userId, session.user.id))
      .orderBy(competitors.createdAt);

    if (userCompetitors.length === 0) {
      return NextResponse.json([]);
    }

    const competitorIds = userCompetitors.map((competitor) => competitor.id);

    const pageStats = await db
      .select({
        competitorId: scrapedPages.competitorId,
        pageCount: sql<number>`count(*)::int`,
      })
      .from(scrapedPages)
      .where(inArray(scrapedPages.competitorId, competitorIds))
      .groupBy(scrapedPages.competitorId);

    const sourceStats = await db
      .select({
        competitorId: scrapedPages.competitorId,
        source: scrapedPages.source,
        count: sql<number>`count(*)::int`,
      })
      .from(scrapedPages)
      .where(inArray(scrapedPages.competitorId, competitorIds))
      .groupBy(scrapedPages.competitorId, scrapedPages.source);

    const pageCountMap = new Map(pageStats.map((row) => [row.competitorId, row.pageCount]));
    const sourceSummaryMap = new Map<string, Array<{ source: string; count: number }>>();

    for (const row of sourceStats) {
      const entries = sourceSummaryMap.get(row.competitorId) || [];
      entries.push({ source: row.source, count: row.count });
      sourceSummaryMap.set(row.competitorId, entries);
    }

    return NextResponse.json(
      userCompetitors.map((competitor) => ({
        ...competitor,
        pageCount: pageCountMap.get(competitor.id) || 0,
        sourceSummary: (sourceSummaryMap.get(competitor.id) || []).sort((a, b) => b.count - a.count),
      }))
    );
  } catch (error) {
    console.error('Failed to load competitors:', error);
    return NextResponse.json({ error: getDbErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const { name, website, category, description, customActorId } = body;

  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  if (customActorId && INVALID_WEBSITE_ACTORS.has(customActorId)) {
    return NextResponse.json({
      error: 'This Actor is not a website crawler. Leave the custom Actor field empty for normal websites or use a domain-specific website Actor.',
    }, { status: 400 });
  }

  const id = uuidv4();

  try {
    await db.insert(competitors).values({
      id,
      userId: session.user.id,
      name,
      website: website || null,
      customActorId: customActorId || null,
      category: category || null,
      description: description || null,
      status: 'scraping',
    });
  } catch (error) {
    console.error('Failed to create competitor:', error);
    return NextResponse.json({ error: getDbErrorMessage(error) }, { status: 500 });
  }

  after(() => runScrapeInBackground(id, session.user.id, name, website, customActorId));

  try {
    const [competitor] = await db.select().from(competitors).where(eq(competitors.id, id));
    return NextResponse.json({ ...competitor, pageCount: 0, sourceSummary: [] }, { status: 201 });
  } catch (error) {
    console.error('Failed to fetch newly created competitor:', error);
    return NextResponse.json({ error: getDbErrorMessage(error) }, { status: 500 });
  }
}

async function runScrapeInBackground(
  competitorId: string,
  userId: string,
  name: string,
  website?: string,
  customActorId?: string
) {
  try {
    await refreshCompetitorKnowledge(competitorId, userId, name, website, customActorId);

    await db
      .update(competitors)
      .set({ status: 'ready', lastScrapedAt: new Date() })
      .where(eq(competitors.id, competitorId));
  } catch (error) {
    console.error('Scraping failed:', error);
    await db
      .update(competitors)
      .set({ status: 'error' })
      .where(eq(competitors.id, competitorId));
  }
}
