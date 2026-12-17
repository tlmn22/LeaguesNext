/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
// FB постын 1080×1350 постер (next/og). Route болон тестийн скрипт хоёулаа ашиглана.
// Зургийн бүх тоо, нэр нь buildIdeas()-ийн `poster` өгөгдлөөс — DB-ээс шууд.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { Poster, PosterTeam } from './fb-posts';
import { objectKey, publicUrl, storageEnabled } from './storage';
import { uploadRoot } from './upload';

export const POSTER_W = 1080, POSTER_H = 1350;
const W = POSTER_W, H = POSTER_H;
const C = {
  bg: '#12141f', bg2: '#1b1e2e', card: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.12)',
  text: '#f3f4f8', text2: '#a9adbd', accent: '#f2743a', accentDeep: '#e8601c',
};
const DISPLAY = 'Oswald', BODY = 'Manrope';

// Oswald/Manrope (SIL OFL, assets/fonts) — латин + кирилл + кирилл-ext (Ө, Ү) нэг файлд нэгтгэсэн
let fontsP: Promise<{ name: string; data: Buffer; weight: 500 | 600 | 700 | 800; style: 'normal' }[]> | null = null;
function loadFonts() {
  fontsP ??= Promise.all(
    ([['Oswald', 'oswald-500.ttf', 500], ['Oswald', 'oswald-700.ttf', 700], ['Manrope', 'manrope-600.ttf', 600], ['Manrope', 'manrope-800.ttf', 800]] as const).map(
      async ([name, file, weight]) => ({ name, weight, style: 'normal' as const, data: await readFile(path.join(process.cwd(), 'assets', 'fonts', file)) }),
    ),
  );
  return fontsP;
}

/**
 * Багийн лого / тоглогчийн зураг → data URL, эсвэл null. Renderer зөвхөн PNG/JPEG дэмждэг тул
 * sharp байвал (Next-ийн хамт суудаг) webp-г хөрвүүлж, том зургийг жижигрүүлнэ.
 */
