import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { objectKey, publicUrl, storageEnabled } from './storage';
import { uploadRoot } from './upload';

// Facebook/Messenger-ийн линкийн карт (og:image) зурахад хэрэглэх туслахууд.
// next/og (satori) нь монгол кирилл (Ү, Ө) бүхий TTF фонт, PNG/JPEG зураг шаарддаг.
// Фонтууд нь FB постертэй (src/lib/poster.tsx) ижил — assets/fonts (SIL OFL).

type OgFont = { name: string; data: Buffer; weight: 700 | 800; style: 'normal' };

const FONT_DIR = path.join(process.cwd(), 'assets/fonts');
let fonts: Promise<OgFont[]> | null = null;

export function ogFonts(): Promise<OgFont[]> {
  fonts ??= Promise.all([
    fs.readFile(path.join(FONT_DIR, 'manrope-800.ttf')),
    fs.readFile(path.join(FONT_DIR, 'oswald-700.ttf')),
  ]).then(([manrope, oswald]) => [
    { name: 'Manrope', data: manrope, weight: 800, style: 'normal' },
    { name: 'Oswald', data: oswald, weight: 700, style: 'normal' },
  ]);
  return fonts;
}

/** DB-ийн "uploads/..." зургийг PNG data URL болгоно (webp зэргийг satori уншдаггүй). Олдохгүй бол null. */
export async function imageDataUrl(rel: string | null | undefined, size = 320): Promise<string | null> {
  if (!rel) return null;
  try {
    const key = objectKey(rel);
    let buf: Buffer;
    if (storageEnabled()) {
      const res = await fetch(publicUrl(key), { signal: AbortSignal.timeout(6000) });
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } else {
      const root = uploadRoot();
      const abs = path.resolve(root, key);
      if (!abs.startsWith(root + path.sep)) return null;
      buf = await fs.readFile(abs);
    }
    const sharp = (await import('sharp')).default;
    const png = await sharp(buf)
      .resize(size, size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}
