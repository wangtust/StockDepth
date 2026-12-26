import type { NextConfig } from 'next';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const nextConfig: NextConfig = {
  distDir: process.env.STOCKDEPTH_NEXT_DIST_DIR || (process.env.NODE_ENV === 'development' ? '.next-dev' : '.next'),
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  experimental: { cpus: 1 },
  // Same-origin proxy: client bundles keep calling /api/*, the standalone
  // backend service owns the implementation.
  async rewrites() {
    const backend = (process.env.STOCKDEPTH_BACKEND_URL || 'http://127.0.0.1:8009').replace(/\/$/, '');
    return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
  }
};

export default nextConfig;
