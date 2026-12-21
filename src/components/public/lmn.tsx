/* eslint-disable @next/next/no-img-element */
// LeagueMN design system-ийн component-ууд (LeagueMN/components/bundle.js-ийн хувилбар). Класс нь src/app/lmn.css-д.
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import ScoreScroller from './ScoreScroller';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export function Icon({ n, className }: { n: string; className?: string }) {
  return <span className={cx('mi', className)} aria-hidden="true">{n}</span>;
}

export function Logo() {
  return (
    <Link href="/" className="lmn-logo" aria-label="Lig.MN — Нүүр">
      Lig<em>.MN</em>
      <i />
    </Link>
  );
}

export function SectionHeader({ title, linkLabel, href, as: H = 'h2' }: { title: string; linkLabel?: string; href?: string; as?: 'h1' | 'h2' | 'h3' }) {
  return (
    <div className="lmn-sh">
      <H>{title}</H>
      {linkLabel && href && <Link className="lmn-link" href={href}>{linkLabel}</Link>}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, text, compact }: { icon?: string; title: string; text?: string; compact?: boolean }) {
  return (
    <div className={cx('lmn-empty', compact && 'is-compact')}>
      <span className="lmn-empty-ic"><Icon n={icon} /></span>
      <b>{title}</b>
      {text && <p>{text}</p>}
    </div>
  );
}

/* ---------- results ---------- */

export type ResultTeam = { abbr: string; name: string; score: number | null; logo?: string | null };
/** day: "YYYY-MM-DD"; status: finished | live | scheduled; time: "18:00" */
export type Result = { href: string; day: string; time: string; status: string; league: string; home: ResultTeam; away: ResultTeam };
/** Өдрийн хуваагч карт: өнөөдрийг тодруулж, туузыг ачаалахад голлуулна */
export type ResultDay = { day: string; weekday: string; label: string; today: boolean; anchor: boolean; games: Result[] };