const logoCache = new Map<string, Promise<string | null>>();
async function readStored(p: string): Promise<Buffer | null> {
  if (storageEnabled()) {
    const res = await fetch(publicUrl(objectKey(p)), { signal: AbortSignal.timeout(6000) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  const root = uploadRoot();
  const abs = path.resolve(root, objectKey(p));
  if (!abs.startsWith(root + path.sep)) return null;
  return readFile(abs);
}
function logoData(p: string | null): Promise<string | null> {
  if (!p) return Promise.resolve(null);
  const ext = p.split('.').pop()?.toLowerCase() ?? '';
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return Promise.resolve(null);
  if (!logoCache.has(p)) {
    logoCache.set(p, (async () => {
      try {
        const buf = await readStored(p);
        if (!buf || buf.length > 8_000_000) return null;
        try {
          const sharp = (await import('sharp')).default;
          const alpha = (await sharp(buf).metadata()).hasAlpha;
          // Тунгалаг дэвсгэртэй (cutout) зургийн хоосон захыг тайрна — тоглогч томорч харагдана
          const trimmed = alpha ? await sharp(buf).rotate().trim().toBuffer().catch(() => buf) : buf;
          const img = sharp(trimmed).rotate().resize(640, 640, { fit: 'inside', withoutEnlargement: true });
          const out = alpha ? await img.png().toBuffer() : await img.jpeg({ quality: 86 }).toBuffer();
          return `data:image/${alpha ? 'png' : 'jpeg'};base64,${out.toString('base64')}`;
        } catch {
          // sharp байхгүй бол зөвхөн PNG/JPEG-ийг шууд
          if (ext === 'webp' || buf.length > 3_000_000) return null;
          return `data:image/${ext === 'png' ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`;
        }
      } catch {
        return null;
      }
    })());
  }
  return logoCache.get(p)!;
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function Badge({ team, logos, size }: { team: PosterTeam; logos: Map<string, string | null>; size: number }) {
  const src = team.logo ? logos.get(team.logo) : null;
  return src ? (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <img src={src} width={Math.round(size * 0.84)} height={Math.round(size * 0.84)} style={{ objectFit: 'contain' }} />
    </div>
  ) : (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: C.bg2, border: `3px solid ${C.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 700, fontSize: size * 0.38, color: C.accent }}>
      {initials(team.name)}
    </div>
  );
}

/** Тоглогчийн зураг (дөрвөлжин, бөөрөнхий булантай). Зураггүй бол нэрийн эхний үсэг */
function Avatar({ src, name, size, radius }: { src: string | null | undefined; name: string; size: number; radius?: number }) {
  const r = radius ?? Math.round(size * 0.16); // дөрвөлжин, булан нь бага зэрэг бөөрөнхий
  return src ? (
    <div style={{ width: size, height: size, borderRadius: r, overflow: 'hidden', display: 'flex', border: `3px solid ${C.accent}`, background: C.bg2, flexShrink: 0 }}>
      <img src={src} width={size - 6} height={size - 6} style={{ objectFit: 'cover', objectPosition: 'top' }} />
    </div>
  ) : (
    <div style={{ width: size, height: size, borderRadius: r, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg2, border: `3px solid ${C.line}`, fontFamily: DISPLAY, fontWeight: 700, fontSize: size * 0.36, color: C.text2, flexShrink: 0 }}>
      {initials(name.replace(/^\S+\.\s*/, '')) || '?'}
    </div>
  );
}

/** Хөрөг зураг (тоглогчийн постерт): дээд хэсгээр нь тайрна */
function Portrait({ src, w, h }: { src: string; w: number; h: number }) {
  return (
    <div style={{ width: w, height: h, borderRadius: 24, overflow: 'hidden', display: 'flex', border: `4px solid ${C.accent}`, background: C.bg2, flexShrink: 0 }}>
      <img src={src} width={w - 8} height={h - 8} style={{ objectFit: 'cover', objectPosition: 'top' }} />
    </div>
  );
}

function TableRows({ rows, logos, rowH, max }: { rows: Extract<Poster, { t: 'table' }>['rows']; logos: Map<string, string | null>; rowH: number; max: number }) {
  const fs = Math.round(rowH * 0.36);
  const head = (t: string, w: number, align: 'center' | 'flex-start' = 'center') => (
    <div style={{ display: 'flex', width: w, justifyContent: align, fontFamily: BODY, fontWeight: 800, fontSize: 18, letterSpacing: 2, color: C.text2 }}>{t}</div>
  );
  const num = (t: string, w: number, color: string = C.text) => (
    <div style={{ display: 'flex', width: w, justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 700, fontSize: fs + 4, color }}>{t}</div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 20px', gap: 14, height: 30 }}>
        {head('#', 44)}
        <div style={{ display: 'flex', width: rowH - 22 }} />
        <div style={{ display: 'flex', flex: 1, fontFamily: BODY, fontWeight: 800, fontSize: 18, letterSpacing: 2, color: C.text2 }}>БАГ</div>
        {head('Я-Я', 110)}
        {head('ЗӨРҮҮ', 100)}
        {head('ЦУВРАЛ', 100)}
      </div>
      {rows.slice(0, max).map((r) => (
        <div key={r.rank} style={{ display: 'flex', alignItems: 'center', height: rowH, gap: 14, padding: '0 20px', borderRadius: 14, background: r.rank === 1 ? 'rgba(242,116,58,0.16)' : C.card }}>
          <div style={{ display: 'flex', width: 44, justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 700, fontSize: fs + 6, color: r.rank <= 4 ? C.accent : C.text2 }}>{r.rank}</div>
          <Badge team={r.team} logos={logos} size={rowH - 22} />
          <div style={{ display: 'flex', flex: 1, fontFamily: BODY, fontWeight: 800, fontSize: fs, color: C.text, overflow: 'hidden', whiteSpace: 'nowrap' }}>{r.team.name}</div>
          {num(`${r.w}-${r.l}`, 110)}
          {num(`${r.diff > 0 ? '+' : ''}${r.diff}`, 100, r.diff > 0 ? '#7ad89a' : r.diff < 0 ? '#ff8f8f' : C.text2)}
          <div style={{ display: 'flex', width: 100, justifyContent: 'center' }}>
            {r.streak ? (
              <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: fs - 2, padding: '2px 12px', borderRadius: 10, color: '#fff', background: r.streak.startsWith('W') ? 'rgba(46,160,90,0.55)' : 'rgba(210,70,70,0.5)' }}>{r.streak}</div>
            ) : null}
          </div>
        </div>
      ))}
      {rows.length > max ? (
        <div style={{ display: 'flex', justifyContent: 'center', fontFamily: BODY, fontWeight: 700, fontSize: 20, color: C.text2, marginTop: 4 }}>
          …болон өөр {rows.length - max} баг · бүтэн хүснэгт Lig.mn дээр
        </div>
      ) : null}
    </div>
  );
}

// "Та мэдэх үү?" — зүүн талд том тоо, баруун талд богино тайлбар
function FactRows({ rows, max, cover }: { rows: Extract<Poster, { t: 'facts' }>['rows']; max: number; cover?: boolean }) {
  const list = rows.slice(0, max);
  const roomy = list.length <= 3;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: cover ? 'center' : 'flex-start', gap: cover ? 14 : 18 }}>
      {list.map((r, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 28, background: i === 0 ? 'rgba(242,116,58,0.16)' : C.card, borderRadius: 20, padding: cover ? '16px 28px' : roomy ? '34px 32px' : '22px 30px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', width: cover ? 220 : 250, flexShrink: 0, fontFamily: DISPLAY, fontWeight: 700, fontSize: (cover ? 70 : 88) - Math.max(0, r.big.length - 4) * 8, lineHeight: 1, color: C.accent }}>{r.big}</div>
          <div style={{ display: 'flex', flex: 1, fontFamily: BODY, fontWeight: 800, fontSize: cover ? 26 : roomy ? 36 : 31, lineHeight: 1.25, color: C.text }}>{r.label}</div>
        </div>
      ))}
    </div>
  );
}

const Chip = ({ v, l, small }: { v: string; l: string; small?: boolean }) => (
  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: small ? '16px 4px' : '22px 8px', background: C.card, borderRadius: 20, border: `2px solid ${C.line}` }}>
    <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: small ? 42 : 60, lineHeight: 1, color: C.text }}>{v}</div>
    <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: small ? 13 : 20, letterSpacing: small ? 1 : 2, color: C.text2, marginTop: small ? 8 : 10, textAlign: 'center' }}>{l}</div>
  </div>
);

function Body({ p, logos }: { p: Poster; logos: Map<string, string | null> }) {
  const photo = p.t === 'player' && p.photo ? logos.get(p.photo) : null;
  switch (p.t) {
    case 'facts':
      return <FactRows rows={p.rows} max={5} />;
    case 'player':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
            <Badge team={p.team} logos={logos} size={120} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: p.name.length > 22 ? 58 : 70, lineHeight: 1, textTransform: 'uppercase', color: C.text }}>{p.name}</div>
              <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 30, color: C.text2, marginTop: 10 }}>{p.team.name}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 26, marginTop: 40 }}>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: photo ? 300 : 330, lineHeight: 0.8, color: C.accent, letterSpacing: -6 }}>{p.big}</div>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 64, color: C.text, paddingBottom: 18 }}>{p.bigLabel}</div>
            {photo ? <div style={{ display: 'flex', marginLeft: 'auto' }}><Portrait src={photo} w={300} h={360} /></div> : null}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 52 }}>{p.chips.map(([v, l]) => <Chip key={l} v={v} l={l} />)}</div>
          <div style={{ display: 'flex', marginTop: 'auto', fontFamily: BODY, fontWeight: 800, fontSize: 30, color: C.text2 }}>{p.foot}</div>
        </div>
      );
    case 'game': {
      const hw = p.hs > p.as;
      const side = (t: PosterTeam, sc: number, win: boolean) => (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
          <Badge team={t} logos={logos} size={190} />
          <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: 30, color: C.text, textAlign: 'center', height: 80, display: 'flex', alignItems: 'center' }}>{t.name}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 190, lineHeight: 0.85, color: win ? C.text : C.text2 }}>{sc}</div>
        </div>
      );
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 30 }}>
            {side(p.home, p.hs, hw)}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: 120 }}>
              {p.badge ? <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: '#fff', background: C.accentDeep, padding: '4px 18px', borderRadius: 12 }}>{p.badge}</div> : null}
            </div>
            {side(p.away, p.as, !hw)}
          </div>
          {p.quarters.length ? (
            <div style={{ display: 'flex', gap: 12, marginTop: 50, justifyContent: 'center' }}>
              {p.quarters.map((q) => (
                <div key={q} style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 26, color: C.text2, background: C.card, padding: '10px 18px', borderRadius: 12 }}>{q}</div>
              ))}
            </div>
          ) : null}
          {p.foot ? (
            <div style={{ display: 'flex', marginTop: 'auto', alignItems: 'center', gap: 16, fontFamily: BODY, fontWeight: 800, fontSize: 30, color: C.text, background: C.card, padding: '22px 28px', borderRadius: 20, borderLeft: `8px solid ${C.accent}` }}>
              {p.foot}
            </div>
          ) : null}
        </div>
      );
    }
    case 'games': {
      const rows = p.rows;
      const rh = rows.length > 6 ? 84 : 104;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 12 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', height: rh, background: C.card, borderRadius: 18, padding: '0 20px', gap: 16 }}>
              <Badge team={r.home} logos={logos} size={rh - 30} />
              <div style={{ flex: 1, display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 26, color: C.text }}>{r.home.name}</div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 200 }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: r.mid === 'VS' ? 34 : 46, color: r.mid === 'VS' ? C.accent : C.text }}>{r.mid}</div>
                {r.when ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 18, color: C.text2 }}>{r.when}</div> : null}
              </div>
              <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', fontFamily: BODY, fontWeight: 800, fontSize: 26, color: C.text, textAlign: 'right' }}>{r.away.name}</div>
              <Badge team={r.away} logos={logos} size={rh - 30} />
            </div>
          ))}
          {p.table?.length ? (
            <div style={{ display: 'flex', marginTop: 'auto', gap: 12 }}>
              {p.table.map(([n, v]) => (
                <div key={n} style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.card, borderRadius: 16, padding: '14px 16px', borderTop: `5px solid ${C.accent}` }}>
                  <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 20, color: C.text2 }}>{n}</div>
                  <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.text }}>{v}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      );
    }
    case 'team':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center' }}>
          <Badge team={p.team} logos={logos} size={260} />
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 64, textTransform: 'uppercase', color: C.text, marginTop: 30, textAlign: 'center' }}>{p.team.name}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 280, lineHeight: 1, color: C.accent, marginTop: 10 }}>{p.big}</div>
          <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 28, letterSpacing: 3, color: C.text2, marginTop: 8 }}>{p.bigLabel}</div>
          <div style={{ display: 'flex', gap: 16, marginTop: 'auto', width: '100%' }}>{p.chips.map(([v, l]) => <Chip key={l} v={v} l={l} />)}</div>
        </div>
      );
    case 'versus': {
      const side = (t: PosterTeam, rec?: string) => (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
          <Badge team={t} logos={logos} size={220} />
          <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: 32, color: C.text, textAlign: 'center', height: 90, display: 'flex', alignItems: 'center' }}>{t.name}</div>
          {rec ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 24, color: C.text2 }}>{rec}</div> : null}
        </div>
      );
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 40 }}>
            {side(p.home, p.homeRec)}
            <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 110, color: C.accent, width: 170, display: 'flex', justifyContent: 'center' }}>VS</div>
            {side(p.away, p.awayRec)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', gap: 10, background: C.card, borderRadius: 24, padding: '30px 20px' }}>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 56, color: C.text }}>{p.when}</div>
            {p.where ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 28, color: C.text2 }}>{p.where}</div> : null}
            {p.prev ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 24, color: C.text2 }}>{p.prev}</div> : null}
          </div>
        </div>
      );
    }
    case 'table': {
      const n = Math.min(p.rows.length, 12);
      return <TableRows rows={p.rows} logos={logos} rowH={n > 9 ? 62 : n > 6 ? 76 : 92} max={12} />;
    }
    case 'list': {
      const roomy = p.rows.length <= 4, few = p.rows.length <= 3 && !p.extra?.length;
      const faces = p.rows.some((r) => r.photo && logos.get(r.photo));
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: few ? 28 : faces ? 12 : 14, justifyContent: few ? 'center' : 'flex-start' }}>
          {p.rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 22, background: i === 0 && /^\d$/.test(r.rank) ? 'rgba(242,116,58,0.16)' : C.card, borderRadius: 20, padding: few ? '48px 36px' : roomy ? (faces ? '24px 30px' : '36px 30px') : faces ? '12px 26px' : '20px 26px' }}>
              {r.rank ? (
                <div style={{ display: 'flex', justifyContent: 'center', minWidth: 64, fontFamily: DISPLAY, fontWeight: 700, fontSize: /^\d$/.test(r.rank) ? 56 : 26, color: C.accent }}>{r.rank}</div>
              ) : null}
              {faces ? <Avatar src={r.photo ? logos.get(r.photo) : null} name={r.name} size={few ? 124 : roomy ? 100 : 76} /> : null}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: few ? (faces ? 54 : 64) : roomy ? (faces ? 50 : 56) : 44, textTransform: 'uppercase', color: C.text, lineHeight: 1.05 }}>{r.name}</div>
                <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: few ? (faces ? 23 : 28) : 22, color: C.text2, marginTop: few ? 10 : 4 }}>{r.sub}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: few ? 84 : roomy ? 72 : 58, color: few ? C.accent : C.text, lineHeight: 1 }}>{r.value}</div>
                {r.unit ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: few ? 20 : 16, letterSpacing: 2, color: C.text2, marginTop: few ? 8 : 0 }}>{r.unit}</div> : null}
              </div>
            </div>
          ))}
          {p.extra?.length ? <div style={{ display: 'flex', gap: 14, marginTop: 'auto' }}>{p.extra.map(([v, l]) => <Chip key={l} v={v} l={l} />)}</div> : null}
        </div>
      );
    }
  }
}

function Frame({ p, league, logos }: { p: Poster; league: string; logos: Map<string, string | null> }) {
  return (
    <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', background: `linear-gradient(160deg, ${C.bg} 0%, ${C.bg2} 60%, #2a1d1c 130%)`, padding: '64px 72px 56px', position: 'relative', fontFamily: BODY }}>
      {/* Чимэглэл: баруун дээд буланд налуу улбар шар зурвас */}
      <div style={{ position: 'absolute', top: -120, right: -160, width: 520, height: 520, borderRadius: 260, background: 'rgba(242,116,58,0.14)', display: 'flex' }} />
      <div style={{ position: 'absolute', top: 0, left: 0, width: 14, height: H, background: C.accentDeep, display: 'flex' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 32, letterSpacing: 3, textTransform: 'uppercase', color: C.text2, maxWidth: 760, display: 'flex' }}>{league}</div>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.text }}>
          LIG<span style={{ color: C.accent }}>.MN</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 34, marginBottom: 40 }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: p.headline.length > 16 ? 84 : 104, lineHeight: 0.95, textTransform: 'uppercase', color: C.text }}>{p.headline}</div>
        {p.sub ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 30, color: C.text2, marginTop: 14 }}>{p.sub}</div> : null}
      </div>
      <Body p={p} logos={logos} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 34, paddingTop: 22, borderTop: `2px solid ${C.line}`, fontFamily: BODY, fontWeight: 800, fontSize: 22, color: C.text2 }}>
        <div style={{ display: 'flex' }}>Бүтэн статистик · Lig.mn</div>
        <div style={{ display: 'flex' }}>#LigMN</div>
      </div>
    </div>
  );
}

