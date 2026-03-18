'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/auth-client';
import styles from './marketing.module.css';

const workflowSteps = [
  {
    step: '01',
    title: 'Connect the websites that matter',
    body: 'Track any company domain, plug in a custom Apify Actor for harder targets, and keep collection scoped to the competitors you actually care about.',
  },
  {
    step: '02',
    title: 'Collect live web data with Apify',
    body: 'ScoutIQ runs Apify-powered crawls to pull fresh pages, search results, and site updates into a single competitor record.',
  },
  {
    step: '03',
    title: 'Ask better questions in chat',
    body: 'Move from raw pages to usable intelligence with grounded answers, fast comparisons, and a workflow your team can actually demo.',
  },
];

const featureCards = [
  {
    eyebrow: 'Live collection',
    title: 'Apify-native monitoring',
    body: 'Use Apify website crawlers, domain-specific Actors, and fallback collection paths without leaving the product.',
  },
  {
    eyebrow: 'Focused retrieval',
    title: 'Competitor-scoped chat',
    body: 'Ask questions against one company or a selected group so the answers stay narrow, relevant, and easier to trust.',
  },
  {
    eyebrow: 'Operator workflow',
    title: 'Built for repeated research',
    body: 'Refresh sources, inspect tracked companies, and move between dashboard and chat without the product feeling like a demo toy.',
  },
  {
    eyebrow: 'Hackathon-ready',
    title: 'Strong Apify story',
    body: 'The value proposition is explicit: live web data from Apify, structured analysis, and a polished interface for decision-making.',
  },
];

const useCases = [
  {
    title: 'Competitive research',
    body: 'Track pricing pages, launch messaging, product updates, hiring signals, and content shifts as they happen.',
  },
  {
    title: 'Sales preparation',
    body: 'Turn scattered public information into a usable briefing before calls, outreach, or market reviews.',
  },
  {
    title: 'Founders and operators',
    body: 'Keep a current view of adjacent products without manually revisiting the same websites every week.',
  },
];

export default function LandingPage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!isPending && session) {
      router.push('/dashboard');
    }
  }, [isPending, router, session]);

  if (isPending) {
    return (
      <div className={styles.loadingShell}>
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  if (session) return null;

  return (
    <div className={styles.page}>
      <div className={styles.backgroundGlow} />

      <header className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark}>S</span>
        </Link>

        <nav className={styles.navLinks} aria-label="Landing page">
          <a href="#product">Product</a>
          <a href="#features">Features</a>
          <a href="#workflow">Workflow</a>
          <a href="#use-cases">Use cases</a>
          <a href="#footer">About</a>
        </nav>

        <div className={styles.navActions}>
          <Link href="/login" className={styles.navLogin}>
            Log in
          </Link>
          <Link href="/signup" className={styles.navSignup}>
            Sign up
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <section id="product" className={styles.hero}>
          <div className={styles.heroAnnouncement}>
            <span className={styles.heroAnnouncementDot} />
            <span>Powered by Apify live web data</span>
          </div>

          <div className={styles.heroCopy}>
            <h1>
              Track competitors
              <span> with live web data.</span>
            </h1>
            <p>
              ScoutIQ gives teams a cleaner way to monitor websites, search results, hiring signals, and video content, then turn that data into grounded answers inside one workspace.
            </p>

            <div className={styles.heroActions}>
              <Link href="/login" className={styles.primaryCta}>
                Log in
              </Link>
              <Link href="/signup" className={styles.secondaryCta}>
                Start free
              </Link>
            </div>
          </div>

          <div className={styles.heroStrip}>
            <article className={styles.metricCard}>
              <span>Collection layer</span>
              <strong>Apify-powered</strong>
              <p>Website crawlers, custom Actors, and fallback search collection in one flow.</p>
            </article>
            <article className={styles.metricCard}>
              <span>Workspace</span>
              <strong>Dashboard + chat</strong>
              <p>Track companies visually, then ask structured questions against the data.</p>
            </article>
            <article className={styles.metricCard}>
              <span>Output</span>
              <strong>Usable intelligence</strong>
              <p>Links, findings, comparisons, and source-backed answers built for decisions.</p>
            </article>
          </div>
        </section>

        <section id="workflow" className={styles.section}>
          <div className={styles.sectionHeading}>
            <span>How it works</span>
            <h2>A clearer path from website to insight</h2>
            <p>
              The product flow is simple on purpose: collect live data, store it cleanly, and make it easy to interrogate without leaving the interface.
            </p>
          </div>

          <div className={styles.workflowGrid}>
            {workflowSteps.map((item) => (
              <article key={item.step} className={styles.workflowCard}>
                <span>{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="features" className={styles.section}>
          <div className={styles.sectionHeading}>
            <span>Why teams use it</span>
            <h2>Research tooling that stays product-focused</h2>
            <p>
              ScoutIQ is designed to look and behave like a real product, not a stitched-together crawler dashboard.
            </p>
          </div>

          <div className={styles.featureGrid}>
            {featureCards.map((feature) => (
              <article key={feature.title} className={styles.featureCard}>
                <span>{feature.eyebrow}</span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="use-cases" className={styles.section}>
          <div className={styles.sectionHeading}>
            <span>Use cases</span>
            <h2>Made for practical intelligence work</h2>
            <p>
              The product is broad enough to handle different markets, but specific enough to tell a credible Apify story.
            </p>
          </div>

          <div className={styles.useCaseGrid}>
            {useCases.map((item) => (
              <article key={item.title} className={styles.useCaseCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.ctaSection}>
          <div className={styles.ctaCard}>
            <span>Ready to explore the app?</span>
            <h2>Log in and start tracking live competitor signals.</h2>
            <p>
              ScoutIQ pairs Apify-backed collection with a cleaner workspace for monitoring, comparing, and asking better questions.
            </p>
            <Link href="/login" className={styles.primaryCta}>
              Log in
            </Link>
          </div>
        </section>
      </main>

      <footer id="footer" className={styles.footer}>
        <div className={styles.footerBrand}>
          <span className={styles.brandMark}>S</span>
          <div>
            <strong>ScoutIQ</strong>
            <p>Competitive intelligence powered by Apify and structured for teams.</p>
          </div>
        </div>

        <div className={styles.footerLinks}>
          <a href="#features">Features</a>
          <a href="#workflow">How it works</a>
          <a href="#use-cases">Use cases</a>
          <Link href="/login">Log in</Link>
        </div>
      </footer>
    </div>
  );
}
