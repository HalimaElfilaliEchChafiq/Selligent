import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@selligent/shared'],
  turbopack: {
    root: '../../',
  },
};

export default nextConfig;