// ── Мэдээний cover (16:9, 1600×900) — сайтын мэдээний зураг (.lmn-media aspect-ratio 16/9) ──
export const COVER_W = 1600, COVER_H = 900;

function CoverBody({ p, logos }: { p: Poster; logos: Map<string, string | null> }) {
  const big = (v: string, size = 300) => <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: size, lineHeight: 0.85, color: C.accent, letterSpacing: -6 }}>{v}</div>;
  const name = (t: string, size = 30) => <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: size, color: C.text, textAlign: 'center', justifyContent: 'center' }}>{t}</div>;
  switch (p.t) {
    case 'facts':
      return <FactRows rows={p.rows} max={4} cover />;
    case 'player': {
      const photo = p.photo ? logos.get(p.photo) : null;
      return (
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', gap: 36 }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Badge team={p.team} logos={logos} size={110} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: p.name.length > 22 ? 52 : 62, lineHeight: 1, textTransform: 'uppercase', color: C.text }}>{p.name}</div>
              <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 28, color: C.text2, marginTop: 8 }}>{p.team.name}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 24, marginTop: 34 }}>
            {big(p.big, 280)}
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 60, color: C.text, paddingBottom: 14 }}>{p.bigLabel}</div>
          </div>
          <div style={{ display: 'flex', gap: photo ? 10 : 14, marginTop: 40 }}>{p.chips.map(([v, l]) => <Chip key={l} v={v} l={l} small={!!photo} />)}</div>
        </div>
        {photo ? <Portrait src={photo} w={300} h={420} /> : null}
        </div>
      );
    }
    case 'game':
    case 'versus': {
      const isGame = p.t === 'game';
      const side = (t: PosterTeam, score?: number, win?: boolean) => (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <Badge team={t} logos={logos} size={200} />
          {name(t.name, 30)}
          {score != null ? <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 170, lineHeight: 0.9, color: win ? C.text : C.text2 }}>{score}</div> : null}
        </div>
      );
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {side(p.home, isGame ? p.hs : undefined, isGame ? p.hs > p.as : undefined)}
            <div style={{ display: 'flex', width: 130, justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 700, fontSize: isGame ? 44 : 96, color: C.accent }}>
              {isGame ? (p.badge ?? '') : 'VS'}
            </div>
            {side(p.away, isGame ? p.as : undefined, isGame ? p.as > p.hs : undefined)}
          </div>
          {!isGame ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 34, gap: 6 }}>
              <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 46, color: C.text }}>{p.when}</div>
              {p.where ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 24, color: C.text2 }}>{p.where}</div> : null}
            </div>
          ) : null}
        </div>
      );
    }
    case 'team':
      return (
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', gap: 50 }}>
          <Badge team={p.team} logos={logos} size={280} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 52, textTransform: 'uppercase', color: C.text }}>{p.team.name}</div>
            {big(p.big, 250)}
            <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 26, letterSpacing: 3, color: C.text2, marginTop: 10 }}>{p.bigLabel}</div>
          </div>
        </div>
      );
    case 'games': {
      const rows = p.rows.slice(0, 6);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 12 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', height: 104, background: C.card, borderRadius: 18, padding: '0 20px', gap: 14 }}>
              <Badge team={r.home} logos={logos} size={70} />
              <div style={{ flex: 1, display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 24, color: C.text }}>{r.home.name}</div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 190 }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: r.mid === 'VS' ? 32 : 44, color: r.mid === 'VS' ? C.accent : C.text }}>{r.mid}</div>
                {r.when ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 17, color: C.text2 }}>{r.when}</div> : null}
              </div>
              <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', fontFamily: BODY, fontWeight: 800, fontSize: 24, color: C.text, textAlign: 'right' }}>{r.away.name}</div>
              <Badge team={r.away} logos={logos} size={70} />
            </div>
          ))}
        </div>
      );
    }
    case 'table': {
      const n = Math.min(p.rows.length, 10);
      return <TableRows rows={p.rows} logos={logos} rowH={n > 8 ? 66 : n > 6 ? 78 : 92} max={10} />;
    }
    case 'list': {
      const faces = p.rows.some((r) => r.photo && logos.get(r.photo));
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 14 }}>
          {p.rows.slice(0, 5).map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 22, background: i === 0 && /^\d$/.test(r.rank) ? 'rgba(242,116,58,0.16)' : C.card, borderRadius: 18, padding: '18px 26px' }}>
              {r.rank ? <div style={{ display: 'flex', justifyContent: 'center', minWidth: 60, fontFamily: DISPLAY, fontWeight: 700, fontSize: /^\d$/.test(r.rank) ? 50 : 24, color: C.accent }}>{r.rank}</div> : null}
              {faces ? <Avatar src={r.photo ? logos.get(r.photo) : null} name={r.name} size={p.rows.length <= 3 ? 110 : 72} /> : null}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, textTransform: 'uppercase', color: C.text, lineHeight: 1.05 }}>{r.name}</div>
                <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 20, color: C.text2, marginTop: 4 }}>{r.sub}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 54, color: C.text, lineHeight: 1 }}>{r.value}</div>
                {r.unit ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 15, letterSpacing: 2, color: C.text2 }}>{r.unit}</div> : null}
              </div>
            </div>
          ))}
        </div>
      );
    }
  }
}

