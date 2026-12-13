'use server';

import { isAdmin, requireRole } from '@/lib/auth';
import { aiErrorMessage, hasAiKey, writeFbPost } from '@/lib/ai';
import { query } from '@/lib/db';
import { collect, type Row } from '@/lib/fb-content';
import { buildIdeas, type FbLinks } from '@/lib/fb-posts';

/**
 * Постын санааг Claude-оор дахин бичнэ. Санааг сервер дээр DB-ээс дахин бодно — Claude зөвхөн
 * тэр баримтыг (тоо, нэр) хардаг тул зохиомол тоо орох боломжгүй. Үр дүн хадгалагдахгүй, textarea-д л гарна.
 */
export async function rewriteIdeaWithAi(id: string, days: number): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const user = await requireRole(['admin', 'commissioner']);
  if (!hasAiKey()) return { ok: false, error: 'ANTHROPIC_API_KEY тохируулаагүй байна.' };
  const sid = Number(/^(\d+)-/.exec(id)?.[1]);
  if (!sid) return { ok: false, error: 'Буруу пост.' };

  const { out } = await collect((sql, params = []) => query<Row>(sql, params as never), {
    days: Math.min(30, Math.max(1, Number(days) || 7)), ahead: 14, season: sid,
  });
  const season = (out.seasons as Row[])[0];
  if (!season) return { ok: false, error: 'Улирал олдсонгүй.' };
  if (!isAdmin(user) && season.league_id !== user.league_id) return { ok: false, error: 'Эрхгүй.' };

  // FB хаягтай mention-уудыг загвартай адил хадгална
  const links: FbLinks = { league: {}, team: {}, player: {} };
  try {
    for (const r of await query<{ kind: 'league' | 'team' | 'player'; ref_id: number; url: string }>('SELECT kind, ref_id, url FROM fb_links'))
      links[r.kind][r.ref_id] = r.url;
  } catch { /* fb_links хүснэгт үүсээгүй */ }

  const idea = buildIdeas(out, links).ideas.find((i) => i.id === id);
  if (!idea) return { ok: false, error: 'Пост олдсонгүй — хуудсаа шинэчилнэ үү.' };

  const facts = {
    league: idea.league, season: idea.season, kind: idea.kind, title: idea.title, why: idea.why,
    data: idea.poster,
    standings: (season.standings as Row[]).slice(0, 6).map((t) => ({ rank: t.rank, team: t.team, w: t.w, l: t.l, streak: t.streak })),
  };
  try {
    return { ok: true, text: await writeFbPost(facts, idea.caption) };
  } catch (err) {
    console.error('[fb-posts ai]', aiErrorMessage(err));
    return { ok: false, error: aiErrorMessage(err) };
  }
}
