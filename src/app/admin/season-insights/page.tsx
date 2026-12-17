import { isAdmin, requireRole } from '@/lib/auth';
import { query } from '@/lib/db';
import { seasonInsights } from '@/lib/season-insights';
import { Crumbs, Empty, I, INP, LBL, BTN_SOLID, PageHead } from '@/components/admin/ui';
import Insights from './Insights';

export const metadata = { title: 'Улирлын дата' };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export default async function SeasonInsightsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(['admin', 'commissioner']);
  const admin = isAdmin(user);
  const sp = await searchParams;

  const seasons = await query<{ id: number; name: string; status: string; league: string; league_id: number }>(
    `SELECT s.id, s.name, s.status, l.name AS league, s.league_id FROM seasons s JOIN leagues l ON l.id = s.league_id
      ${admin ? '' : 'WHERE s.league_id = ?'}
      ORDER BY (s.status = 'active') DESC, l.tier, l.name, s.id DESC`,
    admin ? [] : [user.league_id ?? 0],
  );
  const sid = seasons.some((s) => s.id === Number(sp.s)) ? Number(sp.s) : seasons[0]?.id;
  const data = sid ? await seasonInsights((sql, params = []) => query<Row>(sql, params as never), sid) : null;

  const groups = new Map<string, typeof seasons>();
  for (const s of seasons) groups.set(s.league, [...(groups.get(s.league) ?? []), s]);

  return (
    <>
      <Crumbs items={[['Dashboard', '/admin'], ['Улирлын дата']]} />
      <PageHead title="Улирлын сонирхолтой дата" />
      <form className="flex items-end gap-3 flex-wrap mb-6 p-4 border border-line rounded-xl bg-surface">
        <label className="block">
          <span className={LBL}>Улирал</span>
          <select name="s" defaultValue={sid} className={`${INP} w-80`}>
            {[...groups.entries()].map(([lg, ss]) => (
              <optgroup key={lg} label={lg}>
                {ss.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status === 'active' ? ' · идэвхтэй' : s.status === 'finished' ? ' · дууссан' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button className={BTN_SOLID}>
          <I n="insights" className="text-base" /> Харах
        </button>
      </form>

      {!data ? (
        <Empty icon="insights">Улирал олдсонгүй.</Empty>
      ) : data.overview.played === 0 ? (
        <Empty icon="insights">
          {data.season.league} · {data.season.name}: дууссан тоглолт алга байна.
        </Empty>
      ) : (
        <Insights d={data} />
      )}
    </>
  );
}