function CoverFrame({ p, league, logos }: { p: Poster; league: string; logos: Map<string, string | null> }) {
  return (
    <div style={{ width: COVER_W, height: COVER_H, display: 'flex', background: `linear-gradient(135deg, ${C.bg} 0%, ${C.bg2} 55%, #2a1d1c 130%)`, position: 'relative', fontFamily: BODY }}>
      <div style={{ position: 'absolute', top: -240, left: -120, width: 560, height: 560, borderRadius: 280, background: 'rgba(242,116,58,0.12)', display: 'flex' }} />
      <div style={{ position: 'absolute', top: 0, left: 0, width: 14, height: COVER_H, background: C.accentDeep, display: 'flex' }} />
      {/* Зүүн: лиг, гарчиг, брэнд */}
      <div style={{ width: 560, display: 'flex', flexDirection: 'column', padding: '64px 40px 56px 72px' }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 500, fontSize: 28, letterSpacing: 3, textTransform: 'uppercase', color: C.text2 }}>{league}</div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto' }}>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: p.headline.length > 14 ? 78 : 100, lineHeight: 0.95, textTransform: 'uppercase', color: C.text }}>{p.headline}</div>
          {p.sub ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 28, color: C.text2, marginTop: 18 }}>{p.sub}</div> : null}
        </div>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.text }}>
          LIG<span style={{ color: C.accent }}>.MN</span>
        </div>
      </div>
      {/* Баруун: гол агуулга */}
      <div style={{ flex: 1, display: 'flex', padding: '56px 64px 56px 24px' }}>
        <CoverBody p={p} logos={logos} />
      </div>
    </div>
  );
}

