import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ScoutIQ — Competitive Intelligence Agent',
  description: 'Autonomous competitive intelligence powered by live web data. Track competitors, monitor pricing, and surface insights — all in real time.',
  keywords: 'competitive intelligence, AI agent, market research, competitor analysis',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
