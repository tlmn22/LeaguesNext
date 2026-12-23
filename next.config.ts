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
    // Тоглолтын OG зураг (src/lib/og.ts уншина)
    '/match/**': ['./assets/fonts/oswald-700.ttf', './assets/fonts/manrope-800.ttf'],
  },
  poweredByHeader: false,
  // Нийтийн хуудсуудыг Vercel CDN 60 секунд кэшилнэ (хэрэглэгчээс хамааралгүй — cookie уншдаггүй).
  // Next динамик хуудасны Cache-Control-ыг дардаг тул Vercel-ийн өөрийн толгойг ашиглана;
  // хөтөч кэшлэхгүй. Query (?s=...) кэшийн түлхүүрт ордог. Admin-д оруулсан өөрчлөлт ≤60 сек-д харагдана.
  async headers() {
    const cdn = [{ key: 'Vercel-CDN-Cache-Control', value: 's-maxage=60, stale-while-revalidate=30' }];
    return ['/', '/about', '/contact', '/leagues', '/news', '/news/:path*', '/schedule', '/match/:path*', '/player/:path*', '/league/:slug', '/league/:slug/:path*']
      .map((source) => ({ source, headers: cdn }));
  },
};

export default nextConfig;