/** Постерт ачаалах тоглогчийн зургууд */
function photosOf(p: Poster): string[] {
  if (p.t === 'player') return p.photo ? [p.photo] : [];
  if (p.t === 'list') return p.rows.flatMap((r) => (r.photo ? [r.photo] : []));
  return [];
}

function teamsOf(p: Poster): PosterTeam[] {
  switch (p.t) {
    case 'player': case 'team': return [p.team];
    case 'game': case 'versus': return [p.home, p.away];
    case 'games': return p.rows.flatMap((r) => [r.home, r.away]);
    case 'table': return p.rows.map((r) => r.team);
    default: return [];
  }
}

/** "Увс лиг" + "Увс лиг 2027 /Эрэгтэй/" → улирлын нэр аль хэдийн лигийн нэртэй бол давтахгүй */
export const posterLeague = (league: string, season: string) =>
  season.toLowerCase().includes(league.toLowerCase()) ? season : `${league} · ${season}`;

export type PosterFormat = 'poster' | 'cover';

/**
 * Постерыг PNG ImageResponse болгоно. poster = FB 1080×1350, cover = мэдээний 1600×900.
 * scale < 1 бол (жишээ нь admin-ы жагсаалтын thumbnail) зураг жижиг хэмжээгээр растерждана — CPU хэд дахин бага.
 */
