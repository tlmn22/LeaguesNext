import 'server-only';

// Дэлхийн сагсан бөмбөгийн мэдээний эх сурвалжууд (RSS/Atom). Шинэ сайт нэмэхдээ энд нэмнэ.
// Шалгасан: 2026-12-08. NBA.com, EuroLeague, BasketNews, HoopsHype нь автомат уншихыг хаадаг.
export const WORLD_SOURCES = [
  { id: 'espn', name: 'ESPN', region: 'nba', url: 'https://www.espn.com/espn/rss/nba/news' },
  { id: 'cbs', name: 'CBS Sports', region: 'nba', url: 'https://www.cbssports.com/rss/headlines/nba/' },
  { id: 'yahoo', name: 'Yahoo Sports', region: 'nba', url: 'https://sports.yahoo.com/nba/rss/' },
  { id: 'bbnews', name: 'BasketballNews', region: 'nba', url: 'https://www.basketballnews.com/feed' },
  { id: 'sbnation', name: 'SB Nation', region: 'nba', url: 'https://www.sbnation.com/rss/nba/index.xml' },
  { id: 'hoopsrumors', name: 'HoopsRumors', region: 'nba', url: 'https://www.hoopsrumors.com/feed' },
  { id: 'realgm', name: 'RealGM', region: 'nba', url: 'https://basketball.realgm.com/rss/wiretap/0/0.xml' },
  { id: 'eurohoops', name: 'Eurohoops', region: 'europe', url: 'https://www.eurohoops.net/en/feed/' },
  { id: 'sportando', name: 'Sportando', region: 'europe', url: 'https://sportando.basketball/en/feed/' },
  { id: 'talkbasket', name: 'TalkBasket', region: 'europe', url: 'https://www.talkbasket.net/feed' },
] as const;

export type SourceId = (typeof WORLD_SOURCES)[number]['id'];
export type WorldKind = 'stat' | 'transfer' | 'injury' | 'other';

export type WorldItem = {
  id: string;
  source: SourceId;
  sourceName: string;
  region: 'nba' | 'europe';
  title: string;
  url: string;
  summary: string;
  image: string | null;
  publishedAt: number | null; // ms
  tags: string[];
  kind: WorldKind;
  statScore: number;
};

