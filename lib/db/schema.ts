import { pgTable, text, timestamp, boolean, vector, index } from 'drizzle-orm/pg-core';

// Users table (managed by BetterAuth)
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
});

export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const verifications = pgTable('verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Competitors — what the user is tracking
export const competitors = pgTable('competitors', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  website: text('website'),
  customActorId: text('custom_actor_id'),
  category: text('category'),
  description: text('description'),
  status: text('status').default('idle'), // 'idle' | 'scraping' | 'ready' | 'error'
  lastScrapedAt: timestamp('last_scraped_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Scraped pages — raw content from Apify
export const scrapedPages = pgTable('scraped_pages', {
  id: text('id').primaryKey(),
  competitorId: text('competitor_id').notNull().references(() => competitors.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  url: text('url').notNull(),
  title: text('title'),
  content: text('content').notNull(),
  source: text('source').notNull(), // 'website' | 'news' | 'reviews' | 'search'
  scrapedAt: timestamp('scraped_at').defaultNow(),
});

// Knowledge chunks — embedded chunks for RAG
export const knowledgeChunks = pgTable('knowledge_chunks', {
  id: text('id').primaryKey(),
  pageId: text('page_id').notNull().references(() => scrapedPages.id, { onDelete: 'cascade' }),
  competitorId: text('competitor_id').notNull().references(() => competitors.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  chunk: text('chunk').notNull(),
  embedding: vector('embedding', { dimensions: 1536 }),
  createdAt: timestamp('created_at').defaultNow(),
}, (table) => ({
  embeddingIdx: index('knowledge_chunks_embedding_idx').using('hnsw', table.embedding.op('vector_cosine_ops')),
}));

export type Competitor = typeof competitors.$inferSelect;
export type NewCompetitor = typeof competitors.$inferInsert;
export type ScrapedPage = typeof scrapedPages.$inferSelect;
export type KnowledgeChunk = typeof knowledgeChunks.$inferSelect;
