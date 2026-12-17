import Link from 'next/link';
import type { ReactNode } from 'react';
import type { GameRef, PlayerRef, SeasonInsights, TeamRef } from '@/lib/season-insights';
import { Card, I, StatTile, Thumb } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const Team = ({ t, small }: { t: TeamRef; small?: boolean }) => (
  <span className="inline-flex items-center gap-2 min-w-0">
    <Thumb src={t.logo} icon="shield" className={`${small ? 'w-5 h-5' : 'w-7 h-7'} rounded-md`} />
    <span className="truncate">{t.name}</span>
  </span>
);

const Player = ({ p }: { p: PlayerRef }) => (
  <Link href={`/player/${p.id}`} target="_blank" className="inline-flex items-center gap-2 min-w-0 hover:text-primary-ink">
    <Thumb src={p.photo} icon="person" className="w-8 h-8 rounded-full" />
    <span className="min-w-0">
      <span className="block truncate font-medium leading-tight">{p.name}</span>
      <span className="block truncate text-[11px] text-muted leading-tight">{p.team.name}</span>
    </span>
  </Link>
);

const Game = ({ g, extra }: { g: GameRef; extra?: ReactNode }) => {
  const hw = g.hs > g.as;
  return (
    <Link href={`/match/${g.id}`} target="_blank" className="flex items-center gap-2 py-2 border-b border-line last:border-0 text-sm hover:bg-raise/60 -mx-2 px-2 rounded">
      <span className={`flex-1 min-w-0 text-right truncate ${hw ? 'font-semibold' : 'text-ink2'}`}>{g.home.name}</span>
      <span className="font-display tabular-nums whitespace-nowrap">
        {g.hs}:{g.as}
        {g.ot && <span className="text-[10px] text-muted ml-1">OT</span>}
      </span>
      <span className={`flex-1 min-w-0 truncate ${!hw ? 'font-semibold' : 'text-ink2'}`}>{g.away.name}</span>
      {extra && <span className="text-xs text-muted whitespace-nowrap w-20 text-right">{extra}</span>}
    </Link>
  );
};

const Dot = ({ r }: { r: string }) => (
  <span
    title={r === 'W' ? 'Ялалт' : 'Ялагдал'}
    className={`inline-grid place-items-center w-5 h-5 rounded text-[10px] font-bold ${r === 'W' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/15 text-red-700 dark:text-red-400'}`}
  >
    {r === 'W' ? 'Я' : 'Г'}
  </span>
);

