import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { z } from 'zod';
import { searchKnowledge } from '@/lib/ingest';
import { getOwnedCompetitor, refreshCompetitorKnowledge } from '@/lib/competitor-scrape';
import { scrapeYouTubeVideos } from '@/lib/apify';

const openrouterValue = process.env.OPENROUTER_API_KEY ?? '';
const isProxyUrl = openrouterValue.startsWith('http');

const openrouter = createOpenRouter({
  baseURL: isProxyUrl ? openrouterValue : undefined,
  apiKey: isProxyUrl ? 'placeholder' : openrouterValue,
});

const openRouterModel = process.env.OPENROUTER_MODEL || 'openai/gpt-4.1-mini';

export const searchKnowledgeBaseTool = createTool({
  id: 'searchKnowledgeBase',
  description: 'Search the vector knowledge base for relevant information about competitors. Use this to answer questions about competitor pricing, features, reviews, and news.',
  inputSchema: z.object({
    query: z.string().describe('The search query to find relevant chunks'),
    competitorIds: z.array(z.string()).describe('IDs of competitors to search within'),
    userId: z.string().describe('The user ID to scope the search'),
  }),
  outputSchema: z.object({
    results: z.array(z.object({
      chunk: z.string(),
      competitorId: z.string(),
      source: z.string(),
      url: z.string(),
      title: z.string(),
      score: z.number(),
    })),
  }),
  execute: async (input) => {
    const { query, competitorIds, userId } = input as {
      query: string; competitorIds: string[]; userId: string;
    };
    const results = await searchKnowledge(userId, competitorIds, query, 10);
    return { results };
  },
});

export const findFreshYouTubeVideosTool = createTool({
  id: 'findFreshYouTubeVideos',
  description:
    'Find fresh YouTube video links for a topical query. Use this when the user asks for YouTube videos, video links, or watch links. Return links first, not a generic summary.',
  inputSchema: z.object({
    query: z.string().describe('The topic to search for on YouTube, such as "snakes" or "python tutorials".'),
  }),
  outputSchema: z.object({
    results: z.array(
      z.object({
        title: z.string(),
        url: z.string(),
        source: z.string(),
        snippet: z.string(),
      })
    ),
  }),
  execute: async (input) => {
    const { query } = input as { query: string };
    const results = await scrapeYouTubeVideos(query);
    return {
      results: results.map((item) => ({
        title: item.title || 'Untitled YouTube video',
        url: item.url,
        source: item.source,
        snippet: item.text,
      })),
    };
  },
});

export const scrapeCompetitorTool = createTool({
  id: 'scrapeCompetitor',
  description: 'Trigger a fresh Apify scrape for a selected competitor. Use this when the user asks for fresh, latest, current, or updated information.',
  inputSchema: z.object({
    competitorId: z.string().describe('The competitor ID to scrape'),
    userId: z.string().describe('The user ID'),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    pagesIngested: z.number(),
    message: z.string(),
  }),
  execute: async (input) => {
    const { competitorId, userId } = input as {
      competitorId: string; userId: string;
    };

    try {
      const competitor = await getOwnedCompetitor(competitorId, userId);
      if (!competitor) {
        return {
          success: false,
          pagesIngested: 0,
          message: 'Competitor not found for this user.',
        };
      }

      const allItems = await refreshCompetitorKnowledge(
        competitor.id,
        userId,
        competitor.name,
        competitor.website,
        competitor.customActorId
      );

      return {
        success: true,
        pagesIngested: allItems.length,
        message: `Successfully scraped and ingested ${allItems.length} pages for ${competitor.name}`,
      };
    } catch (error) {
      return {
        success: false,
        pagesIngested: 0,
        message: `Scraping failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  },
});

export const getSummaryTool = createTool({
  id: 'getSummary',
  description: 'Get a structured summary of all available knowledge about a competitor across pricing, features, sentiment, and news.',
  inputSchema: z.object({
    competitorId: z.string(),
    userId: z.string(),
    competitorName: z.string(),
  }),
  outputSchema: z.object({
    summary: z.string(),
  }),
  execute: async (input) => {
    const { competitorId, userId, competitorName } = input as {
      competitorId: string; userId: string; competitorName: string;
    };
    const topics = [
      'pricing model plans',
      'key features product',
      'customer reviews complaints',
      'recent news announcements',
    ];
    const allChunks: string[] = [];

    for (const topic of topics) {
      const results = await searchKnowledge(userId, [competitorId], topic, 3);
      allChunks.push(...results.map(r => r.chunk));
    }

    return {
      summary: allChunks.length > 0
        ? allChunks.join('\n\n---\n\n')
        : `No data available for ${competitorName}. Try scraping this competitor first.`,
    };
  },
});

export const scoutAgent = new Agent({
  id: 'scoutiq-agent',
  name: 'ScoutIQ',
  instructions: `You are ScoutIQ, an expert competitive intelligence analyst. Your job is to help businesses understand their competitors using live web data.

When a user asks about competitors:
1. Always search the knowledge base first using searchKnowledgeBase.
2. If the user asks for fresh, latest, current, or updated information, call scrapeCompetitor for the relevant competitor ID before answering.
3. If no relevant results are found, use scrapeCompetitor to collect fresh data.
4. If the user asks for YouTube video links, watch links, or video results, call findFreshYouTubeVideos first and return the links in a structured list.
5. Default to a structured response format with short sections such as "Summary", "Key Findings", "Links", "Sources", or "Next Steps" when relevant.
6. Always mention the data source (website, search, news, reviews, youtube_video) when citing specific facts.
7. If comparing multiple competitors, organize your response clearly with headers.
8. Never claim that links were scraped if you did not retrieve actual URLs. If no URLs were found, say that explicitly.
9. For link-finding queries, put the links first. Use one item per link with the title, URL, and one short reason it matches.
10. Keep answers concise and scannable. Prefer bullets over dense paragraphs.

You have access to live web-scraped data. Never make up information and only use what you find in the knowledge base.`,
  model: openrouter(openRouterModel),
  tools: {
    searchKnowledgeBase: searchKnowledgeBaseTool,
    findFreshYouTubeVideos: findFreshYouTubeVideosTool,
    scrapeCompetitor: scrapeCompetitorTool,
    getSummary: getSummaryTool,
  },
});
