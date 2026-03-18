import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { competitors, scrapedPages } from '@/lib/db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;

  const [competitor] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, id), eq(competitors.userId, session.user.id)));

  if (!competitor) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const [pageCountRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(scrapedPages)
    .where(eq(scrapedPages.competitorId, id));

  const sourceSummary = await db
    .select({
      source: scrapedPages.source,
      count: sql<number>`count(*)::int`,
    })
    .from(scrapedPages)
    .where(eq(scrapedPages.competitorId, id))
    .groupBy(scrapedPages.source)
    .orderBy(sql`count(*) desc`);

  const recentPages = await db
    .select({
      id: scrapedPages.id,
      title: scrapedPages.title,
      url: scrapedPages.url,
      source: scrapedPages.source,
      scrapedAt: scrapedPages.scrapedAt,
    })
    .from(scrapedPages)
    .where(eq(scrapedPages.competitorId, id))
    .orderBy(desc(scrapedPages.scrapedAt))
    .limit(12);

  return NextResponse.json({
    ...competitor,
    pageCount: pageCountRow?.count || 0,
    sourceSummary,
    recentPages,
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;

  const [competitor] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, id), eq(competitors.userId, session.user.id)));

  if (!competitor) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await db.delete(competitors).where(eq(competitors.id, id));

  return NextResponse.json({ message: 'Deleted' });
}