function TeamLine({ t, state }: { t: ResultTeam; state: 'winner' | 'loser' | null }) {
  return (
    <div className={cx('lmn-team', state && `is-${state}`)}>
      <span className="lmn-team-logo" style={{ background: t.logo ? 'var(--lmn-sunken)' : '#595d6c', overflow: 'hidden' }} aria-hidden="true">
        {t.logo ? <img src={t.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : t.abbr[0]}
      </span>
      <span className="lmn-team-abbr" title={t.name}>{t.abbr}</span>
      <span className="lmn-team-score">{t.score ?? ''}</span>
    </div>
  );
}

export function ResultsStrip({ days }: { days: ResultDay[] }) {
  return (
    <section>
      <SectionHeader title="Тоглолтууд" linkLabel="Бүх хуваарь →" href="/schedule" />
      {days.length === 0 ? (
        <div className="lmn-card">
          <EmptyState icon="sports_basketball" title="Ойрын өдрүүдэд тоглолт алга" compact />
        </div>
      ) : (
        <ScoreScroller>
          {days.map((d) => (
            <div key={d.day} className="lmn-strip-day" role="presentation" data-anchor={d.anchor ? '' : undefined}>
              <div className={cx('lmn-day', d.today && 'is-today')} role="listitem">
                <b>{d.weekday}</b>
                <span>{d.label}</span>
              </div>
              {d.games.map((r) => {
                const done = r.status === 'finished';
                const hs = r.home.score ?? 0;
                const as = r.away.score ?? 0;
                const hw = done && hs > as;
                const aw = done && as > hs;
                return (
                  <Link key={r.href} href={r.href} role="listitem" className="lmn-card lmn-result" aria-label={`${r.home.name} — ${r.away.name}`}>
                    <div className="lmn-result-h">
                      {r.status === 'live' ? <span className="lmn-result-live">● Шууд</span> : <b className="lmn-result-st">{done ? 'Дууссан' : r.time}</b>}
                      <span className="lmn-result-lg">{r.league}</span>
                    </div>
                    <TeamLine t={r.home} state={hw ? 'winner' : aw ? 'loser' : null} />
                    <TeamLine t={r.away} state={aw ? 'winner' : hw ? 'loser' : null} />
                  </Link>
                );
              })}
            </div>
          ))}
        </ScoreScroller>
      )}
    </section>
  );
}

/* ---------- news ---------- */

export type NewsCardData = { href: string; league: string | null; date: string; title: string; excerpt?: string; image: string | null };

export function NewsImage({ image, date, book = true }: { image: string | null; date?: string; book?: boolean }) {
  return (
    <div className="lmn-media">
      {image ? <img src={image} alt="" loading="lazy" /> : <div className="lmn-media-ph"><Icon n="newspaper" /></div>}
      {date && <span className="lmn-date-pill"><Icon n="calendar_today" />{date}</span>}
      {book && <span className="lmn-book" aria-hidden="true"><Icon n="menu_book" /></span>}
    </div>
  );
}

export function NewsFeatured({ n }: { n: NewsCardData }) {
  return (
    <Link href={n.href} className="lmn-card lmn-hover lmn-feat">
      <NewsImage image={n.image} date={n.date} />
      <div className="lmn-feat-body">
        {n.league && <span className="lmn-tag">{n.league}</span>}
        <h3 className="lmn-feat-title lmn-t clamp-2" title={n.title}>{n.title}</h3>
        {n.excerpt && <p className="lmn-excerpt clamp-2">{n.excerpt}</p>}
        <span className="lmn-link">Дэлгэрэнгүй ›</span>
      </div>
    </Link>
  );
}

export function NewsCard({ n }: { n: NewsCardData }) {
  return (
    <Link href={n.href} className="lmn-card lmn-hover lmn-ncard">
      <NewsImage image={n.image} date={n.date} />
      <div className="lmn-ncard-body">
        {n.league && <span className="lmn-tag">{n.league}</span>}
        <h3 className="lmn-ncard-title lmn-t clamp-2" title={n.title}>{n.title}</h3>
        <span className="lmn-link">Дэлгэрэнгүй ›</span>
      </div>
    </Link>
  );
}

export function NewsRow({ n }: { n: NewsCardData }) {
  return (
    <Link href={n.href} className="lmn-row">
      <span className="lmn-thumb">{n.image ? <img src={n.image} alt="" loading="lazy" /> : <Icon n="newspaper" />}</span>
      <span>
        <h4 className="lmn-row-title lmn-t clamp-2" title={n.title}>{n.title}</h4>
        <span className="lmn-meta">{n.league ? `${n.date} · ${n.league}` : n.date}</span>
      </span>
      <Icon n="chevron_right" className="lmn-chev" />
    </Link>
  );
}

export function NewsList({ items, title, linkLabel = 'Бүх мэдээ →' }: { items: NewsCardData[]; title?: string; linkLabel?: string | false }) {
  return (
    <div className="lmn-card">
      {title && <div className="lmn-panel-h"><h3>{title}</h3></div>}
      {items.length ? (
        <div className="lmn-list">
          {items.map((n) => <NewsRow key={n.href} n={n} />)}
        </div>
      ) : (
        <EmptyState icon="newspaper" title="Мэдээ байхгүй байна" compact />
      )}
      {linkLabel !== false && items.length > 0 && (
        <div className="lmn-card-foot"><Link className="lmn-link" href="/news">{linkLabel}</Link></div>
      )}
    </div>
  );
}

/* ---------- sidebar ---------- */

export function Panel({ title, live, empty, foot, children }: { title: string; live?: boolean; empty?: ReactNode; foot?: [string, string]; children?: ReactNode }) {
  return (
    <section className="lmn-card">
      <div className="lmn-panel-h">
        <h3>{title}</h3>
        {live && <span className="lmn-pulse" role="img" aria-label="Шууд" />}
      </div>
      {empty ? empty : <div className="lmn-panel-body">{children}</div>}
      {!empty && foot && (
        <div className="lmn-card-foot"><Link className="lmn-link" href={foot[1]}>{foot[0]}</Link></div>
      )}
    </section>
  );
}

/** Нүүр хуудасны "Явагдаж буй лигүүд": идэвхтэй улирал бүр шууд линк */
export type ActiveSeasonData = {
  id: number; href: string; league: string; season: string; abbr: string; logo: string | null; color: string; teams: number;
};

export function ActiveLeaguesPanel({ seasons }: { seasons: ActiveSeasonData[] }) {
  return (
    <Panel
      title="Явагдаж буй лигүүд"
      live={seasons.length > 0}
      foot={['Бүх лиг, өмнөх улирлууд ›', '/leagues']}
      empty={!seasons.length && <EmptyState icon="emoji_events" title="Одоогоор явагдаж буй лиг алга" compact />}
    >
      {seasons.map((s) => (
        <Link key={s.id} href={s.href} className="lmn-prow lmn-active-season" style={{ '--lc': s.color } as CSSProperties}>
          <span className={s.logo ? "lmn-ltile has-logo" : "lmn-ltile"}>{s.logo ? <img src={s.logo} alt="" /> : <span>{s.abbr}</span>}</span>
          <span style={{ minWidth: 0 }}>
            <span className="lmn-lname lmn-t" title={s.league}>{s.league}</span>
            <span className="lmn-lseason">{s.season} · {s.teams} баг</span>
          </span>
          <Icon n="chevron_right" className="lmn-chev" />
        </Link>
      ))}
    </Panel>
  );
}

export type UpcomingData = {
  href: string; day: string; time: string; home: string; away: string; homeName: string; awayName: string; league: string;
  homeLogo?: string | null; awayLogo?: string | null;
};

/** Удахгүй болох тоглолтын мөрөнд багийн лого (байхгүй бол товчлолын эхний үсэг) */
function UpCrest({ logo, abbr }: { logo?: string | null; abbr: string }) {
  return logo
    ? <img className="lmn-upcrest" src={logo} alt="" loading="lazy" />
    : <span className="lmn-upcrest is-empty" aria-hidden="true">{abbr[0]}</span>;
}

export function UpcomingPanel({ games }: { games: UpcomingData[] }) {
  return (
    <Panel
      title="Удахгүй болох тоглолтууд"
      foot={['Бүх хуваарь ›', '/schedule']}
      empty={!games.length && <EmptyState icon="event_busy" title="Товлогдсон тоглолт алга" compact />}
    >
      {games.map((g) => (
        <Link key={g.href} href={g.href} className="lmn-prow">
          <span className="lmn-dt"><b>{g.day}</b><span>{g.time}</span></span>
          <span style={{ minWidth: 0 }}>
            <p className="lmn-vs lmn-t">
              <UpCrest logo={g.homeLogo} abbr={g.home} />
              <abbr title={g.homeName} style={{ textDecoration: 'none' }}>{g.home}</abbr>
              <span>vs</span>
              <UpCrest logo={g.awayLogo} abbr={g.away} />
              <abbr title={g.awayName} style={{ textDecoration: 'none' }}>{g.away}</abbr>
            </p>
            <span className="lmn-lseason" style={{ display: 'block' }}>{g.league}</span>
          </span>
          <Icon n="chevron_right" className="lmn-chev" />
        </Link>
      ))}
    </Panel>
  );
}
