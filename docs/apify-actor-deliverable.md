# Apify Actor Deliverable Plan

## Proposed Actor

`scoutiq/competitor-intelligence-collector`

## Purpose

Package the data-collection half of ScoutIQ as a reusable Apify Actor so the hackathon submission clearly includes an Apify-native deliverable, not just a web app that happens to call Apify.

## Actor Responsibilities

- Accept a company name, optional website, and optional category
- Collect website content through `apify/website-content-crawler`
- Collect search-result summaries through `apify/google-search-scraper`
- Collect review snippets through a Trustpilot-compatible actor when available
- Return normalized JSON output that downstream systems can store, embed, or summarize

## Input

See [docs/actor-input-schema.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-input-schema.json).

Core fields:

- `name`
- `website`
- `category`
- `includeWebsite`
- `includeSearch`
- `includeReviews`
- `maxWebsitePages`
- `searchQuery`

## Output

See [docs/actor-output-example.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-output-example.json).

Suggested output shape:

- `competitor`
- `runMeta`
- `items`
- `summary`

## How It Maps To This Repo

- Current scraping logic lives in [lib/apify.ts](/C:/Users/user/Desktop/Apify/scoutiq/lib/apify.ts).
- Current ingestion logic lives in [lib/ingest.ts](/C:/Users/user/Desktop/Apify/scoutiq/lib/ingest.ts).
- Current web app orchestration lives in [app/api/competitors/route.ts](/C:/Users/user/Desktop/Apify/scoutiq/app/api/competitors/route.ts) and [app/api/competitors/[id]/scrape/route.ts](/C:/Users/user/Desktop/Apify/scoutiq/app/api/competitors/[id]/scrape/route.ts).

## Recommended Hackathon Story

Pitch ScoutIQ as two layers:

1. A reusable Apify Actor that gathers structured competitor intelligence.
2. A web application that turns that Actor output into a searchable, chat-driven intelligence workspace.

That makes the Apify integration much easier to defend in judging because the reusable Actor is explicit.

## Next Packaging Step

If you want to publish the Actor after the web app demo is stable:

1. Create a separate Actor repo with `apify create`.
2. Move the collection logic from [lib/apify.ts](/C:/Users/user/Desktop/Apify/scoutiq/lib/apify.ts) into `src/main.ts`.
3. Use [docs/actor-input-schema.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-input-schema.json) as the base `.actor/input_schema.json`.
4. Emit output shaped like [docs/actor-output-example.json](/C:/Users/user/Desktop/Apify/scoutiq/docs/actor-output-example.json).
5. Publish the Actor, then point this app at that Actor as the upstream collector.