// ── XML туслах ───────────────────────────────────────────────
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—' };
function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
const uncdata = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return m ? uncdata(m[1]).trim() : null;
}
function attr(block: string, name: string, a: string): string | null {
  const m = new RegExp(`<${name}\\b[^>]*\\b${a}="([^"]+)"`, 'i').exec(block);
  return m ? decode(m[1]) : null;
}
function stripHtml(html: string) {
  // RealGM мэт entity-ээр кодлогдсон HTML-ийг эхлээд тайлна
  const raw = /&lt;\w/.test(html) ? decode(html) : html;
  return decode(raw.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/The post .*? appeared first on .*$/is, '')
    .replace(/L'articolo .*$/is, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);

// ── Ангилал: стат / шилжилт / гэмтэл ─────────────────────────
const STAT_RE: [RegExp, number][] = [
  [/\btriple[- ]double/i, 5], [/\bdouble[- ]double/i, 3], [/\bcareer[- ]high/i, 4], [/\bseason[- ]high/i, 3],
  [/\b(franchise|nba|league|euroleague|all[- ]time)\s+record\b|\brecord[- ](setting|breaking)\b|\bbreaks?\b.*\brecord/i, 5],
  [/\bfirst (player|time|since)\b|\bonly (player|the \w+ player)\b|\bin (nba|league) history\b|\bhistor(y|ic)/i, 4],
  [/\b(\d{2,3})[- ]point\b|\b\d{2,3} points\b/i, 3], [/\b\d{1,2} (rebounds|assists|threes|3-pointers|blocks|steals)\b/i, 3],
  [/\bstreak\b|\bstraight (wins|games)\b|\bunbeaten\b|\bundefeated\b/i, 2], [/\bmilestone\b|\bpasses\b.*\b(career|all-time)\b|\bsurpass/i, 3],
  [/\bplayer of the (week|month)\b|\bmvp\b|\bladder\b|\bpower rankings?\b/i, 2],
  [/\bstats?\b|\bnumbers\b|\bpercent\b|%|\bper game\b|\baverag(e|ing)\b|\befficien/i, 1],
];
const TRANSFER_RE = /\b(sign(s|ed|ing)?|trade[ds]?|contract|extension|waive[ds]?|two-way|deal|free agent|acquire[ds]?|release[ds]?|parts ways|joins?|agreement|assign(s|ed)?|recall(s|ed)?|target|interested)\b/i;
const INJURY_RE = /\b(injur(y|ed|ies)|out for|sprain|strain|torn|surgery|fracture|hamstring|ankle|knee|concussion|sidelined|day-to-day)\b/i;

function classify(title: string, summary: string): { kind: WorldKind; statScore: number } {
  // Гарчиг гол жинтэй; товч тайлбар дахь "averaging 1.1 points" мэт ердийн тоо бага жинтэй
  let titleScore = 0, bodyScore = 0;
  for (const [re, w] of STAT_RE) {
    if (re.test(title)) titleScore += w * 2;
    else if (re.test(summary)) bodyScore += Math.min(w, 2);
  }
  const statScore = titleScore + bodyScore;
  if (titleScore >= 4 || statScore >= 9) return { kind: 'stat', statScore };
  if (INJURY_RE.test(title)) return { kind: 'injury', statScore };
  if (TRANSFER_RE.test(title)) return { kind: 'transfer', statScore };
  return { kind: statScore >= 6 ? 'stat' : 'other', statScore };
}

function parseFeed(xml: string, src: (typeof WORLD_SOURCES)[number]): WorldItem[] {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const out: WorldItem[] = [];
  for (const b of blocks.slice(0, 40)) {
    const title = stripHtml(tag(b, 'title') ?? '');
    const link = (tag(b, 'link') || attr(b, 'link', 'href') || '').trim();
    if (!title || !/^https?:\/\//.test(link)) continue;
    const descHtml = tag(b, 'description') ?? tag(b, 'summary') ?? '';
    const contentHtml = tag(b, 'content:encoded') ?? tag(b, 'content') ?? '';
    const summary = clip(stripHtml(descHtml || contentHtml), 420);
    const image =
      attr(b, 'enclosure', 'url') || attr(b, 'media:thumbnail', 'url') || attr(b, 'media:content', 'url') ||
      (/<img[^>]+src="([^"]+)"/i.exec(decode(contentHtml || descHtml))?.[1] ?? null);
    const dateRaw = tag(b, 'pubDate') ?? tag(b, 'published') ?? tag(b, 'updated') ?? tag(b, 'dc:date');
    const ts = dateRaw ? Date.parse(dateRaw) : NaN;
    const tags = [...b.matchAll(/<category\b[^>]*?(?:term="([^"]+)"[^>]*\/?>|>([\s\S]*?)<\/category>)/gi)]
      .map((m) => stripHtml(uncdata(m[1] ?? m[2] ?? '')))
      .filter((t) => t && t.length < 40)
      .slice(0, 6);
    out.push({
      id: `${src.id}:${link}`,
      source: src.id,
      sourceName: src.name,
      region: src.region,
      title,
      url: link,
      summary,
      image: image && /^https?:\/\//.test(image) ? image : null,
      publishedAt: Number.isFinite(ts) ? ts : null,
      tags,
      ...classify(title, summary),
    });
  }
  return out;
}

// ── Татах (сервер дээр 20 минут кэшлэнэ) ─────────────────────
type Cache = { at: number; items: WorldItem[]; errors: { source: string; error: string }[] };
const g = globalThis as unknown as { __worldNews?: Cache };
const TTL = 20 * 60 * 1000;

export async function getWorldNews(force = false): Promise<Cache> {
  if (!force && g.__worldNews && Date.now() - g.__worldNews.at < TTL) return g.__worldNews;
  const results = await Promise.allSettled(
    WORLD_SOURCES.map(async (src) => {
      const res = await fetch(src.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LigMN news reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8' },
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseFeed(await res.text(), src);
    }),
  );
  const items: WorldItem[] = [];
  const errors: Cache['errors'] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push({ source: WORLD_SOURCES[i].name, error: String((r.reason as Error)?.message ?? r.reason) });
  });
  // Ижил линк давхардахгүй
  const seen = new Set<string>();
  const uniq = items.filter((it) => (seen.has(it.url) ? false : (seen.add(it.url), true)));
  uniq.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  g.__worldNews = { at: Date.now(), items: uniq, errors };
  return g.__worldNews;
}

export const isKnownSourceUrl = (url: string) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return WORLD_SOURCES.some((s) => {
      const h = new URL(s.url).hostname.replace(/^www\./, '').replace(/^(sports|basketball)\./, '');
      return host === h || host.endsWith('.' + h);
    });
  } catch {
    return false;
  }
};

// ── Эх нийтлэлийн текст (AI ноорогт) ─────────────────────────
/** Нийтлэлийн догол мөрүүдийг татна. Сайт хаасан эсвэл хэт богино бол null (тэгвэл RSS тоймоор бичнэ). */
export async function fetchArticleText(url: string): Promise<string | null> {
  if (!isKnownSourceUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LigMN news reader)', Accept: 'text/html' },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 2_000_000);
    const scope = /<article\b[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html;
    const paras = [...scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((p) => p.length > 40 && !/^(advertisement|related|read more|subscribe|sign up)/i.test(p));
    const text = paras.join('\n\n').slice(0, 15000);
    return text.length >= 400 ? text : null;
  } catch {
    return null;
  }
}

// ── Монгол гарчгийн кэш (Claude) ─────────────────────────────
const gm = globalThis as unknown as { __worldNewsMn?: Map<string, { titleMn: string; gistMn: string }> };
export const mnCache = () => (gm.__worldNewsMn ??= new Map());
