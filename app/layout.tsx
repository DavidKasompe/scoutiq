import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ScoutIQ | Competitive Intelligence Workspace',
  description:
    'ScoutIQ is a competitive intelligence workspace powered by live web data, Apify scraping, and chat-based analysis.',
  keywords: ['competitive intelligence', 'apify', 'market research', 'competitor analysis', 'web data'],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
