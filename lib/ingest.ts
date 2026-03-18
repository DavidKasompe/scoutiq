import OpenAI from 'openai';
import { db } from '@/lib/db';
import { scrapedPages, knowledgeChunks } from '@/lib/db/schema';
import { ScrapedItem } from '@/lib/apify';
import { v4 as uuidv4 } from 'uuid';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';

const openaiApiKey = process.env.OPENAI_API_KEY;
const openai = openaiApiKey ? new OpenAI({ apiKey: openaiApiKey }) : null;

const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 100;
const MAX_KEYWORD_RESULTS = 10;

function chunkText(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let i = 0;
  const wordsPerChunk = CHUNK_SIZE;
  const overlapWords = CHUNK_OVERLAP;

  while (i < words.length) {
    const chunk = words.slice(i, i + wordsPerChunk).join(' ');
    if (chunk.trim().length > 50) {
      chunks.push(chunk);
    }
    if (i + wordsPerChunk >= words.length) break;
    i += wordsPerChunk - overlapWords;
  }

  return chunks;
}

async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0 || !openai) return [];

  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: texts,
  });

  return response.data.map(item => item.embedding);
}

function extractQueryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map(term => term.trim())
    .filter(term => term.length >= 3)
    .slice(0, 8);
}

function isVideoLinkQuery(query: string): boolean {
  return /(youtube|video|videos|watch|links?)/i.test(query);
}

async function searchKnowledgeByKeywords(
  userId: string,
  competitorIds: string[],
  query: string,
  topK = 8
): Promise<Array<{ chunk: string; competitorId: string; source: string; url: string; title: string; score: number }>> {
  if (competitorIds.length === 0) return [];

  const terms = extractQueryTerms(query);
  const filters = terms.map(term =>
    or(
      ilike(scrapedPages.content, `%${term}%`),
      ilike(scrapedPages.title, `%${term}%`),
      ilike(scrapedPages.url, `%${term}%`)
    )
  );

  const baseQuery = db
    .select({
      content: scrapedPages.content,
      competitorId: scrapedPages.competitorId,
      source: scrapedPages.source,
      url: scrapedPages.url,
      title: scrapedPages.title,
      scrapedAt: scrapedPages.scrapedAt,
    })
    .from(scrapedPages)
    .where(
      and(
        eq(scrapedPages.userId, userId),
        inArray(scrapedPages.competitorId, competitorIds),
        filters.length > 0 ? or(...filters) : undefined
      )
    );

  const rows = await (isVideoLinkQuery(query)
    ? baseQuery.orderBy(
        sql`CASE WHEN ${scrapedPages.source} = 'youtube_video' THEN 0 ELSE 1 END`,
        desc(scrapedPages.scrapedAt)
      )
    : baseQuery.orderBy(desc(scrapedPages.scrapedAt)))
    .limit(Math.max(topK, MAX_KEYWORD_RESULTS));

  if (rows.length === 0) {
    const fallbackRows = await db
      .select({
        content: scrapedPages.content,
        competitorId: scrapedPages.competitorId,
        source: scrapedPages.source,
        url: scrapedPages.url,
        title: scrapedPages.title,
        scrapedAt: scrapedPages.scrapedAt,
      })
      .from(scrapedPages)
      .where(
        and(
          eq(scrapedPages.userId, userId),
          inArray(scrapedPages.competitorId, competitorIds)
        )
      )
      .orderBy(desc(scrapedPages.scrapedAt))
      .limit(topK);

    return fallbackRows.map((row) => ({
      chunk: row.content.slice(0, 1200),
      competitorId: row.competitorId,
      source: row.source,
      url: row.url,
      title: row.title || '',
      score: 0.2,
    }));
  }

  return rows.slice(0, topK).map((row, index) => ({
    chunk: row.content.slice(0, 1200),
    competitorId: row.competitorId,
    source: row.source,
    url: row.url,
    title: row.title || '',
    score: Math.max(0.3, 1 - index * 0.08),
  }));
}

export async function ingestScrapedItems(
  competitorId: string,
  userId: string,
  items: ScrapedItem[]
): Promise<void> {
  const canEmbed = Boolean(openai);

  for (const item of items) {
    if (!item.text || item.text.trim().length < 20) continue;

    const pageId = uuidv4();
    await db.insert(scrapedPages).values({
      id: pageId,
      competitorId,
      userId,
      url: item.url,
      title: item.title || '',
      content: item.text.slice(0, 50000),
      source: item.source,
    });

    if (!canEmbed) continue;

    const chunks = chunkText(item.text);
    if (chunks.length === 0) continue;

    try {
      const batchSize = 20;
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize);
        const embeddings = await embedTexts(batch);

        if (embeddings.length !== batch.length) {
          console.warn('Embedding batch skipped because embedding output count did not match input count.');
          break;
        }

        const rows = batch.map((chunk, idx) => ({
          id: uuidv4(),
          pageId,
          competitorId,
          userId,
          chunk,
          embedding: embeddings[idx],
        }));

        await db.insert(knowledgeChunks).values(rows);
      }
    } catch (error) {
      console.warn('Embedding step failed; continuing with keyword-only retrieval.', error);
    }
  }
}

export async function clearCompetitorData(competitorId: string): Promise<void> {
  await db.delete(scrapedPages).where(eq(scrapedPages.competitorId, competitorId));
}

export async function searchKnowledge(
  userId: string,
  competitorIds: string[],
  query: string,
  topK = 8
): Promise<Array<{ chunk: string; competitorId: string; source: string; url: string; title: string; score: number }>> {
  if (competitorIds.length === 0) return [];

  if (!openai) {
    return searchKnowledgeByKeywords(userId, competitorIds, query, topK);
  }

  try {
    const [queryEmbedding] = await embedTexts([query]);
    if (!queryEmbedding) {
      return searchKnowledgeByKeywords(userId, competitorIds, query, topK);
    }

    const embeddingStr = `[${queryEmbedding.join(',')}]`;
    const similarity = sql<number>`1 - (${knowledgeChunks.embedding} <=> ${embeddingStr}::vector)`;
    const distance = sql`${knowledgeChunks.embedding} <=> ${embeddingStr}::vector`;

    const baseQuery = db
      .select({
        chunk: knowledgeChunks.chunk,
        competitorId: knowledgeChunks.competitorId,
        source: scrapedPages.source,
        url: scrapedPages.url,
        title: scrapedPages.title,
        score: similarity,
      })
      .from(knowledgeChunks)
      .innerJoin(scrapedPages, eq(knowledgeChunks.pageId, scrapedPages.id))
      .where(
        and(
          eq(knowledgeChunks.userId, userId),
          inArray(knowledgeChunks.competitorId, competitorIds)
        )
      );

    const result = await (isVideoLinkQuery(query)
      ? baseQuery.orderBy(
          sql`CASE WHEN ${scrapedPages.source} = 'youtube_video' THEN 0 ELSE 1 END`,
          distance
        )
      : baseQuery.orderBy(distance))
      .limit(topK);

    if (result.length === 0) {
      return searchKnowledgeByKeywords(userId, competitorIds, query, topK);
    }

    return result.map((row) => ({
      chunk: row.chunk,
      competitorId: row.competitorId,
      source: row.source,
      url: row.url,
      title: row.title || '',
      score: Number(row.score),
    }));
  } catch (error) {
    console.warn('Vector retrieval failed; falling back to keyword retrieval.', error);
    return searchKnowledgeByKeywords(userId, competitorIds, query, topK);
  }
}
