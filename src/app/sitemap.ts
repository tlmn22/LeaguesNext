import type { MetadataRoute } from 'next';
import { query } from '@/lib/db';
import { SITE_URL } from '@/lib/site';

// Google-д лиг, тоглолт, тоглогч, мэдээний хуудсуудыг танилцуулна. DB-ээс уншдаг тул build үед биш, хүсэлт бүрт үүснэ.
export const dynamic = 'force-dynamic';

const LEAGUE_PAGES = ['', 'matches', 'standings', 'stats', 'teams', 'players'];
const toDate = (v: string | null | undefined) => (v ? new Date(v.replace(' ', 'T') + 'Z') : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [leagues, matches, players, news] = await Promise.all([
    query<{ id: number; slug: string | null }>('SELECT id, slug FROM leagues ORDER BY id'),
    query<{ id: number; updated_at: string | null }>(
      "SELECT id, updated_at FROM matches WHERE status <> 'cancelled' ORDER BY match_datetime DESC NULLS LAST LIMIT 20000",
    ),
    query<{ player_id: number; updated_at: string | null }>(
      'SELECT player_id, MAX(updated_at) AS updated_at FROM match_player_stats GROUP BY player_id ORDER BY player_id LIMIT 20000',
    ),
    query<{ id: number; published_at: string | null }>(
      "SELECT id, published_at FROM news WHERE status='published' AND published_at IS NOT NULL AND published_at <= app_now() ORDER BY published_at DESC LIMIT 5000",
    ),
  ]);

  const url = (p: string) => SITE_URL + p;
  return [
    { url: url('/'), changeFrequency: 'daily', priority: 1 },
    { url: url('/leagues'), changeFrequency: 'daily', priority: 0.9 },
    { url: url('/schedule'), changeFrequency: 'daily', priority: 0.9 },
    { url: url('/news'), changeFrequency: 'daily', priority: 0.7 },
    { url: url('/about'), changeFrequency: 'yearly', priority: 0.2 },
    { url: url('/contact'), changeFrequency: 'yearly', priority: 0.2 },
    ...leagues.flatMap((l) =>
      LEAGUE_PAGES.map((p) => ({
        url: url(`/league/${encodeURIComponent(l.slug || String(l.id))}${p ? '/' + p : ''}`),
        changeFrequency: 'daily' as const,
        priority: p ? 0.7 : 0.8,
      })),
    ),
    ...matches.map((m) => ({ url: url(`/match/${m.id}`), lastModified: toDate(m.updated_at), changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...players.map((p) => ({ url: url(`/player/${p.player_id}`), lastModified: toDate(p.updated_at), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...news.map((n) => ({ url: url(`/news/${n.id}`), lastModified: toDate(n.published_at), changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
}
