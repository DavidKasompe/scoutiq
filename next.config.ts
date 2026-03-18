import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['postgres', 'pg', 'apify-client', '@mastra/core'],
};

export default nextConfig;
