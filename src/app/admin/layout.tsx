import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser, roleLabel, type User } from '@/lib/auth';
import { scalar } from '@/lib/db';
import { fmtDate, nowUB } from '@/lib/format';
import { Flash, NavLink, SidebarShell } from '@/components/admin/client';
import { Logo } from '@/components/public/lmn';
import ThemeToggle from '@/components/public/ThemeToggle';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s — Lig.MN Admin' },
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

type Item = { href: string; icon: string; label: string; count?: number | null };

async function cnt(sql: string, params: (string | number)[] = []) {
  try {
    return Number(await scalar(sql, params));
  } catch {
    return null;
  }
}

async function buildMenu(u: User): Promise<[string, Item[]][]> {
  if (u.role === 'admin') {
    const [lg, se, te, pl, ma, nw] = await Promise.all([
      cnt('SELECT COUNT(*) FROM leagues'),
      cnt('SELECT COUNT(*) FROM seasons'),
      cnt('SELECT COUNT(*) FROM teams'),
      cnt('SELECT COUNT(*) FROM players'),
      cnt('SELECT COUNT(*) FROM matches'),
      cnt('SELECT COUNT(*) FROM news'),
    ]);
    return [
      ['Ерөнхий', [{ href: '/admin', icon: 'insights', label: 'Dashboard' }]],
      [
        'Лиг & Тоглолт',
        [
          { href: '/admin/leagues', icon: 'emoji_events', label: 'Лигүүд', count: lg },
          { href: '/admin/seasons', icon: 'calendar_month', label: 'Улирал', count: se },
          { href: '/admin/teams', icon: 'groups', label: 'Багууд', count: te },
          { href: '/admin/players', icon: 'directions_run', label: 'Тоглогчид', count: pl },
          { href: '/admin/matches', icon: 'sports_basketball', label: 'Тоглолтууд', count: ma },
          { href: '/admin/season-insights', icon: 'query_stats', label: 'Улирлын дата' },
        ],
      ],
      ['Контент', [
        { href: '/admin/news', icon: 'newspaper', label: 'Мэдээ', count: nw },
        { href: '/admin/fb-posts', icon: 'campaign', label: 'FB пост' },
        { href: '/admin/world-news', icon: 'public', label: 'Дэлхийн мэдээ' },
      ]],
      ['Систем', [{ href: '/admin/users', icon: 'manage_accounts', label: 'Хэрэглэгчид' }]],
    ];
  }
  const lid = u.league_id ?? 0;
  const [se, ma] = await Promise.all([
    cnt('SELECT COUNT(*) FROM seasons WHERE league_id=?', [lid]),
    cnt('SELECT COUNT(*) FROM matches m JOIN seasons s ON s.id=m.season_id WHERE s.league_id=?', [lid]),
  ]);
  return [
    ['Ерөнхий', [{ href: '/admin', icon: 'insights', label: 'Dashboard' }]],
    [
      'Миний лиг',
      [
        { href: '/admin/seasons', icon: 'calendar_month', label: 'Улирал', count: se },
        { href: '/admin/teams', icon: 'groups', label: 'Багууд' },
        { href: '/admin/players', icon: 'directions_run', label: 'Тоглогчид' },
        { href: '/admin/matches', icon: 'sports_basketball', label: 'Тоглолтууд', count: ma },
        { href: '/admin/season-insights', icon: 'query_stats', label: 'Улирлын дата' },
        { href: '/admin/news', icon: 'newspaper', label: 'Мэдээ' },
        { href: '/admin/fb-posts', icon: 'campaign', label: 'FB пост' },
      ],
    ],
  ];
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const menu = await buildMenu(user);

  const sidebar = (
    <>
      <div className="px-5 h-16 flex items-center justify-between gap-2 border-b border-line shrink-0">
        <Logo />
        <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-primary-ink bg-primary/10 px-2 py-1 rounded-full">{roleLabel(user.role)}</span>
      </div>
      <nav className="flex-1 overflow-y-auto py-3 space-y-4">
        {menu.map(([group, items]) => (
          <div key={group} className="space-y-0.5">
            <div className="px-6 pb-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">{group}</div>
            {items.map((it) => (
              <NavLink key={it.href} href={it.href} icon={it.icon} label={it.label} count={it.count} />
            ))}
          </div>
        ))}
      </nav>
      <div className="p-4 border-t border-line shrink-0">
        <div className="text-[13px] font-medium truncate">{user.name}</div>
        <div className="text-[11px] text-muted truncate">{user.email}</div>
        <form action="/logout" method="post">
          <button type="submit" className="inline-flex items-center gap-1.5 mt-2 text-[12px] text-muted hover:text-live transition-colors">
            <span className="material-icons-round text-sm">logout</span> Гарах
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="lmn-site bg-bg text-ink min-h-screen font-sans">
      <SidebarShell sidebar={sidebar}>
        <header className="sticky top-0 z-20 bg-surface/90 backdrop-blur border-b border-line px-4 md:px-7 flex items-center justify-between gap-3 h-16">
          <div className="pl-11 md:pl-0 text-xs text-muted truncate">
            {user.role === 'commissioner' && !user.league_id && <span className="text-amber-700 dark:text-amber-400">Танд лиг оноогоогүй байна — админд хандана уу.</span>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-muted">
              <span className="material-icons-round text-sm">schedule</span>
              {fmtDate(nowUB(), 'Y.m.d H:i')}
            </span>
            <a href="/" target="_blank" rel="noopener" className="lmn-btn !h-10 !text-[13px]">
              <span className="material-icons-round text-[18px]" aria-hidden="true">open_in_new</span>
              <span className="hidden sm:inline">Сайт</span>
            </a>
            <ThemeToggle />
          </div>
        </header>
        <main className="p-4 md:p-7 flex-1">
          <Suspense>
            <Flash />
          </Suspense>
          {children}
        </main>
      </SidebarShell>
    </div>
  );
}
