'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { signOut, useSession } from '@/lib/auth-client';
import styles from './detail.module.css';

type CompetitorDetail = {
  id: string;
  name: string;
  website: string | null;
  customActorId: string | null;
  category: string | null;
  description: string | null;
  status: string | null;
  lastScrapedAt: string | null;
  pageCount: number;
  sourceSummary: Array<{ source: string; count: number }>;
  recentPages: Array<{
    id: string;
    title: string | null;
    url: string;
    source: string;
    scrapedAt: string | null;
  }>;
};

function timeAgo(date: string | null) {
  if (!date) return 'No scrape yet';
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function sourceLabel(source: string) {
  if (source === 'youtube_video') return 'YouTube';
  if (source === 'search') return 'Search';
  if (source === 'website') return 'Website';
  if (source === 'reviews') return 'Reviews';
  if (source === 'news') return 'News';
  return source.replace(/_/g, ' ');
}

export default function CompetitorDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [detail, setDetail] = useState<CompetitorDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isPending && !session) router.push('/login');
  }, [isPending, router, session]);

  useEffect(() => {
    if (!params?.id || !session) return;

    fetch(`/api/competitors/${params.id}`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Failed to load competitor details.');
        }
        return response.json();
      })
      .then((data: CompetitorDetail) => setDetail(data))
      .catch((error) => console.error(error))
      .finally(() => setLoading(false));
  }, [params?.id, session]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  if (isPending || !session || loading) {
    return (
      <div className={styles.page} style={{ display: 'grid', placeItems: 'center' }}>
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className={styles.page} style={{ display: 'grid', placeItems: 'center' }}>
        <div className={styles.empty}>Competitor details are unavailable.</div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className="app-header">
        <div>
          <Link href="/dashboard" className="app-panel-reopen" aria-label="Back to dashboard">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
        </div>

        <nav className="app-top-nav" aria-label="Primary">
          <Link href="/dashboard" className="app-top-nav-link app-top-nav-link-active">
            Dashboard
          </Link>
          <Link href="/chat" className="app-top-nav-link">
            Chat
          </Link>
        </nav>

        <div className="app-header-actions">
          <button type="button" className="app-account-badge" onClick={handleSignOut}>
            {session.user.name?.[0]?.toUpperCase() || 'U'}
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.header}>
          <div>
            <div className={styles.eyebrow}>Competitor detail</div>
            <h1 className={styles.title}>{detail.name}</h1>
            <p className={styles.subtitle}>
              Review source coverage, recent scraped pages, and current refresh state before jumping into chat.
            </p>
          </div>

          <div className={styles.headerActions}>
            <Link href={`/chat?competitor=${detail.id}`} className="btn btn-primary">
              Open in chat
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                await fetch(`/api/competitors/${detail.id}/scrape`, { method: 'POST' });
                router.refresh();
              }}
            >
              Refresh sources
            </button>
          </div>
        </div>

        <section className={styles.summaryGrid}>
          <article className={styles.summaryCard}>
            <div className={styles.summaryLabel}>Status</div>
            <div className={styles.summaryValue}>{detail.status || 'idle'}</div>
            <div className={styles.summaryNote}>Last updated {timeAgo(detail.lastScrapedAt)}</div>
          </article>
          <article className={styles.summaryCard}>
            <div className={styles.summaryLabel}>Stored sources</div>
            <div className={styles.summaryValue}>{detail.pageCount}</div>
            <div className={styles.summaryNote}>Pages and result records available for retrieval</div>
          </article>
          <article className={styles.summaryCard}>
            <div className={styles.summaryLabel}>Source types</div>
            <div className={styles.summaryValue}>{detail.sourceSummary.length}</div>
            <div className={styles.summaryNote}>Unique source channels currently represented</div>
          </article>
        </section>

        <section className={styles.contentGrid}>
          <aside className={styles.panel}>
            <h2 className={styles.panelTitle}>Source breakdown</h2>
            <p className={styles.panelText}>See where the current competitor context is coming from.</p>

            {detail.sourceSummary.length > 0 ? (
              <div className={styles.sourceList}>
                {detail.sourceSummary.map((entry) => (
                  <div key={entry.source} className={styles.sourceRow}>
                    <span className={styles.sourceName}>{sourceLabel(entry.source)}</span>
                    <span className={styles.sourceCount}>{entry.count} records</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>No sources stored yet for this competitor.</div>
            )}

            <div className={styles.detailList}>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Website</span>
                <span className={styles.detailValue}>{detail.website || 'Not set'}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Category</span>
                <span className={styles.detailValue}>{detail.category || 'Uncategorized'}</span>
              </div>
              {detail.customActorId && (
                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>Custom actor</span>
                  <span className={styles.detailValue}>{detail.customActorId}</span>
                </div>
              )}
            </div>
          </aside>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Recent source records</h2>
            <p className={styles.panelText}>The latest stored pages and search results available for retrieval and chat.</p>

            {detail.recentPages.length > 0 ? (
              <div className={styles.pageList}>
                {detail.recentPages.map((page) => (
                  <article key={page.id} className={styles.pageCard}>
                    <div className={styles.pageTitle}>{page.title || page.url}</div>
                    <a href={page.url} target="_blank" rel="noreferrer" className={styles.pageUrl}>
                      {page.url}
                    </a>
                    <div className={styles.pageMeta}>
                      <span className={styles.metaPill}>{sourceLabel(page.source)}</span>
                      <span className={styles.metaPill}>{timeAgo(page.scrapedAt)}</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>No pages have been stored yet for this competitor.</div>
            )}
          </section>
        </section>
      </main>
    </div>
  );
}
