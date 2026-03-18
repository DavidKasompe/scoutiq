# ScoutIQ

ScoutIQ is a competitive intelligence workspace built with Next.js, Apify, PostgreSQL, and an OpenRouter-backed Mastra agent. It lets a signed-in user track competitors, scrape live web data, and ask grounded questions in chat.

## Core Capabilities

- Track competitors per user
- Scrape live website and search data through Apify Actors
- Store normalized competitor knowledge in PostgreSQL
- Fall back to keyword retrieval when embeddings are unavailable
- Ask competitor-scoped questions in chat

## Stack

- Next.js App Router
- Better Auth
- Drizzle ORM + PostgreSQL
- Apify via `apify-client`
- Mastra + OpenRouter for chat generation
- Optional OpenAI embeddings

## Environment Variables

Copy these into `.env.local`:

```bash
APIFY_API_TOKEN=
APIFY_WEBSITE_ACTOR_ID=apify/website-content-crawler
APIFY_LINKEDIN_ACTOR_ID=
APIFY_DOMAIN_ACTORS=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4.1-mini
OPENROUTER_MAX_OUTPUT_TOKENS=700
DATABASE_URL=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
```

`OPENAI_API_KEY` is optional. If it is missing or out of quota, ScoutIQ stores scraped content and falls back to keyword retrieval instead of failing ingestion.

## Local Development

```bash
npm install
npm run dev
```

Run the app from `C:\Users\user\Desktop\Apify\scoutiq`, not the parent folder.

## Product Flow

1. Add a competitor from the dashboard.
2. ScoutIQ runs Apify-powered collection for website and search data.
3. Scraped content is normalized and stored in the database.
4. Chat queries retrieve scoped competitor context and generate answers through OpenRouter.

## Apify Configuration

The default website crawler is controlled by `APIFY_WEBSITE_ACTOR_ID`.

LinkedIn can be routed through a dedicated actor with `APIFY_LINKEDIN_ACTOR_ID`.

For harder domains, use `APIFY_DOMAIN_ACTORS` as a JSON object:

```json
{"linkedin.com":"your-user/linkedin-company-jobs-actor","github.com":"apify/website-content-crawler"}
```

If a generic website crawl fails or is blocked, ScoutIQ falls back to search-based collection instead of failing the scrape.

The custom actor field is intended for website or domain-specific crawlers. Search-only actors such as `apify/google-search-scraper` are rejected for direct website crawling.

## Database Note

If you are upgrading an existing database, apply the migration in [lib/db/migrations/0001_add_custom_actor_id.sql](/C:/Users/user/Desktop/Apify/scoutiq/lib/db/migrations/0001_add_custom_actor_id.sql) before using per-competitor custom Actors.

## Apify Hackathon Deliverable

The Actor handoff assets are in [docs/apify-actor-deliverable.md](/C:/Users/user/Desktop/Apify/scoutiq/docs/apify-actor-deliverable.md), [docs/actor-input-schema.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-input-schema.json), and [docs/actor-output-example.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-output-example.json).

The proposed Actor can either:

- run independently and return structured competitor intelligence
- feed this web app as the collection and retrieval backend
