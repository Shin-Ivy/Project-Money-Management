import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@cash-journal/shared'],
  serverExternalPackages: ['sharp', 'pg'],
};

export default nextConfig;
