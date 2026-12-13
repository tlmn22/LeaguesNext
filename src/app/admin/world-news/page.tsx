/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { query } from '@/lib/db';
import { getWorldNews, mnCache, WORLD_SOURCES, type WorldKind } from '@/lib/world-news';
import { aiErrorMessage, hasAiKey, translateHeadlines } from '@/lib/ai';
import { Crumbs, Empty, I, INP, PageHead } from '@/components/admin/ui';
import { Submit } from '@/components/admin/client';
import { createAiDraftFromWorld, createDraftFromWorld } from './actions';

export const metadata = { title: 'Дэлхийн мэдээ' };

const KINDS: [WorldKind | 'all', string, string][] = [
  ['all', 'Бүгд', 'apps'],
  ['stat', 'Стат / амжилт', 'query_stats'],
  ['transfer', 'Шилжилт', 'swap_horiz'],
  ['injury', 'Гэмтэл', 'healing'],
  ['other', 'Бусад', 'article'],
];
const REGIONS = [['all', 'Бүгд'], ['nba', 'NBA'], ['europe', 'Европ']] as const;

function ago(ts: number | null) {
  if (!ts) return '';
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 60) return `${m} мин өмнө`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} цагийн өмнө`;
  return `${Math.round(h / 24)} өдрийн өмнө`;
}

export default async function WorldNewsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireRole(['admin']);
  const sp = await searchParams;
  const kind = (KINDS.find((k) => k[0] === sp.kind)?.[0] ?? 'stat') as WorldKind | 'all';
  const region = REGIONS.find((r) => r[0] === sp.region)?.[0] ?? 'all';
  const source = WORLD_SOURCES.find((s) => s.id === sp.source)?.id ?? '';
  const q = (sp.q ?? '').trim().toLowerCase();

  const { at, items, errors } = await getWorldNews(sp.refresh === '1');

  // Аль хэдийн ноорог/мэдээ болгосон эх сурвалжууд
  const used = new Map<string, number>();
  for (const r of await query<{ id: number; content: string }>(
    "SELECT id, content FROM news WHERE content LIKE '%Эх сурвалж:%' AND created_at > app_now() - interval '45 days'",
  )) {
    for (const m of r.content.matchAll(/Эх сурвалж: .*? — (https?:\/\/\S+)/g)) used.set(m[1], r.id);
  }

  const shown = items.filter(
    (it) =>
      (kind === 'all' || it.kind === kind) &&
      (region === 'all' || it.region === region) &&
      (!source || it.source === source) &&
      (!q || `${it.title} ${it.summary} ${it.tags.join(' ')}`.toLowerCase().includes(q)),
  );
  if (kind === 'stat') shown.sort((a, b) => b.statScore - a.statScore || (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  const visible = shown.slice(0, 90);

  // Монгол гарчиг: зөвхөн "Монголоор харах" дарсан үед, харагдаж буй мэдээг орчуулна (сервер дээр кэшлэнэ)
  const aiOn = hasAiKey();
  const mn = aiOn && sp.mn === '1';
  const cache = mnCache();
  let mnError: string | null = null;
  if (mn) {
    const missing = visible.filter((it) => !cache.has(it.url));
    const batches: typeof missing[] = [];
    for (let i = 0; i < missing.length; i += 30) batches.push(missing.slice(i, i + 30));
    try {
      const results = await Promise.all(batches.map((b) => translateHeadlines(b.map((it, j) => ({ id: j, title: it.title, teaser: it.summary })))));
      results.forEach((m, bi) => m.forEach((v, j) => batches[bi][j] && cache.set(batches[bi][j].url, v)));
    } catch (err) {
      mnError = aiErrorMessage(err);
    }
  }

  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all: Record<string, string | null> = { kind: kind === 'stat' ? null : kind, region: region === 'all' ? null : region, source: source || null, q: q || null, mn: mn ? '1' : null, ...patch };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    const s = p.toString();
    return `/admin/world-news${s ? `?${s}` : ''}`;
  };
  const chip = (active: boolean) =>
    `inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border ${active ? 'border-primary text-primary-ink bg-primary/10' : 'border-line2 text-ink2 hover:border-primary'}`;
  const count = (k: WorldKind | 'all') => items.filter((i) => (k === 'all' || i.kind === k) && (region === 'all' || i.region === region) && (!source || i.source === source)).length;

  return (
    <>
      <Crumbs items={[['Dashboard', '/admin'], ['Дэлхийн мэдээ']]} />
      <PageHead title="Дэлхийн мэдээ" count={items.length}>
        {aiOn && (
          <Link href={qs({ mn: mn ? null : '1' })} className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border ${mn ? 'border-primary text-primary-ink bg-primary/10' : 'border-line2 text-ink2 hover:border-primary'}`}>
            <I n="translate" className="text-base" /> {mn ? 'Англиар харах' : 'Монголоор харах'}
          </Link>
        )}
        <Link href={qs({ refresh: '1' })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-line2 text-ink2 hover:border-primary">
          <I n="refresh" className="text-base" /> Шинэчлэх
        </Link>
      </PageHead>
      <p className="text-sm text-ink2 -mt-3 mb-5 max-w-3xl">
        NBA болон Европын {WORLD_SOURCES.length} сайтын сүүлийн мэдээ.{' '}
        {aiOn ? (
          <>
            <b>AI ноорог</b> дарвал Claude эх нийтлэлийг уншаад монголоор, өөрийн үгээр товч мэдээ бичиж ноорог болгоно. <b>Ноорог</b> нь
            англи тойм, эх сурвалжтай хоосон ноорог үүсгэнэ. Аль нь ч нийтлэгдэхгүй — уншиж засаад та нийтэлнэ.
          </>
        ) : (
          <>Сонирхолтойг нь сонгоод <b>Ноорог</b> дарвал гарчиг, товч тойм, эх сурвалжтай ноорог үүснэ. Монголоор өөрийн үгээр бичээд нийтэлнэ.</>
        )}
      </p>
      {mnError && <div className="mb-4 text-sm text-live">Монгол гарчиг орчуулж чадсангүй: {mnError}</div>}

      <div className="flex gap-2 flex-wrap mb-3">
        {KINDS.map(([k, label, icon]) => (
          <Link key={k} href={qs({ kind: k === 'stat' ? null : k })} className={chip(kind === k)}>
            <I n={icon} className="text-sm" /> {label} ({count(k)})
          </Link>
        ))}
      </div>
      <form className="flex items-center gap-2 flex-wrap mb-5">
        {kind !== 'stat' && <input type="hidden" name="kind" value={kind} />}
        <select name="region" defaultValue={region} className={`${INP} w-32`}>
          {REGIONS.map(([r, l]) => <option key={r} value={r}>{l}</option>)}
        </select>
        <select name="source" defaultValue={source} className={`${INP} w-44`}>
          <option value="">Бүх сайт</option>
          {WORLD_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input name="q" defaultValue={q} placeholder="Хайх: Jokic, Real Madrid, record…" className={`${INP} w-64`} />
        <button className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-primary text-primary-ink hover:bg-primary/10">
          <I n="filter_list" className="text-base" /> Шүүх
        </button>
        <span className="text-xs text-muted ml-auto">Татсан: {ago(at) || 'дөнгөж сая'}</span>
      </form>

      {errors.length > 0 && (
        <div className="mb-4 text-xs text-muted">
          <I n="warning" className="text-sm align-[-3px] mr-1" /> Уншиж чадаагүй: {errors.map((e) => `${e.source} (${e.error})`).join(', ')}
        </div>
      )}

      {shown.length === 0 ? (
        <Empty icon="public">Энэ шүүлтүүрт мэдээ алга.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((it) => {
            const usedId = used.get(it.url);
            const mnT = mn ? cache.get(it.url) : undefined;
            const hidden = (
              <>
                <input type="hidden" name="url" value={it.url} />
                <input type="hidden" name="title" value={it.title} />
                <input type="hidden" name="summary" value={it.summary} />
                <input type="hidden" name="source" value={it.sourceName} />
                <input type="hidden" name="kind" value={it.kind} />
              </>
            );
            return (
              <article key={it.id} className="border border-line rounded-xl bg-surface overflow-hidden flex flex-col">
                {it.image ? (
                  <img src={it.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-40 object-cover bg-raise" />
                ) : (
                  <div className="w-full h-20 bg-raise grid place-items-center text-muted"><I n="sports_basketball" className="text-3xl opacity-40" /></div>
                )}
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center gap-2 text-[11px] text-muted mb-1.5 flex-wrap">
                    <span className="font-semibold text-ink2">{it.sourceName}</span>
                    <span>· {ago(it.publishedAt)}</span>
                    {it.kind === 'stat' && (
                      <span className="inline-flex items-center gap-0.5 text-primary-ink bg-primary/10 px-1.5 py-0.5 rounded-full font-semibold">
                        <I n="query_stats" className="text-xs" /> стат {it.statScore}
                      </span>
                    )}
                    {it.kind === 'transfer' && <span className="text-ink2 bg-raise px-1.5 py-0.5 rounded-full">шилжилт</span>}
                    {it.kind === 'injury' && <span className="text-live bg-live/10 px-1.5 py-0.5 rounded-full">гэмтэл</span>}
                  </div>
                  {mnT ? (
                    <>
                      <h3 className="font-semibold leading-snug mb-1">{mnT.titleMn}</h3>
                      <p className="text-[11px] text-muted mb-1.5 line-clamp-2">{it.title}</p>
                      <p className="text-xs text-ink2 leading-relaxed line-clamp-4 mb-3">{mnT.gistMn}</p>
                    </>
                  ) : (
                    <>
                      <h3 className="font-semibold leading-snug mb-1.5">{it.title}</h3>
                      <p className="text-xs text-ink2 leading-relaxed line-clamp-4 mb-3">{it.summary}</p>
                    </>
                  )}
                  {it.tags.length > 0 && <div className="text-[10px] text-muted mb-3 line-clamp-1">{it.tags.join(' · ')}</div>}
                  <div className="mt-auto flex items-center gap-2 flex-wrap">
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-line2 text-ink2 hover:border-primary">
                      Эх сурвалж <I n="open_in_new" className="text-xs" />
                    </a>
                    {usedId ? (
                      <Link href={`/admin/news/${usedId}`} className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-open text-open bg-open/10">
                        <I n="check" className="text-sm" /> Мэдээ #{usedId}
                      </Link>
                    ) : (
                      <div className="ml-auto flex items-center gap-2">
                        <form action={createDraftFromWorld}>
                          {hidden}
                          <Submit className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-line2 text-ink2 hover:border-primary" pendingText="...">
                            <I n="edit_note" className="text-sm" /> Ноорог
                          </Submit>
                        </form>
                        {aiOn && (
                          <form action={createAiDraftFromWorld}>
                            {hidden}
                            <Submit className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary text-primary-ink hover:bg-primary/10" pendingText="Claude бичиж байна...">
                              <I n="auto_awesome" className="text-sm" /> AI ноорог
                            </Submit>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
