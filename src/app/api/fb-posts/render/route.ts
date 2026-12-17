// Гарын үсэгтэй постерын URL → зураг. DB уншихгүй (өгөгдөл нь URL дотор, src/lib/poster-token.ts).
//   ?t=<token> · ?size=thumb (270px JPEG, admin-ы жагсаалт) · ?download=1
// URL нь постерын агуулгаас хамаардаг (дата өөрчлөгдвөл URL өөр болно) тул CDN жилээр кэшилнэ —
// нэг постер нэг л удаа зурагдана. Агуулга нь нийтийн дата (оноо, нэр) тул нэвтрэлт шаардахгүй.
import type { NextRequest } from 'next/server';
import { readPosterToken } from '@/lib/poster-token';
import { renderPoster } from '@/lib/poster';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const job = readPosterToken(sp.get('t'));
  if (!job) return new Response('Not found', { status: 404 });
  const headers: Record<string, string> = { 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' };
  if (sp.get('download')) headers['Content-Disposition'] = `attachment; filename="ligmn-${job.f === 'cover' ? 'news' : 'post'}.png"`;
  return renderPoster(job.p, job.l, headers, job.f, sp.get('size') === 'thumb' ? 0.25 : 1);
}
