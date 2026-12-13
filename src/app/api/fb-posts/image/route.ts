// FB постын санааны 1080×1350 постер. Зөвхөн admin/commissioner. `?download=1` бол файлаар татна.
import type { NextRequest } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { query } from '@/lib/db';
import { collect, type Row } from '@/lib/fb-content';
import { buildIdeas } from '@/lib/fb-posts';
import { posterLeague, renderPoster } from '@/lib/poster';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const days = Math.min(30, Math.max(1, Number(req.nextUrl.searchParams.get('days')) || 7));
  const sid = Number(/^(\d+)-/.exec(id)?.[1]);
  if (!sid) return new Response('Bad id', { status: 400 });

  // Хуудастай ижил параметрээр дахин бодно — постер нь хуудсан дээрх санаатай яг таарна
  const { out } = await collect((sql, params = []) => query<Row>(sql, params as never), { days, ahead: 14, season: sid });
  const season = (out.seasons as Row[])[0];
  if (!season) return new Response('Not found', { status: 404 });
  if (!isAdmin(user) && season.league_id !== user.league_id) return new Response('Forbidden', { status: 403 });
  const idea = buildIdeas(out).ideas.find((i) => i.id === id);
  if (!idea) return new Response('Not found', { status: 404 });

  const headers: Record<string, string> = { 'Cache-Control': 'private, no-store' };
  if (req.nextUrl.searchParams.get('download')) headers['Content-Disposition'] = `attachment; filename="ligmn-${id}.png"`;
  return renderPoster(idea.poster, posterLeague(idea.league, idea.season), headers);
}
