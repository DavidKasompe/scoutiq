# ScoutIQ

ScoutIQ is a competitive intelligence app built with Next.js, Apify, optional OpenAI embeddings, pgvector, and an OpenRouter-backed Mastra agent.

## What It Does

- Tracks competitors per signed-in user
- Scrapes live website, search, and review data through Apify Actors
- Chunks and embeds scraped content into a pgvector knowledge base
- Lets users chat against that live competitor dataset

## Stack

- Next.js App Router
- Better Auth
- Drizzle ORM + PostgreSQL + pgvector
- Apify Actors via `apify-client`
- Mastra agent + OpenRouter for chat generation

## Environment Variables

Copy values into `.env.local`:

```bash
APIFY_API_TOKEN=
APIFY_WEBSITE_ACTOR_ID=apify/website-content-crawler
APIFY_LINKEDIN_ACTOR_ID=
APIFY_DOMAIN_ACTORS=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4.1-mini
OPENROUTER_MAX_OUTPUT_TOKENS=1200
DATABASE_URL=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
```

`OPENAI_API_KEY` is now optional. If it is missing or out of quota, ScoutIQ falls back to keyword retrieval from stored scraped pages instead of failing ingestion.

## Local Development

```bash
npm install
npm run dev
```

The app is in `C:\Users\user\Desktop\Apify\scoutiq`, not the parent folder.

## Main Flow

1. Add a competitor from the dashboard.
2. The app runs Apify scrapers for website content, Google search, and Trustpilot where possible.
3. Scraped pages are stored, chunked, and embedded.
4. Chat queries search stored competitor data and answer with the Mastra agent.

## Apify Actor Selection

The default site crawler is controlled by `APIFY_WEBSITE_ACTOR_ID`.

LinkedIn can be routed through a dedicated actor with `APIFY_LINKEDIN_ACTOR_ID`.

For harder domains, you can plug in domain-specific Actors with `APIFY_DOMAIN_ACTORS` as a JSON object.

```json
{"linkedin.com":"your-user/linkedin-company-jobs-actor","github.com":"apify/website-content-crawler"}
```

This keeps the generic crawler for most websites while letting you route special domains to custom Apify Actors.

If a website crawl fails or gets blocked, ScoutIQ now falls back to search-based collection instead of failing the full scrape.

The custom Actor field is intended for website/domain-specific crawlers. Search-only actors like `apify/google-search-scraper` are rejected for website crawling.

## Apify Hackathon Deliverable

This repo already uses Apify as the live web-data layer. To make the submission easier to judge as an Apify-style deliverable, the Actor handoff assets are in [docs/apify-actor-deliverable.md](/C:/Users/user/Desktop/Apify/scoutiq/docs/apify-actor-deliverable.md), [docs/actor-input-schema.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-input-schema.json), and [docs/actor-output-example.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-output-example.json).

The proposed Actor is a reusable competitor-intelligence collection step that can either:

- run independently and return structured competitor intelligence, or
- feed this web app as its retrieval/data-ingestion backend.
