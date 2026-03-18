import { after, NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { competitors } from '@/lib/db/schema';
import { eq, and } from 'drizzle-orm';
import { refreshCompetitorKnowledge } from '@/lib/competitor-scrape';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;

  // Validate ownership
  const [competitor] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, id), eq(competitors.userId, session.user.id)));

  if (!competitor) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Set status to scraping
  await db.update(competitors).set({ status: 'scraping' }).where(eq(competitors.id, id));

  // Fire background scrape
  after(() =>
    runRescrape(
      competitor.id,
      session.user.id,
      competitor.name,
      competitor.website || undefined,
      competitor.customActorId || undefined
    )
  );

  return NextResponse.json({ message: 'Scraping started' });
}

async function runRescrape(competitorId: string, userId: string, name: string, website?: string, customActorId?: string) {
  try {
    await refreshCompetitorKnowledge(competitorId, userId, name, website, customActorId);

    await db
      .update(competitors)
      .set({ status: 'ready', lastScrapedAt: new Date() })
      .where(eq(competitors.id, competitorId));
  } catch (error) {
    console.error('Re-scrape failed:', error);
    await db.update(competitors).set({ status: 'error' }).where(eq(competitors.id, competitorId));
  }
}
