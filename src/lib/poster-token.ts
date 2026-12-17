import 'server-only';
// Постерын өгөгдлийг (тоо, нэр — бүгд нийтийн дата) гарын үсэгтэй URL болгоно.
// Зураг зурах route DB-ээс дахин уншихгүй, URL нь агуулгаараа өөрчлөгддөг тул CDN удаан кэшлэж болно.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { Poster } from './fb-posts';
import type { PosterFormat } from './poster';

export type PosterJob = { p: Poster; l: string; f: PosterFormat };

// Session-ий нууц үгээс тусдаа түлхүүр гаргана (нэг түлхүүрийг өөр зорилгоор давхар хэрэглэхгүй)
function key(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET тохируулаагүй.');
  return createHmac('sha256', s).update('lig.mn/poster-url/v1').digest();
}

const sign = (d: string) => createHmac('sha256', key()).update(d).digest('base64url').slice(0, 32);

export function posterToken(job: PosterJob): string {
  const d = deflateRawSync(Buffer.from(JSON.stringify(job)), { level: 9 }).toString('base64url');
  return `${d}.${sign(d)}`;
}

export function readPosterToken(t: string | null): PosterJob | null {
  if (!t || t.length > 12000) return null;
  const i = t.lastIndexOf('.');
  if (i < 1) return null;
  const d = t.slice(0, i), sig = Buffer.from(t.slice(i + 1));
  const want = Buffer.from(sign(d));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  try {
    const job = JSON.parse(inflateRawSync(Buffer.from(d, 'base64url'), { maxOutputLength: 200_000 }).toString()) as PosterJob;
    return job?.p && typeof job.l === 'string' && (job.f === 'poster' || job.f === 'cover') ? job : null;
  } catch {
    return null;
  }
}
