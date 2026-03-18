'use client';

import { Fragment, useState, useEffect, useRef, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signOut, useSession } from '@/lib/auth-client';
import chatStyles from './chat.module.css';

interface Competitor {
  id: string;
  name: string;
  status: string | null;
  category: string | null;
  website?: string | null;
  lastScrapedAt?: string | null;
  pageCount?: number;
  sourceSummary?: Array<{ source: string; count: number }>;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}

type ParsedLink = {
  label: string;
  url: string;
};

type ChatErrorPayload = {
  type?: string;
  code?: string;
  message?: string;
};

const EMPTY_ASSISTANT_FALLBACK = 'Warning: No response was generated. Check your OpenRouter credits or try a shorter question.';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s]+|\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);

  return parts.map((part, index) => {
    const markdownLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (markdownLink) {
      return (
        <a key={index} href={markdownLink[2]} target="_blank" rel="noreferrer" className={chatStyles.inlineLink}>
          {markdownLink[1]}
        </a>
      );
    }

    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a key={index} href={part} target="_blank" rel="noreferrer" className={chatStyles.inlineLink}>
          {part}
        </a>
      );
    }

    const strong = part.match(/^\*\*([^*]+)\*\*$/);
    if (strong) return <strong key={index}>{strong[1]}</strong>;

    const code = part.match(/^`([^`]+)`$/);
    if (code) return <code key={index}>{code[1]}</code>;

    return <Fragment key={index}>{part}</Fragment>;
  });
}

function extractLink(text: string): ParsedLink | null {
  const markdownLink = text.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);
  if (markdownLink) {
    return { label: markdownLink[1], url: markdownLink[2] };
  }

  const plainLink = text.match(/https?:\/\/[^\s]+/);
  if (!plainLink) return null;

  return {
    label: plainLink[0],
    url: plainLink[0],
  };
}

function getYouTubeThumbnail(url: string): string | null {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace(/^www\./, '');
    let videoId: string | null = null;

    if (hostname === 'youtu.be') {
      videoId = parsed.pathname.slice(1);
    } else if (hostname.endsWith('youtube.com')) {
      videoId = parsed.searchParams.get('v');
    }

    return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;
  } catch {
    return null;
  }
}

function getSourceLabel(text: string): string | null {
  const sourceMatch = text.match(/\bSource:\s*([a-z_]+)/i);
  return sourceMatch ? sourceMatch[1].toLowerCase() : null;
}

function isMarkdownTable(block: string): boolean {
  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  return (
    lines.length >= 2 &&
    lines.every((line) => line.includes('|')) &&
    /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[1])
  );
}

function renderTable(block: string, key: number) {
  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  const rows = lines.map((line) =>
    line
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim())
  );

  const [header, , ...body] = rows;

  return (
    <div key={key} className={chatStyles.tableWrap}>
      <table className={chatStyles.resultTable}>
        <thead>
          <tr>
            {header.map((cell, index) => (
              <th key={index}>{renderInline(cell)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{renderInline(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderResultCard(lines: string[], key: number) {
  const primary = lines[0];
  const link = extractLink(lines.join('\n'));
  const thumbnail = link ? getYouTubeThumbnail(link.url) : null;
  const source = getSourceLabel(lines.join('\n'));
  const detailLines = lines.slice(1).filter((line) => !/^Source:\s*/i.test(line));

  return (
    <article key={key} className={chatStyles.resultCard}>
      {thumbnail && (
        <div className={chatStyles.resultThumbWrap}>
          <img src={thumbnail} alt="" className={chatStyles.resultThumb} />
        </div>
      )}

      <div className={chatStyles.resultCardBody}>
        <p className={chatStyles.resultTitle}>{renderInline(primary)}</p>

        {link && (
          <p className={chatStyles.resultLink}>
            <a href={link.url} target="_blank" rel="noreferrer" className={chatStyles.inlineLink}>
              {link.url}
            </a>
          </p>
        )}

        {detailLines.length > 0 && (
          <div className={chatStyles.resultMeta}>
            {detailLines.map((line, index) => (
              <p key={index} className={chatStyles.resultText}>
                {renderInline(line)}
              </p>
            ))}
          </div>
        )}

        {source && <span className={chatStyles.sourceBadge}>{source}</span>}
      </div>
    </article>
  );
}

function renderAssistantContent(text: string) {
  const blocks = text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, blockIndex) => {
    if (isMarkdownTable(block)) {
      return renderTable(block, blockIndex);
    }

    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    const headingMatch = lines[0].match(/^(?:##?\s*)?([A-Z][A-Za-z\s]+):?$/);
    if (headingMatch && lines.length > 1) {
      const bodyLines = lines.slice(1);
      return (
        <section key={blockIndex} className={chatStyles.assistantSection}>
          <h3 className={chatStyles.assistantSectionTitle}>{headingMatch[1]}</h3>
          <div className={chatStyles.assistantSectionBody}>{renderAssistantContent(bodyLines.join('\n\n'))}</div>
        </section>
      );
    }

    const isList = lines.every((line) => /^([-*]|\d+\.)\s+/.test(line));
    if (isList) {
      const ordered = lines.every((line) => /^\d+\.\s+/.test(line));
      const ListTag = ordered ? 'ol' : 'ul';
      return (
        <ListTag key={blockIndex} className={ordered ? chatStyles.orderedList : chatStyles.unorderedList}>
          {lines.map((line, lineIndex) => (
            <li key={lineIndex}>{renderInline(line.replace(/^([-*]|\d+\.)\s+/, ''))}</li>
          ))}
        </ListTag>
      );
    }

    if (/^\d+\.\s+/.test(lines[0])) {
      return (
        <div key={blockIndex} className={chatStyles.resultList}>
          {block
            .split(/\n(?=\d+\.\s+)/)
            .map((item, index) => item.trim())
            .filter(Boolean)
            .map((item, index) => {
              const itemLines = item.split('\n').map((line) => line.trim()).filter(Boolean);
              return renderResultCard(itemLines, index);
            })}
        </div>
      );
    }

    if (lines.length === 1 && /^https?:\/\//.test(lines[0])) {
      return (
        <p key={blockIndex} className={chatStyles.resultLink}>
          {renderInline(lines[0])}
        </p>
      );
    }

    return (
      <p key={blockIndex} className={chatStyles.assistantParagraph}>
        {lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {lineIndex > 0 && <br />}
            {renderInline(line)}
          </Fragment>
        ))}
      </p>
    );
  });
}

function ChatPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isPending && !session) router.push('/login');
  }, [session, isPending, router]);

  useEffect(() => {
    fetch('/api/competitors')
      .then(async (response) => {
        if (!response.ok) {
          let message = 'Failed to load competitors.';
          try {
            const body = await response.json();
            message = body?.error || message;
          } catch {}
          throw new Error(message);
        }

        return response.json();
      })
      .then((data: Competitor[]) => {
        setCompetitors(data);
        const preselect = searchParams.get('competitor');
        if (preselect && data.find((competitor) => competitor.id === preselect)) {
          setSelectedIds(new Set([preselect]));
        }
      })
      .catch((error) => {
        console.error(error);
        setCompetitors([]);
      });
  }, [searchParams]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [input]);

  const selectedCompetitors = competitors.filter((competitor) => selectedIds.has(competitor.id));

  const formatSourceLabel = (source: string) => {
    if (source === 'youtube_video') return 'YouTube';
    if (source === 'search') return 'Search';
    if (source === 'website') return 'Website';
    if (source === 'reviews') return 'Reviews';
    if (source === 'news') return 'News';
    return source.replace(/_/g, ' ');
  };

  const toggleCompetitor = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const sendMessage = useCallback(async () => {
    if (!input.trim() || streaming) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: input.trim() };
    const assistantId = (Date.now() + 1).toString();
    const assistantMsg: Message = { id: assistantId, role: 'assistant', content: '', streaming: true };

    setMessages((previous) => [...previous, userMsg, assistantMsg]);
    setInput('');
    setStreaming(true);

    const history = [...messages, userMsg].map((message) => ({ role: message.role, content: message.content }));

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, competitorIds: Array.from(selectedIds) }),
      });

      if (!response.ok) {
        let errorMessage = 'Stream failed';
        try {
          const errorBody = await response.json();
          errorMessage = errorBody?.details?.message || errorBody?.error || errorMessage;
        } catch {}
        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error('Stream failed');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;

          const data = line.slice(6);
          if (data === '[DONE]') break;

          try {
            const parsed = JSON.parse(data);

            if (parsed.error) {
              const payload = parsed.error as ChatErrorPayload;
              streamError = payload.message || 'Something went wrong. Please try again.';
              break;
            }

            if (parsed.content) {
              setMessages((previous) =>
                previous.map((message) =>
                  message.id === assistantId
                    ? { ...message, content: message.content + parsed.content }
                    : message
                )
              );
            }
          } catch {}
        }

        if (streamError) break;
      }

      if (streamError) {
        throw new Error(streamError);
      }

      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId && !message.content.trim()
            ? { ...message, content: EMPTY_ASSISTANT_FALLBACK }
            : message
        )
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
      setMessages((previous) =>
        previous.map((chatMessage) =>
          chatMessage.id === assistantId
            ? { ...chatMessage, content: `Warning: ${message}` }
            : chatMessage
        )
      );
    } finally {
      setMessages((previous) =>
        previous.map((chatMessage) =>
          chatMessage.id === assistantId
            ? { ...chatMessage, streaming: false }
            : chatMessage
        )
      );
      setStreaming(false);
    }
  }, [input, messages, selectedIds, streaming]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  if (isPending || !session) {
    return (
      <div className={chatStyles.loadingScreen}>
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  return (
    <div className={`app-shell ${isPanelOpen ? '' : 'app-shell-panel-collapsed'}`}>
      <aside className={`app-side-panel ${chatStyles.scopePanel}`}>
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

        <div className={chatStyles.scopeHeader}>
          <p className={chatStyles.scopeEyebrow}>Competitors</p>
          <h2 className={chatStyles.scopeTitle}>Scope the conversation</h2>
          <p className={chatStyles.scopeText}>Choose which companies the chat should use for context.</p>
        </div>

        <div className={chatStyles.scopeList}>
          {competitors.length === 0 ? (
            <div className={chatStyles.scopeEmpty}>
              <p>No competitors added yet.</p>
              <Link href="/dashboard" className={chatStyles.scopeAction}>
                Go to dashboard
              </Link>
            </div>
          ) : (
            competitors.map((competitor) => {
              const selected = selectedIds.has(competitor.id);

              return (
                <button
                  key={competitor.id}
                  type="button"
                  className={`${chatStyles.scopeItem} ${selected ? chatStyles.scopeItemSelected : ''}`}
                  onClick={() => toggleCompetitor(competitor.id)}
                >
                  <div className={chatStyles.scopeAvatar}>
                    {competitor.name.charAt(0).toUpperCase()}
                  </div>

                  <div className={chatStyles.scopeMeta}>
                    <span className={chatStyles.scopeName}>{competitor.name}</span>
                    <span className={chatStyles.scopeCategory}>
                      {competitor.pageCount && competitor.pageCount > 0
                        ? `${competitor.pageCount} sources · ${competitor.category || competitor.status || 'Competitor'}`
                        : competitor.category || competitor.status || 'Competitor'}
                    </span>
                  </div>

                  <span className={`${chatStyles.scopeMark} ${selected ? chatStyles.scopeMarkSelected : ''}`} aria-hidden="true" />
                </button>
              );
            })
          )}
        </div>

        <div className={chatStyles.scopeFooter}>
          <span>{selectedIds.size} selected</span>
          <Link href="/dashboard" className={chatStyles.scopeFooterLink}>
            Manage list
          </Link>
        </div>
      </aside>
      {isPanelOpen && <button type="button" className="app-panel-backdrop" onClick={() => setIsPanelOpen(false)} aria-label="Close sidebar" />}

      <main className={chatStyles.workspace}>
        <header className={chatStyles.workspaceHeader}>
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
            <Link href="/dashboard" className="app-top-nav-link">
              Dashboard
            </Link>
            <Link href="/chat" className="app-top-nav-link app-top-nav-link-active">
              Chat
            </Link>
          </nav>

          <div className={chatStyles.workspaceActions}>
            <button type="button" className={chatStyles.accountButton} onClick={handleSignOut}>
              {session.user.name?.[0]?.toUpperCase() || 'U'}
            </button>
          </div>
        </header>

        <section className={chatStyles.workspaceBody}>
          <div className={chatStyles.selectedBar}>
            {selectedCompetitors.length > 0 ? (
              selectedCompetitors.map((competitor) => (
                <div key={competitor.id} className={chatStyles.selectedInfoCard}>
                  <span className={chatStyles.selectedChip}>{competitor.name}</span>
                  <span className={chatStyles.selectedMeta}>
                    {competitor.status === 'scraping'
                      ? 'Refreshing now'
                      : competitor.lastScrapedAt
                        ? `Updated ${new Date(competitor.lastScrapedAt).toLocaleDateString()}`
                        : 'No scrape yet'}
                  </span>
                  {competitor.sourceSummary && competitor.sourceSummary.length > 0 && (
                    <div className={chatStyles.selectedSources}>
                      {competitor.sourceSummary.slice(0, 3).map((entry) => (
                        <span key={entry.source} className={chatStyles.selectedSourceBadge}>
                          {formatSourceLabel(entry.source)} · {entry.count}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <span className={chatStyles.selectedHint}>Select at least one competitor to focus the chat.</span>
            )}
          </div>

          {messages.length === 0 ? (
            <div className={chatStyles.emptyCanvas}>
              <div className={chatStyles.emptyInner}>
                <h2 className={chatStyles.emptyTitle}>What are you working on?</h2>
                <p className={chatStyles.emptySubtitle}>
                  Ask about pricing, product changes, customer complaints, hiring, launches, or recent market moves.
                </p>

                <div className={chatStyles.composerDock}>
                  <div className={chatStyles.composerShell}>
                    <button type="button" className={chatStyles.composerUtility} onClick={() => router.push('/dashboard')} aria-label="Open dashboard">
                      +
                    </button>

                    <textarea
                      ref={textareaRef}
                      className={chatStyles.composerInput}
                      rows={1}
                      value={input}
                      onChange={(event) => setInput(event.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={selectedIds.size > 0 ? 'Ask anything about the selected competitors' : 'Select competitors first, then ask anything'}
                      disabled={streaming}
                    />

                    <div className={chatStyles.composerRight}>
                      {streaming && (
                        <span className={chatStyles.streamingLabel}>
                          <span className={chatStyles.streamingDot} />
                          Thinking
                        </span>
                      )}

                      <button
                        type="button"
                        className={chatStyles.sendButton}
                        onClick={sendMessage}
                        disabled={streaming || !input.trim() || selectedIds.size === 0}
                        aria-label="Send message"
                      >
                        {streaming ? (
                          <span className="spinner spinner-sm" />
                        ) : (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12h14" />
                            <path d="m12 5 7 7-7 7" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className={chatStyles.thread}>
                {messages.map((message) => (
                  <article
                    key={message.id}
                    className={`${chatStyles.messageRow} ${message.role === 'user' ? chatStyles.messageRowUser : chatStyles.messageRowAssistant}`}
                  >
                    <div className={chatStyles.messageLabel}>
                      {message.role === 'assistant' ? 'ScoutIQ' : 'You'}
                    </div>

                    {message.streaming && !message.content ? (
                      <div className={chatStyles.messageTyping}>
                        <span />
                        <span />
                        <span />
                      </div>
                    ) : (
                      <div className={`${chatStyles.messageBody} ${message.role === 'user' ? chatStyles.messageBodyUser : chatStyles.messageBodyAssistant}`}>
                        {message.role === 'assistant' ? renderAssistantContent(message.content) : message.content}
                      </div>
                    )}
                  </article>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className={chatStyles.threadComposerWrap}>
                <div className={chatStyles.composerShell}>
                  <button type="button" className={chatStyles.composerUtility} onClick={() => router.push('/dashboard')} aria-label="Open dashboard">
                    +
                  </button>

                  <textarea
                    ref={textareaRef}
                    className={chatStyles.composerInput}
                    rows={1}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={selectedIds.size > 0 ? 'Ask a follow-up question' : 'Select competitors first, then ask anything'}
                    disabled={streaming}
                  />

                  <div className={chatStyles.composerRight}>
                    {streaming && (
                      <span className={chatStyles.streamingLabel}>
                        <span className={chatStyles.streamingDot} />
                        Thinking
                      </span>
                    )}

                    <button
                      type="button"
                      className={chatStyles.sendButton}
                      onClick={sendMessage}
                      disabled={streaming || !input.trim() || selectedIds.size === 0}
                      aria-label="Send message"
                    >
                      {streaming ? (
                        <span className="spinner spinner-sm" />
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12h14" />
                          <path d="m12 5 7 7-7 7" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={(
        <div className={chatStyles.loadingScreen}>
          <span className="spinner spinner-lg" />
        </div>
      )}
    >
      <ChatPageInner />
    </Suspense>
  );
}
