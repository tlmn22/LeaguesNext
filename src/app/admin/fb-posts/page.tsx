import Link from 'next/link';
import { isAdmin, requireRole } from '@/lib/auth';
import { query } from '@/lib/db';
import { collect, type Row } from '@/lib/fb-content';
import { buildIdeas, KIND_META, type FbLinks, type MentionKind, type PostKind } from '@/lib/fb-posts';
import { Crumbs, Empty, I, LBL, INP, BTN_SOLID, PageHead } from '@/components/admin/ui';
import PostCard from './PostCard';
import { hasAiKey } from '@/lib/ai';
import { posterLeague } from '@/lib/poster';
import { posterToken } from '@/lib/poster-token';
import Mentions from './Mentions';

export const metadata = { title: 'FB пост' };

const DAY_OPTS = [3, 7, 14, 30];

export default async function FbPostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(['admin', 'commissioner']);
  const admin = isAdmin(user);
  const sp = await searchParams;
  const days = DAY_OPTS.includes(Number(sp.days)) ? Number(sp.days) : 7;
  const kind = sp.kind && sp.kind in KIND_META ? (sp.kind as PostKind) : null;

  // Комиссар зөвхөн өөрийн лиг; админ бүгдийг эсвэл сонгосон лигийг
  const leagueId = admin ? (Number(sp.league) || null) : (user.league_id ?? 0);
  // ?season=ID — тодорхой (дууссан ч байж болно) улирлын санаа. /admin/season-insights-ээс ирнэ
  const seasonId = Number(sp.season) || null;
  const leagues = admin
    ? await query<{ id: number; name: string }>(
        `SELECT DISTINCT l.id, l.name FROM leagues l JOIN seasons s ON s.league_id=l.id WHERE s.status='active' ORDER BY l.name`,
      )
    : [];

  const { today, out } = await collect((sql, params = []) => query<Row>(sql, params as never), {
    days,
    ahead: 14,
    leagueId,
    ...(seasonId ? { season: seasonId } : {}),
  });
  // Mention хийх FB хаягууд — хүснэгт хараахан үүсээгүй бол (SQL ажиллуулаагүй) хоосон
  const links: FbLinks = { league: {}, team: {}, player: {} };
  let linksReady = true;
  try {
    for (const r of await query<{ kind: MentionKind; ref_id: number; url: string }>('SELECT kind, ref_id, url FROM fb_links'))
      links[r.kind][r.ref_id] = r.url;
  } catch {
    linksReady = false;
  }
  const { ideas, warnings } = buildIdeas(out, links);
  const shown = kind ? ideas.filter((i) => i.kind === kind) : ideas;
  const aiEnabled = hasAiKey();
  // Постерын өгөгдөл URL-д (гарын үсэгтэй) — зураг зурах route DB уншихгүй, CDN кэшилнэ
  const posterUrl = (p: (typeof ideas)[number], f: 'poster' | 'cover' = 'poster') =>
    `/api/fb-posts/render?t=${posterToken({ p: p.poster, l: posterLeague(p.league, p.season), f })}`;
  const kinds = [...new Set(ideas.map((i) => i.kind))];
  const qs = (patch: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const all = { days, league: admin ? leagueId : null, season: seasonId, kind, ...patch };
    for (const [k, v] of Object.entries(all)) if (v != null && !(k === 'days' && v === 7)) p.set(k, String(v));
    const s = p.toString();
    return `/admin/fb-posts${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <Crumbs items={[['Dashboard', '/admin'], ['FB пост']]} />
      <PageHead title="FB постын санаа" count={ideas.length} />
      <p className="text-sm text-ink2 -mt-3 mb-5 max-w-3xl">
        Сүүлийн {days} хоногийн үр дүн, ойрын 14 хоногийн хуваарь, хүснэгт, статистикаас автоматаар бэлдсэн бэлэн текст. Тоо бүр DB-ээс шууд.
        Хүссэнээ засаад <b>Хуулах</b> дарж Facebook-т тавина. Энэ хуудас юу ч нийтлэхгүй.
      </p>

      <form className="flex items-end gap-3 flex-wrap mb-4 p-4 border border-line rounded-xl bg-surface">
        <label className="block">
          <span className={LBL}>Хугацаа</span>
          <select name="days" defaultValue={days} className={`${INP} w-40`}>
            {DAY_OPTS.map((d) => (
              <option key={d} value={d}>Сүүлийн {d} хоног</option>
            ))}
          </select>
        </label>
        {admin && (
          <label className="block">
            <span className={LBL}>Лиг</span>
            <select name="league" defaultValue={leagueId ?? ''} className={`${INP} w-56`}>
              <option value="">Бүх идэвхтэй лиг</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </label>
        )}
        {kind && <input type="hidden" name="kind" value={kind} />}
        {seasonId && <input type="hidden" name="season" value={seasonId} />}
        <button className={BTN_SOLID}>
          <I n="refresh" className="text-base" /> Шинэчлэх
        </button>
        <span className="text-xs text-muted ml-auto">Дата: {today} (УБ цаг)</span>
      </form>

      {seasonId && (
        <div className="mb-4 flex items-center gap-2 flex-wrap text-sm border border-primary/40 bg-primary/5 rounded-xl px-4 py-2.5">
          <I n="filter_alt" className="text-base text-primary-ink" />
          Зөвхөн <b>{(out.seasons as Row[])[0] ? `${(out.seasons as Row[])[0].league} · ${(out.seasons as Row[])[0].season}` : 'сонгосон улирал'}</b>-ын санаа
          <Link href={qs({ season: null })} className="ml-auto text-xs text-primary-ink hover:underline">Бүх идэвхтэй лиг харах</Link>
        </div>
      )}

      {kinds.length > 1 && (
        <div className="flex gap-2 flex-wrap mb-5">
          <Link href={qs({ kind: null })} className={`px-3 py-1.5 rounded-full text-xs font-medium border ${!kind ? 'border-primary text-primary-ink bg-primary/10' : 'border-line2 text-ink2 hover:border-primary'}`}>
            Бүгд ({ideas.length})
          </Link>
          {kinds.map((k) => (
            <Link key={k} href={qs({ kind: k })} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border ${kind === k ? 'border-primary text-primary-ink bg-primary/10' : 'border-line2 text-ink2 hover:border-primary'}`}>
              <I n={KIND_META[k][1]} className="text-sm" /> {KIND_META[k][0]} ({ideas.filter((i) => i.kind === k).length})
            </Link>
          ))}
        </div>
      )}

      {!linksReady && (
        <div className="mb-5 border border-line2 rounded-xl px-4 py-3 text-sm text-ink2">
          <I n="info" className="text-base align-[-3px] mr-1" /> Лиг, баг, тоглогчийг mention хийхийн тулд Supabase SQL Editor дээр{' '}
          <code className="text-xs bg-raise px-1 rounded">database/2026-12-07-fb-links.sql</code>-ийг нэг удаа ажиллуулна уу.
        </div>
      )}

      {warnings.length > 0 && (
        <details className="mb-5 border border-amber-400/40 bg-amber-400/5 rounded-xl px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-amber-700 dark:text-amber-400">
            <I n="warning" className="text-base align-[-3px] mr-1" /> Дата дутуу байна ({warnings.length}). Постын чанарт нөлөөлнө.
          </summary>
          <ul className="mt-2 space-y-1.5 text-sm text-ink2">
            {warnings.map((w, i) => (
              <li key={i}>
                <b className="text-ink">{w.league}</b> <span className="text-muted">({w.season})</span>: {w.text}
              </li>
            ))}
          </ul>
        </details>
      )}

      {shown.length === 0 ? (
        <Empty icon="campaign">
          Энэ хугацаанд пост бэлдэх дата олдсонгүй. Хугацааг уртасгаж үзээрэй.
        </Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {shown.map((p, idx) => (
            <article key={p.id} className="border border-line rounded-xl bg-surface p-4 flex flex-col">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {idx === 0 && !kind && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-white bg-primary-ink dark:bg-primary dark:text-[#1f1a17] px-2 py-0.5 rounded-full">Эхэнд нийтлэх</span>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-ink bg-primary/10 px-2 py-0.5 rounded-full">
                  <I n={KIND_META[p.kind][1]} className="text-sm" /> {KIND_META[p.kind][0]}
                </span>
                <span className="text-[11px] text-muted truncate">{p.league} · {p.season}</span>
              </div>
              <div className="flex gap-4 mb-3">
                {/* Постер: бодит датагаар сервер дээр зурагдсан 1080×1350 PNG */}
                <a href={posterUrl(p)} target="_blank" rel="noopener" className="shrink-0 w-28 sm:w-32 aspect-[4/5] rounded-lg overflow-hidden border border-line2 bg-raise block" title="Постерыг томоор харах">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${posterUrl(p)}&size=thumb`} alt={`${p.title} постер`} loading="lazy" className="w-full h-full object-cover" />
                </a>
                <div className="min-w-0 flex flex-col">
                  <h3 className="font-semibold leading-snug mb-1">{p.title}</h3>
                  <p className="text-xs text-ink2 mb-2"><b>Яагаад:</b> {p.why}</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <a href={`${posterUrl(p)}&download=1`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary text-primary-ink hover:bg-primary/10" title="FB/IG пост 1080×1350">
                      <I n="download" className="text-sm" /> FB постер
                    </a>
                    <a href={posterUrl(p, 'cover')} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-line2 text-ink2 hover:border-primary" title="Сайтын мэдээний cover 1600×900 — «Мэдээ болгох» дарвал автоматаар хавсарна">
                      <I n="image" className="text-sm" /> Мэдээний зураг
                    </a>
                  </div>
                </div>
              </div>
              <div className="mt-auto">
                <PostCard caption={p.caption} title={p.title} seasonId={p.seasonId} kind={p.kind} ideaId={p.id} days={days} aiEnabled={aiEnabled} />
                <Mentions mentions={p.mentions} canEdit={linksReady} />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
