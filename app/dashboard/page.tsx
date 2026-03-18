'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut, useSession } from '@/lib/auth-client';
import dashboardStyles from './dashboard.module.css';

interface Competitor {
  id: string;
  name: string;
  website: string | null;
  customActorId: string | null;
  category: string | null;
  description: string | null;
  status: string | null;
  lastScrapedAt: string | null;
  createdAt: string | null;
  pageCount?: number;
  sourceSummary?: Array<{ source: string; count: number }>;
}

function timeAgo(date: string) {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function Toast({ msg, type }: { msg: string; type: 'success' | 'error' }) {
  return (
    <div className={`toast ${type}`}>
      <span>{type === 'success' ? 'OK' : 'ERR'}</span>
      {msg}
    </div>
  );
}

function AddCompetitorModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (competitor: Competitor) => void;
}) {
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [customActorId, setCustomActorId] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, website, category, customActorId }),
      });

      if (!response.ok) {
        throw new Error((await response.json()).error);
      }

      const competitor = await response.json();
      onAdded(competitor);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add competitor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add competitor</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} type="button">
            X
          </button>
        </div>

        <form onSubmit={handleSubmit} className={dashboardStyles.modalForm}>
          {error && <div className="auth-error">{error}</div>}

          <div className="form-group">
            <label className="input-label">Company name *</label>
            <input
              className="input"
              placeholder="e.g. Stripe"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="input-label">Website URL</label>
            <input
              className="input"
              type="url"
              placeholder="https://stripe.com"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="input-label">Custom Apify Actor</label>
            <input
              className="input"
              placeholder="e.g. your-user/linkedin-jobs-actor"
              value={customActorId}
              onChange={(event) => setCustomActorId(event.target.value)}
            />
            <p className={dashboardStyles.modalHint}>
              Leave this blank for normal websites. Use it only for domain-specific actors.
            </p>
          </div>

          <div className="form-group">
            <label className="input-label">Category</label>
            <input
              className="input"
              placeholder="e.g. Payments, SaaS, E-commerce"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner spinner-sm" />
                  Adding...
                </>
              ) : (
                '+ Add & Scrape'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function statusClass(status: string | null) {
  switch (status) {
    case 'ready':
      return dashboardStyles.statusReady;
    case 'scraping':
      return dashboardStyles.statusScraping;
    case 'error':
      return dashboardStyles.statusError;
    default:
      return '';
  }
}

function statusLabel(status: string | null) {
  if (status === 'scraping') return 'Refreshing';
  if (status === 'ready') return 'Ready';
  if (status === 'error') return 'Needs review';
  return 'Idle';
}

function sourceLabel(source: string) {
  if (source === 'youtube_video') return 'YouTube';
  if (source === 'search') return 'Search';
  if (source === 'website') return 'Website';
  if (source === 'reviews') return 'Reviews';
  if (source === 'news') return 'News';
  return source.replace(/_/g, ' ');
}

function CompetitorCard({
  competitor,
  onDeleted,
  onRescrape,
}: {
  competitor: Competitor;
  onDeleted: (id: string) => void;
  onRescrape: (id: string) => void;
}) {
  const [loading, setLoading] = useState(false);

  const handleRescrape = async () => {
    setLoading(true);
    onRescrape(competitor.id);
    try {
      await fetch(`/api/competitors/${competitor.id}/scrape`, { method: 'POST' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete ${competitor.name}?`)) return;
    await fetch(`/api/competitors/${competitor.id}`, { method: 'DELETE' });
    onDeleted(competitor.id);
  };

  return (
    <article className={`card ${dashboardStyles.card}`}>
      <div className={dashboardStyles.cardTop}>
        <div className={dashboardStyles.scopeAvatar}>{competitor.name[0].toUpperCase()}</div>

        <div className={dashboardStyles.cardIdentity}>
          <div className={dashboardStyles.cardName}>{competitor.name}</div>
          <div className={dashboardStyles.cardCategory}>
            {competitor.category || 'Uncategorized'}
          </div>
        </div>

        <div className={`${dashboardStyles.statusBadge} ${statusClass(competitor.status)}`}>
          <span className={dashboardStyles.statusDot} />
          {statusLabel(competitor.status)}
        </div>
      </div>

      <div className={dashboardStyles.metaList}>
        <div className={dashboardStyles.metaRow}>
          <span className={dashboardStyles.metaLabel}>Site</span>
          {competitor.website ? (
            <a
              href={competitor.website}
              target="_blank"
              rel="noopener noreferrer"
              className={dashboardStyles.metaLink}
            >
              {competitor.website.replace(/^https?:\/\//, '')}
            </a>
          ) : (
            <span>No website added</span>
          )}
        </div>

        {competitor.customActorId && (
          <div className={dashboardStyles.metaRow}>
            <span className={dashboardStyles.metaLabel}>Actor</span>
            <span>{competitor.customActorId}</span>
          </div>
        )}
      </div>

      <div className={dashboardStyles.sourceRow}>
        {(competitor.sourceSummary && competitor.sourceSummary.length > 0 ? competitor.sourceSummary : [
          { source: 'website', count: 0 },
          { source: 'search', count: 0 },
        ]).map((entry) => (
          <span key={entry.source} className={dashboardStyles.sourcePill}>
            {sourceLabel(entry.source)}{entry.count > 0 ? ` · ${entry.count}` : ''}
          </span>
        ))}
      </div>

      <div className={dashboardStyles.cardFoot}>
        <span className={dashboardStyles.scrapeNote}>
          {competitor.pageCount && competitor.pageCount > 0
            ? `${competitor.pageCount} sources stored${competitor.lastScrapedAt ? ` · refreshed ${timeAgo(competitor.lastScrapedAt)}` : ''}`
            : competitor.lastScrapedAt
              ? `Refreshed ${timeAgo(competitor.lastScrapedAt)}`
              : 'Not scraped yet'}
        </span>

        <div className={dashboardStyles.cardActions}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleRescrape}
            disabled={loading || competitor.status === 'scraping'}
            type="button"
          >
            {loading ? <span className="spinner spinner-sm" /> : 'Refresh'}
          </button>

          <Link href={`/chat?competitor=${competitor.id}`} className={`btn btn-primary btn-sm ${dashboardStyles.chatLink}`}>
            Chat
          </Link>

          <Link href={`/dashboard/${competitor.id}`} className="btn btn-secondary btn-sm">
            Details
          </Link>

          <button className={`btn btn-danger btn-sm ${dashboardStyles.deleteButton}`} onClick={handleDelete} type="button">
            Del
          </button>
        </div>
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(true);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!isPending && !session) router.push('/login');
  }, [session, isPending, router]);

  const fetchCompetitors = useCallback(async () => {
    const response = await fetch('/api/competitors');
    if (response.ok) {
      setCompetitors(await response.json());
    } else {
      let message = 'Failed to load competitors';
      try {
        const body = await response.json();
        message = body?.error || message;
      } catch {}
      showToast(message, 'error');
    }
    setLoadingData(false);
  }, []);

  useEffect(() => {
    fetchCompetitors();
  }, [fetchCompetitors]);

  useEffect(() => {
    const hasScraping = competitors.some((competitor) => competitor.status === 'scraping');
    if (!hasScraping) return;

    const interval = setInterval(fetchCompetitors, 5000);
    return () => clearInterval(interval);
  }, [competitors, fetchCompetitors]);

  const handleAdded = (competitor: Competitor) => {
    setCompetitors((previous) => [competitor, ...previous]);
    showToast(`Scraping ${competitor.name} in the background...`);
  };

  const handleDeleted = (id: string) => {
    setCompetitors((previous) => previous.filter((competitor) => competitor.id !== id));
    showToast('Competitor removed');
  };

  const handleRescrape = (id: string) => {
    setCompetitors((previous) =>
      previous.map((competitor) =>
        competitor.id === id ? { ...competitor, status: 'scraping' } : competitor
      )
    );
    showToast('Re-scraping started...');
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  if (isPending || !session) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-base)' }}>
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  const readyCount = competitors.filter((competitor) => competitor.status === 'ready').length;
  const scrapingCount = competitors.filter((competitor) => competitor.status === 'scraping').length;
  const customActorCount = competitors.filter((competitor) => Boolean(competitor.customActorId)).length;

  return (
    <div className={`app-shell ${isPanelOpen ? '' : 'app-shell-panel-collapsed'}`}>
      <aside className="app-side-panel">
        <div className="app-side-panel-header">
          <button
            type="button"
            className="app-panel-toggle"
            onClick={() => setIsPanelOpen((value) => !value)}
            aria-label={isPanelOpen ? 'Close sidebar' : 'Open sidebar'}
            aria-expanded={isPanelOpen}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
              <path d="M9 4.5v15" />
            </svg>
          </button>
        </div>

        <div className={dashboardStyles.scopeHeader}>
          <p className="app-eyebrow">Competitors</p>
          <h2 className="app-page-title">Tracked companies</h2>
          <p className={dashboardStyles.scopeText}>
            Review active competitors, monitor scrape status, and jump into focused conversations.
          </p>
        </div>

        <div className={dashboardStyles.scopeList}>
          {competitors.length === 0 ? (
            <div className="card">
              <p style={{ color: 'var(--text-secondary)' }}>No competitors added yet.</p>
            </div>
          ) : (
            competitors.map((competitor) => (
              <div key={competitor.id} className={dashboardStyles.scopeItem}>
                <div className={dashboardStyles.scopeAvatar}>{competitor.name[0].toUpperCase()}</div>
                <div className={dashboardStyles.scopeMeta}>
                  <span className={dashboardStyles.scopeName}>{competitor.name}</span>
                  <span className={dashboardStyles.scopeCategory}>
                    {competitor.category || statusLabel(competitor.status)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className={dashboardStyles.scopeFooter}>
          <span>{competitors.length} total</span>
          <Link href="/chat" className={dashboardStyles.scopeFooterLink}>
            Open chat
          </Link>
        </div>
      </aside>
      {isPanelOpen && <button type="button" className="app-panel-backdrop" onClick={() => setIsPanelOpen(false)} aria-label="Close sidebar" />}

      <main className="app-main">
        <header className="app-header">
          <div>
            {!isPanelOpen && (
              <button
                type="button"
                className="app-panel-reopen"
                onClick={() => setIsPanelOpen(true)}
                aria-label="Open sidebar"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
                  <path d="M9 4.5v15" />
                </svg>
              </button>
            )}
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

        <section className={dashboardStyles.workspaceBody}>
          <div className={dashboardStyles.summaryBar}>
            <div className={dashboardStyles.summaryCard}>
              <div className={dashboardStyles.summaryLabel}>Tracked</div>
              <div className={dashboardStyles.summaryValue}>{competitors.length}</div>
              <div className={dashboardStyles.summaryNote}>Competitors in this workspace</div>
            </div>
            <div className={dashboardStyles.summaryCard}>
              <div className={dashboardStyles.summaryLabel}>Ready</div>
              <div className={dashboardStyles.summaryValue}>{readyCount}</div>
              <div className={dashboardStyles.summaryNote}>Available for chat and analysis</div>
            </div>
            <div className={dashboardStyles.summaryCard}>
              <div className={dashboardStyles.summaryLabel}>Custom actors</div>
              <div className={dashboardStyles.summaryValue}>{customActorCount}</div>
              <div className={dashboardStyles.summaryNote}>
                {scrapingCount > 0 ? `${scrapingCount} refreshing now` : 'No active refresh jobs'}
              </div>
            </div>
          </div>

          <div className={dashboardStyles.contentWrap}>
            <div className={dashboardStyles.contentHeader}>
              <div>
                <h2 className={dashboardStyles.contentTitle}>Competitive landscape</h2>
                <p className={dashboardStyles.contentSubtitle}>
                  Keep the dashboard clean and actionable: refresh sources, review coverage, and jump directly into analysis.
                </p>
              </div>

              <button type="button" className={`btn btn-primary ${dashboardStyles.addButton}`} onClick={() => setShowModal(true)}>
                + Add Competitor
              </button>
            </div>

            {loadingData ? (
              <div className={dashboardStyles.emptyState}>
                <div className={dashboardStyles.emptyInner}>
                  <span className="spinner spinner-lg" />
                  <p className={dashboardStyles.emptyText} style={{ marginTop: '16px' }}>
                    Loading competitors...
                  </p>
                </div>
              </div>
            ) : competitors.length === 0 ? (
              <div className={dashboardStyles.emptyState}>
                <div className={dashboardStyles.emptyInner}>
                  <div className={dashboardStyles.emptyKicker}>Workspace</div>
                  <h3 className={dashboardStyles.emptyTitle}>No competitors yet</h3>
                  <p className={dashboardStyles.emptyText}>
                    Add your first competitor to start collecting live company, market, and search intelligence.
                  </p>
                  <button type="button" className={`btn btn-primary ${dashboardStyles.emptyAction}`} onClick={() => setShowModal(true)}>
                    + Add Competitor
                  </button>
                </div>
              </div>
            ) : (
              <div className={dashboardStyles.grid}>
                {competitors.map((competitor) => (
                  <CompetitorCard
                    key={competitor.id}
                    competitor={competitor}
                    onDeleted={handleDeleted}
                    onRescrape={handleRescrape}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {showModal && <AddCompetitorModal onClose={() => setShowModal(false)} onAdded={handleAdded} />}
      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}
