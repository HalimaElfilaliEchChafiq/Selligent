import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@selligent/shared'],
  turbopack: {
    root: '../../',
  },
};

export default nextConfig;
