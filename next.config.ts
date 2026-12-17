import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Лого, тоглогчийн зураг upload хийхэд server action-ийн body хязгаарыг нэмэгдүүлнэ
  experimental: {
    serverActions: { bodySizeLimit: '10mb' },
  },
  // exceljs нь node-only сан — bundle хийхгүй
  serverExternalPackages: ['exceljs', 'pg'],
  // Supabase CA-г serverless функцэд багтаана (src/lib/postgres.ts уншина)
  outputFileTracingIncludes: {
    '/**': ['./database/certs/supabase-ca.crt'],
    // FB постерийн фонт (src/app/api/fb-posts/image уншина)
    '/api/fb-posts/image': ['./assets/fonts/*.ttf'],
    '/api/fb-posts/render': ['./assets/fonts/*.ttf'],
  },
  poweredByHeader: false,
};

export default nextConfig;
