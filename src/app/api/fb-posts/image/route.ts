// FB постын санааны зураг. Зөвхөн admin/commissioner.
//   ?format=poster (анхдагч) — FB 1080×1350 · ?format=cover — сайтын мэдээний 1600×900 · ?download=1 — файлаар татна
import type { NextRequest } from 'next/server';
import { getUser } from '@/lib/auth';
import { loadIdea } from '@/lib/fb-idea';
import { posterLeague, renderPoster } from '@/lib/poster';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id') ?? '';
  const format = sp.get('format') === 'cover' ? 'cover' : 'poster';

  const r = await loadIdea(user, id, Number(sp.get('days')));
  if ('error' in r) return new Response(r.error, { status: r.status });

  // Хуучин (id-аар) URL — DB-ээс дахин боддог. Admin хуудас одоо /api/fb-posts/render ашиглана.
  const headers: Record<string, string> = { 'Cache-Control': 'private, max-age=600' };
  if (sp.get('download')) headers['Content-Disposition'] = `attachment; filename="ligmn-${id}${format === 'cover' ? '-news' : ''}.png"`;
  return renderPoster(r.idea.poster, posterLeague(r.idea.league, r.idea.season), headers, format);
}
