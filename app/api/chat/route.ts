import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { competitors } from '@/lib/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { scoutAgent } from '@/lib/agent';
import { scrapeYouTubeVideos } from '@/lib/apify';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_CHAT_HISTORY_MESSAGES = 8;
const OPENROUTER_MAX_OUTPUT_TOKENS = Math.max(
  256,
  Number.parseInt(process.env.OPENROUTER_MAX_OUTPUT_TOKENS || '1200', 10) || 1200
);

type ChatErrorPayload = {
  type: 'quota_exceeded' | 'invalid_request' | 'stream_error';
  code: string;
  message: string;
};

const EMPTY_RESPONSE_MESSAGE = 'The model returned no text. Check OpenRouter credits, reduce OPENROUTER_MAX_OUTPUT_TOKENS, or try again.';

function isYouTubeLinkQuery(query: string, selectedCompetitors: Array<{ website: string | null; name: string }>): boolean {
  const mentionsYouTube = /\byoutube\b/i.test(query);
  const asksForVideos = /\b(video|videos|watch|links?)\b/i.test(query);
  const selectedYouTube = selectedCompetitors.some((competitor) =>
    /youtube\.com|youtu\.be/i.test(competitor.website || '') || /youtube/i.test(competitor.name)
  );

  return (mentionsYouTube && asksForVideos) || (selectedYouTube && asksForVideos);
}

function extractYouTubeTopic(query: string): string {
  return query
    .replace(/\byoutube\b/gi, ' ')
    .replace(/\b(video links?|videos?|watch links?)\b/gi, ' ')
    .replace(/\bcan you\b/gi, ' ')
    .replace(/\bscrape\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function streamStaticResponse(content: string): Response {
  const encoder = new TextEncoder();
  const readableStream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content })}\n\n`));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });

  return new Response(readableStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

async function handleDirectYouTubeQuery(query: string): Promise<Response> {
  const topic = extractYouTubeTopic(query) || query;
  const results = await scrapeYouTubeVideos(topic);

  if (results.length === 0) {
    return streamStaticResponse(
      `I did not retrieve any YouTube video URLs for "${topic}" in this run. Try a more specific topic or run the search again.`
    );
  }

  const content = [
    `Here are fresh YouTube video links about "${topic}":`,
    '',
    ...results.map((item, index) => {
      const snippet = item.text
        .replace(/^Title:\s*/i, '')
        .replace(/\nURL:.*$/i, '')
        .replace(/^.*Snippet:\s*/is, '')
        .trim();
      return `${index + 1}. ${item.title || 'Untitled YouTube video'}\n${item.url}${snippet ? `\n${snippet}` : ''}`;
    }),
    '',
    'Source: youtube_video results gathered from a fresh search run.',
  ].join('\n');

  return streamStaticResponse(content);
}

function normalizeChatError(error: unknown): { status: number; payload: ChatErrorPayload } {
  const errorWithMessage = error as {
    message?: string;
    statusCode?: number;
    data?: { error?: { message?: string; code?: string } };
  };
  const rawMessage =
    errorWithMessage?.data?.error?.message ||
    errorWithMessage?.message ||
    'The chat request failed.';
  const lowerMessage = rawMessage.toLowerCase();
  const status = errorWithMessage?.statusCode ?? 500;

  if (status === 402 || lowerMessage.includes('insufficient_quota') || lowerMessage.includes('requires more credits')) {
    return {
      status: 402,
      payload: {
        type: 'quota_exceeded',
        code: errorWithMessage?.data?.error?.code || 'insufficient_quota',
        message: 'OpenRouter credits are too low for this chat request. Add credits or lower OPENROUTER_MAX_OUTPUT_TOKENS.',
      },
    };
  }

  if (status >= 400 && status < 500) {
    return {
      status,
      payload: {
        type: 'invalid_request',
        code: errorWithMessage?.data?.error?.code || 'invalid_request',
        message: rawMessage,
      },
    };
  }

  return {
    status: 500,
    payload: {
      type: 'stream_error',
      code: 'stream_error',
      message: 'The chat service failed while generating a response.',
    },
  };
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const { messages, competitorIds = [] } = await req.json();

  if (!Array.isArray(messages) || messages.length === 0) {
    return new Response(JSON.stringify({ error: 'At least one message is required.' }), { status: 400 });
  }

  let validCompetitorIds: string[] = [];
  let selectedCompetitors: Array<{
    id: string;
    name: string;
    website: string | null;
    category: string | null;
    customActorId: string | null;
  }> = [];
  if (competitorIds.length > 0) {
    const userCompetitors = await db
      .select({
        id: competitors.id,
        name: competitors.name,
        website: competitors.website,
        category: competitors.category,
        customActorId: competitors.customActorId,
      })
      .from(competitors)
      .where(
        and(
          inArray(competitors.id, competitorIds),
          eq(competitors.userId, session.user.id)
        )
      );

    selectedCompetitors = userCompetitors;
    validCompetitorIds = userCompetitors.map((competitor) => competitor.id);

    if (validCompetitorIds.length !== competitorIds.length) {
      return new Response(JSON.stringify({ error: 'One or more competitors are invalid for this user.' }), { status: 403 });
    }
  }

  const recentMessages = messages.slice(-MAX_CHAT_HISTORY_MESSAGES);
  const competitorContext = selectedCompetitors.length > 0
    ? `The user is analyzing these competitors: ${selectedCompetitors.map((competitor) => JSON.stringify(competitor)).join('; ')}. User ID: ${session.user.id}`
    : `User ID: ${session.user.id}. No specific competitors selected.`;

  const systemNote = `\n\n[CONTEXT: ${competitorContext}]`;
  const lastMessage = recentMessages[recentMessages.length - 1];

  if (typeof lastMessage?.content === 'string' && isYouTubeLinkQuery(lastMessage.content, selectedCompetitors)) {
    return handleDirectYouTubeQuery(lastMessage.content);
  }

  const augmentedMessages = [
    ...recentMessages.slice(0, -1),
    { ...lastMessage, content: `${lastMessage.content}${systemNote}` },
  ];

  let stream;
  try {
    stream = await scoutAgent.stream(augmentedMessages, {
      modelSettings: {
        temperature: 0,
        maxOutputTokens: OPENROUTER_MAX_OUTPUT_TOKENS,
      },
    });
  } catch (error) {
    const normalized = normalizeChatError(error);
    return new Response(JSON.stringify({ error: normalized.payload.message, details: normalized.payload }), {
      status: normalized.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  const readableStream = new ReadableStream({
    async start(controller) {
      try {
        let hasText = false;
        for await (const chunk of stream.textStream) {
          if (chunk) {
            hasText = true;
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: chunk })}\n\n`));
        }
        if (!hasText) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            error: {
              type: 'stream_error',
              code: 'empty_response',
              message: EMPTY_RESPONSE_MESSAGE,
            } satisfies ChatErrorPayload,
          })}\n\n`));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (error) {
        const normalized = normalizeChatError(error);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: normalized.payload })}\n\n`));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      }
    },
  });

  return new Response(readableStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