export async function renderPoster(poster: Poster, league: string, headers?: Record<string, string>, format: PosterFormat = 'poster', scale = 1) {
  const logos = new Map<string, string | null>();
  await Promise.all([
    ...teamsOf(poster).map(async (t) => t.logo && logos.set(t.logo, await logoData(t.logo))),
    ...photosOf(poster).map(async (ph) => logos.set(ph, await logoData(ph))),
  ]);
  const fonts = await loadFonts();
  const [w, h] = format === 'cover' ? [COVER_W, COVER_H] : [W, H];
  const frame = format === 'cover' ? <CoverFrame p={poster} league={league} logos={logos} /> : <Frame p={poster} league={league} logos={logos} />;
  if (scale >= 1) return new ImageResponse(frame, { width: w, height: h, fonts, headers });
  // Satori-д transform: scale хийхэд зураг (лого, тоглогч) алдагддаг тул бүтэн хэмжээгээр зурж sharp-аар жижигрүүлнэ
  const full = Buffer.from(await new ImageResponse(frame, { width: w, height: h, fonts }).arrayBuffer());
  let out: Uint8Array = full;
  try {
    const sharp = (await import('sharp')).default;
    out = await sharp(full).resize(Math.round(w * scale)).jpeg({ quality: 82 }).toBuffer();
    return new Response(new Uint8Array(out), { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
  } catch {
    return new Response(new Uint8Array(out), { headers: { ...headers, 'Content-Type': 'image/png' } });
  }
}
