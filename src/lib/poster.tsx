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

/** Багийн лого → data URL (зөвхөн PNG/JPEG — renderer эдгээрийг дэмжинэ), эсвэл null */
const logoCache = new Map<string, Promise<string | null>>();
function logoData(p: string | null): Promise<string | null> {
  if (!p) return Promise.resolve(null);
  const ext = p.split('.').pop()?.toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null;
  if (!type) return Promise.resolve(null);
  if (!logoCache.has(p)) {
    logoCache.set(p, (async () => {
      try {
        let buf: Buffer;
        if (storageEnabled()) {
          const res = await fetch(publicUrl(objectKey(p)), { signal: AbortSignal.timeout(6000) });
          if (!res.ok) return null;
          buf = Buffer.from(await res.arrayBuffer());
        } else {
          const root = uploadRoot();
          const abs = path.resolve(root, objectKey(p));
          if (!abs.startsWith(root + path.sep)) return null;
          buf = await readFile(abs);
        }
        return buf.length > 3_000_000 ? null : `data:${type};base64,${buf.toString('base64')}`;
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

const Chip = ({ v, l }: { v: string; l: string }) => (
  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '22px 8px', background: C.card, borderRadius: 20, border: `2px solid ${C.line}` }}>
    <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 60, lineHeight: 1, color: C.text }}>{v}</div>
    <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 20, letterSpacing: 2, color: C.text2, marginTop: 10, textAlign: 'center' }}>{l}</div>
  </div>
);

function Body({ p, logos }: { p: Poster; logos: Map<string, string | null> }) {
  switch (p.t) {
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
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 330, lineHeight: 0.8, color: C.accent, letterSpacing: -6 }}>{p.big}</div>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: 64, color: C.text, paddingBottom: 18 }}>{p.bigLabel}</div>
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
    case 'list': {
      const roomy = p.rows.length <= 4;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 14 }}>
          {p.rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 22, background: i === 0 && /^\d$/.test(r.rank) ? 'rgba(242,116,58,0.16)' : C.card, borderRadius: 20, padding: roomy ? '36px 30px' : '20px 26px' }}>
              {r.rank ? (
                <div style={{ display: 'flex', justifyContent: 'center', minWidth: 64, fontFamily: DISPLAY, fontWeight: 700, fontSize: /^\d$/.test(r.rank) ? 56 : 26, color: C.accent }}>{r.rank}</div>
              ) : null}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: roomy ? 56 : 44, textTransform: 'uppercase', color: C.text, lineHeight: 1.05 }}>{r.name}</div>
                <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 600, fontSize: 22, color: C.text2, marginTop: 4 }}>{r.sub}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontWeight: 700, fontSize: roomy ? 72 : 58, color: C.text, lineHeight: 1 }}>{r.value}</div>
                {r.unit ? <div style={{ display: 'flex', fontFamily: BODY, fontWeight: 800, fontSize: 16, letterSpacing: 2, color: C.text2 }}>{r.unit}</div> : null}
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

function teamsOf(p: Poster): PosterTeam[] {
  switch (p.t) {
    case 'player': case 'team': return [p.team];
    case 'game': case 'versus': return [p.home, p.away];
    case 'games': return p.rows.flatMap((r) => [r.home, r.away]);
    default: return [];
  }
}

/** "Увс лиг" + "Увс лиг 2027 /Эрэгтэй/" → улирлын нэр аль хэдийн лигийн нэртэй бол давтахгүй */
export const posterLeague = (league: string, season: string) =>
  season.toLowerCase().includes(league.toLowerCase()) ? season : `${league} · ${season}`;

/** Постерыг PNG ImageResponse болгоно */
export async function renderPoster(poster: Poster, league: string, headers?: Record<string, string>) {
  const logos = new Map<string, string | null>();
  await Promise.all(teamsOf(poster).map(async (t) => t.logo && logos.set(t.logo, await logoData(t.logo))));
  return new ImageResponse(<Frame p={poster} league={league} logos={logos} />, { width: W, height: H, fonts: await loadFonts(), headers });
}