const Section = ({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) => (
  <section id={id} className="mb-8 scroll-mt-20">
    <h2 className="font-display text-xl mb-1">{title}</h2>
    {sub && <p className="text-xs text-muted mb-3">{sub}</p>}
    {!sub && <div className="mb-3" />}
    {children}
  </section>
);

export default function Insights({ d }: { d: SeasonInsights }) {
  const o = d.overview;
  const lgUrl = `/league/${encodeURIComponent(d.season.slug)}?s=${d.season.id}`;
  const nav = [
    ['facts', 'Баримтууд'], ['teams', 'Багууд'], ['quarters', 'Үе'], ['leaders', 'Тэргүүлэгчид'],
    ['highs', 'Дээд амжилт'], ['games', 'Тоглолтууд'], ['h2h', 'Уулзалт'],
  ];
  // Багийн хүснэгтэд баганын шилдэгийг тодруулна
  const best = (key: string, low = false) => {
    const v = d.teamStats.map((t: Row) => t[key]).filter((x) => x != null) as number[];
    return v.length ? (low ? Math.min(...v) : Math.max(...v)) : null;
  };
  const B: Record<string, number | null> = {
    ppg: best('ppg'), oppg: best('oppg', true), diff: best('diff'), reb: best('reb'), ast: best('ast'), tov: best('tov', true),
    stl: best('stl'), blk: best('blk'), fg: best('fg'), three: best('three'), ft: best('ft'),
  };
  const cell = (t: Row, key: string, suffix = '') => (
    <td className={`py-2 px-2 text-right tabular-nums ${t[key] != null && t[key] === B[key] ? 'font-bold text-primary-ink' : ''}`}>
      {t[key] == null ? '—' : `${key === 'diff' && t[key] > 0 ? '+' : ''}${t[key]}${suffix}`}
    </td>
  );
  const maxDiff = Math.max(1, ...d.teamStats.map((t) => Math.abs(t.diff ?? 0)));

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap mb-4">
        <h2 className="font-display text-2xl">{d.season.league}</h2>
        <span className="text-ink2">{d.season.name}</span>
        <Link href={lgUrl} target="_blank" className="text-xs text-primary-ink hover:underline inline-flex items-center gap-1">
          <I n="open_in_new" className="text-sm" /> Лигийн хуудас
        </Link>
        <Link href={`/admin/fb-posts?season=${d.season.id}&days=30`} className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary text-primary-ink hover:bg-primary/10">
          <I n="campaign" className="text-sm" /> FB пост, постер болгох
        </Link>
      </div>
      <nav className="flex gap-2 flex-wrap mb-6 sticky top-0 z-10 bg-bg/90 backdrop-blur py-2">
        {nav.map(([id, l]) => (
          <a key={id} href={`#${id}`} className="px-3 py-1.5 rounded-full text-xs font-medium border border-line2 text-ink2 hover:border-primary">
            {l}
          </a>
        ))}
      </nav>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-8">
        <StatTile label="Тоглолт" value={o.played} icon="sports_basketball" color="var(--color-primary, #f59e0b)" sub={`${o.scheduled} хуваарьт${o.playoff ? ` · ${o.playoff} плэйофф` : ''}`} />
        <StatTile label="Тоглолтын дундаж оноо" value={o.avgTotal ?? '—'} icon="scoreboard" color="#0ea5e9" sub={`зөрүү дунджаар ${o.avgMargin}`} />
        <StatTile label="Ширүүн тоглолт" value={o.close} icon="timer" color="#ef4444" sub={`≤5 онооны зөрүү · ${o.ot} OT`} />
        <StatTile label="Их зөрүүтэй" value={o.blowouts} icon="trending_up" color="#8b5cf6" sub="20+ онооны зөрүү" />
        <StatTile label="Талбайн эзний ялалт" value={`${Math.round((100 * o.homeWins) / o.played)}%`} icon="home" color="#10b981" sub={`${o.homeWins}/${o.played}`} />
        <StatTile label="Тоглогч" value={o.players} icon="groups" color="#f97316" sub={`${o.teams} баг`} />
        <StatTile label="3 онооны шидэлт" value={o.threes} icon="target" color="#06b6d4" sub="нийт оносон" />
        <StatTile label="Статистиктай тоглолт" value={`${o.boxscores}/${o.played}`} icon="table_chart" color="#64748b" sub="box score орсон" />
      </div>

      <Section id="facts" title="Сонирхолтой баримтууд" sub="Датанаас автоматаар гаргасан. «FB пост, постер болгох» дарвал эдгээр баримт, дээд амжилт, багийн шилдгийг постер болон бэлэн тексттэй санал болгоно.">
        <div className="grid gap-3 md:grid-cols-2">
          {d.facts.map((f, i) => (
            <div key={i} className="flex gap-3 items-start border border-line rounded-xl bg-surface p-4 text-sm">
              <I n={f.icon} className="text-xl text-primary-ink shrink-0" />
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="teams" title="Багуудын профайл" sub="Энгийн шатны тоглолтоор. Тодруулсан тоо нь тухайн баганын шилдэг. Самбар, дамжуулалт, хувь нь зөвхөн статистиктай тоглолтоос.">
        <div className="overflow-x-auto border border-line rounded-xl bg-surface">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="text-[11px] uppercase tracking-wider text-muted border-b border-line">
              <tr>
                <th className="py-2 px-2 text-left">#</th>
                <th className="py-2 px-2 text-left">Баг</th>
                <th className="py-2 px-2 text-right">Я-Г</th>
                <th className="py-2 px-2 text-right" title="Нэг тоглолтод авсан оноо">Оноо</th>
                <th className="py-2 px-2 text-right" title="Нэг тоглолтод алдсан оноо">Алдсан</th>
                <th className="py-2 px-2 text-right">Зөрүү</th>
                <th className="py-2 px-2 text-right">Гэртээ</th>
                <th className="py-2 px-2 text-right">Зочноор</th>
                <th className="py-2 px-2 text-right" title="≤5 онооны зөрүүтэй тоглолт">Ширүүн</th>
                <th className="py-2 px-2 text-right">Самбар</th>
                <th className="py-2 px-2 text-right">Дамж.</th>
                <th className="py-2 px-2 text-right">Алдаа</th>
                <th className="py-2 px-2 text-right">Таслалт</th>
                <th className="py-2 px-2 text-right">Хаалт</th>
                <th className="py-2 px-2 text-right">FG%</th>
                <th className="py-2 px-2 text-right">3P%</th>
                <th className="py-2 px-2 text-right">FT%</th>
                <th className="py-2 px-2 text-left">Сүүлийн 5</th>
              </tr>
            </thead>
            <tbody>
              {d.teamStats.map((t, i) => (
                <tr key={t.team.stid} className="border-b border-line last:border-0 hover:bg-raise/60">
                  <td className="py-2 px-2 text-muted">{i + 1}</td>
                  <td className="py-2 px-2 max-w-[220px]"><Team t={t.team} /></td>
                  <td className="py-2 px-2 text-right font-semibold tabular-nums">{t.w}-{t.l}</td>
                  {cell(t, 'ppg')}
                  {cell(t, 'oppg')}
                  {cell(t, 'diff')}
                  <td className="py-2 px-2 text-right tabular-nums text-ink2">{t.home}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-ink2">{t.away}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-ink2">{t.close}</td>
                  {cell(t, 'reb')}
                  {cell(t, 'ast')}
                  {cell(t, 'tov')}
                  {cell(t, 'stl')}
                  {cell(t, 'blk')}
                  {cell(t, 'fg')}
                  {cell(t, 'three')}
                  {cell(t, 'ft')}
                  <td className="py-2 px-2"><span className="inline-flex gap-0.5">{t.last5.map((r, k) => <Dot key={k} r={r} />)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Card title="Нэг тоглолтын дундаж онооны зөрүү" className="mt-4">
          <div className="space-y-1.5">
            {[...d.teamStats].filter((t) => t.diff != null).sort((a, b) => (b.diff ?? 0) - (a.diff ?? 0)).map((t) => {
              const v = t.diff ?? 0, w = (50 * Math.abs(v)) / maxDiff;
              return (
                <div key={t.team.stid} className="grid grid-cols-[180px_1fr_56px] items-center gap-3 text-sm" title={`${t.team.name}: ${t.ppg} авсан, ${t.oppg} алдсан`}>
                  <span className="truncate"><Team t={t.team} small /></span>
                  <div className="relative h-4">
                    <span className="absolute left-1/2 top-0 bottom-0 w-px bg-line2" />
                    <span
                      className={`absolute top-0.5 bottom-0.5 ${v >= 0 ? 'bg-emerald-500 rounded-r' : 'bg-red-500 rounded-l'}`}
                      style={v >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }}
                    />
                  </div>
                  <span className="text-right tabular-nums font-medium">{v > 0 ? '+' : ''}{v}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </Section>

      {d.quarters.length > 0 && (
        <Section id="quarters" title="Үе тус бүрийн дүн" sub="Нэг тоглолтод тухайн үед авсан оноо ба зөрүү. Ногоон нь өрсөлдөгчөөсөө илүү оноо авдаг үе.">
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-4">
            {d.bestQuarter.map((b) => (
              <div key={b.period} className="border border-line rounded-xl bg-surface p-4">
                <div className="text-[11px] uppercase tracking-widest text-muted mb-1">{b.period} · дундаж {b.avg ?? '—'} оноо</div>
                {b.best ? (
                  <div className="text-sm">
                    <Team t={b.best.team} small />
                    <div className="text-xs text-muted mt-1">хамгийн сайн: {b.best.net > 0 ? '+' : ''}{b.best.net} зөрүү</div>
                  </div>
                ) : '—'}
              </div>
            ))}
          </div>
          <div className="overflow-x-auto border border-line rounded-xl bg-surface">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="text-[11px] uppercase tracking-wider text-muted border-b border-line">
                <tr>
                  <th className="py-2 px-3 text-left">Баг</th>
                  {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => <th key={q} className="py-2 px-3 text-right">{q}</th>)}
                  <th className="py-2 px-3 text-right">Тоглолт</th>
                </tr>
              </thead>
              <tbody>
                {d.quarters.map((t) => (
                  <tr key={t.team.stid} className="border-b border-line last:border-0">
                    <td className="py-2 px-3 max-w-[220px]"><Team t={t.team} small /></td>
                    {t.q.map((c, i) => (
                      <td key={i} className="py-2 px-3 text-right tabular-nums">
                        {c ? (
                          <>
                            {c.f}{' '}
                            <span className={`text-xs ${c.net > 0 ? 'text-emerald-600 dark:text-emerald-400' : c.net < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted'}`}>
                              ({c.net > 0 ? '+' : ''}{c.net})
                            </span>
                          </>
                        ) : '—'}
                      </td>
                    ))}
                    <td className="py-2 px-3 text-right text-muted">{t.games}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section id="leaders" title="Улирлын тэргүүлэгчид" sub={`Дундаж үзүүлэлтэд хамгийн багадаа ${d.leaders.minGp} тоглолт тоглосон тоглогч орно. EFF = оноо + самбар + дамж. + таслалт + хаалт − алдсан шидэлт − алдаа.`}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {d.leaders.boards.filter((b) => b.rows.length).map((b) => (
            <Card key={b.key} title={<>{b.label} <span className="normal-case tracking-normal text-[11px]">· {b.unit}</span></>}>
              <ol className="space-y-2">
                {b.rows.map((r, i) => (
                  <li key={r.player.id} className="flex items-center gap-3">
                    <span className={`w-5 text-center font-display ${i === 0 ? 'text-primary-ink' : 'text-muted'}`}>{i + 1}</span>
                    <span className="flex-1 min-w-0"><Player p={r.player} /></span>
                    <span className="text-right">
                      <span className={`block font-display tabular-nums ${i === 0 ? 'text-2xl' : 'text-lg'}`}>{r.value}</span>
                      <span className="block text-[10px] text-muted">{r.sub}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="highs" title="Нэг тоглолтын дээд амжилт">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 mb-4">
          {d.highs.filter((h) => h.rows.length).map((h) => (
            <Card key={h.label} title={h.label}>
              <ol className="space-y-2.5">
                {h.rows.map((r, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className={`font-display tabular-nums w-10 text-right ${i === 0 ? 'text-2xl text-primary-ink' : 'text-lg'}`}>{r.value}</span>
                    <span className="flex-1 min-w-0">
                      <Player p={r.player} />
                      <Link href={`/match/${r.game.id}`} target="_blank" className="block text-[11px] text-muted hover:underline truncate">
                        {r.game.date} · {r.game.home.name} {r.game.hs}:{r.game.as} {r.game.away.name}
                      </Link>
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
        {d.tripleDoubles.length > 0 && (
          <Card
            title={
              <span className="flex items-center gap-2">
                Трипл-дабл (оноо/самбар/дамж./таслалт/хаалт)
                <Link href={`/admin/fb-posts?season=${d.season.id}&days=30&kind=tripledouble`} className="ml-auto normal-case tracking-normal inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-primary text-primary-ink hover:bg-primary/10">
                  <I n="campaign" className="text-sm" /> FB пост болгох
                </Link>
              </span>
            }
            className="mb-4"
          >
            <ul className="space-y-2">
              {d.tripleDoubles.map((t, i) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <span className="flex-1 min-w-0"><Player p={t.player} /></span>
                  <span className="font-display tabular-nums">{t.line}</span>
                  <span className="text-xs text-muted">{t.game.date}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {d.teamHighs.length > 0 && (
          <Card title="Багийн нэг тоглолтын дээд">
            <div className="grid gap-x-6 md:grid-cols-2">
              {d.teamHighs.map((t) => (
                <div key={t.label} className="flex items-center gap-3 py-2 border-b border-line text-sm">
                  <span className="w-48 shrink-0 text-xs text-muted">{t.label}</span>
                  <span className="flex-1 min-w-0"><Team t={t.team} small /></span>
                  <Link href={`/match/${t.game.id}`} target="_blank" className="font-semibold whitespace-nowrap hover:underline">{t.value}</Link>
                </div>
              ))}
            </div>
          </Card>
        )}
      </Section>

      <Section id="games" title="Онцлох тоглолтууд">
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Хамгийн ширүүн">
            {d.gameLists.closest.map((g) => <Game key={g.id} g={g} extra={`${Math.abs(g.hs - g.as)} оноо`} />)}
          </Card>
          <Card title="Хамгийн их зөрүүтэй">
            {d.gameLists.blowouts.map((g) => <Game key={g.id} g={g} extra={`+${Math.abs(g.hs - g.as)}`} />)}
          </Card>
          <Card title="Хамгийн их оноотой">
            {d.gameLists.highest.map((g) => <Game key={g.id} g={g} extra={`${g.hs + g.as} нийт`} />)}
          </Card>
          <Card title="Хамгийн бага оноотой">
            {d.gameLists.lowest.map((g) => <Game key={g.id} g={g} extra={`${g.hs + g.as} нийт`} />)}
          </Card>
          {d.gameLists.comebacks.length > 0 && (
            <Card title="Гайхалтай эргэлт" className="md:col-span-1">
              <p className="text-[11px] text-muted -mt-2 mb-1">Үеийн төгсгөлд хоцорч байгаад ялсан</p>
              {d.gameLists.comebacks.map((c) => (
                <Game key={c.game.id} g={c.game} extra={`−${c.deficit} (${c.when})`} />
              ))}
            </Card>
          )}
          {d.gameLists.quarterHighs.length > 0 && (
            <Card title="Нэг үеийн хамгийн их оноо">
              {d.gameLists.quarterHighs.map((q, i) => (
                <Link key={i} href={`/match/${q.game.id}`} target="_blank" className="flex items-center gap-3 py-2 border-b border-line last:border-0 text-sm hover:bg-raise/60 -mx-2 px-2 rounded">
                  <span className="font-display text-lg w-8 text-right tabular-nums">{q.pts}</span>
                  <span className="flex-1 min-w-0"><Team t={q.team} small /></span>
                  <span className="text-xs text-muted whitespace-nowrap">{q.period} · {q.game.home.name === q.team.name ? q.game.away.name : q.game.home.name}-ийн эсрэг</span>
                </Link>
              ))}
            </Card>
          )}
          {d.gameLists.overtime.length > 0 && (
            <Card title={`Нэмэлт цагтай (${d.gameLists.overtime.length})`}>
              {d.gameLists.overtime.map((g) => <Game key={g.id} g={g} extra={g.date} />)}
            </Card>
          )}
        </div>
      </Section>

      {d.order.length > 1 && (
        <Section id="h2h" title="Хоорондын уулзалт" sub="Мөрийн багийн оноо эхэнд. Ногоон бол мөрийн баг ялсан. Энгийн шат.">
          <div className="overflow-x-auto border border-line rounded-xl bg-surface">
            <table className="text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-2 px-2" />
                  {d.order.map((t) => (
                    <th key={t.stid} className="py-2 px-1 font-normal" title={t.name}>
                      <Thumb src={t.logo} icon="shield" className="w-7 h-7 rounded-md mx-auto" />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.order.map((r) => (
                  <tr key={r.stid} className="border-b border-line last:border-0">
                    <td className="py-1.5 px-2 max-w-[200px] text-sm"><Team t={r} small /></td>
                    {d.order.map((c) => {
                      if (c.stid === r.stid) return <td key={c.stid} className="bg-raise" />;
                      const h = d.h2h[`${r.stid}:${c.stid}`];
                      return (
                        <td
                          key={c.stid}
                          title={`${r.name} – ${c.name}`}
                          className={`py-1.5 px-1.5 text-center tabular-nums ${!h ? 'text-muted' : h.w > h.l ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : h.w < h.l ? 'bg-red-500/10 text-red-800 dark:text-red-300' : 'bg-amber-500/10'}`}
                        >
                          {h ? h.scores.map((s, i) => <div key={i}>{s}</div>) : '·'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </>
  );
}
