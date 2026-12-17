// collect()-ийн датаас Facebook постын бэлэн санаа үүсгэнэ — загвараар, тоо бүр DB-ээс шууд.
// Монгол нөхцөлийн дагавар нэрээс хамаардаг тул нэрэнд дагавар залгахгүй ("Ундарга баг|ийн", "99:84 харьцаатай").
import type { Row } from './fb-content';

export type PostKind = 'star' | 'thriller' | 'upset' | 'recap' | 'standings' | 'streak' | 'preview' | 'schedule' | 'leaders' | 'poll' | 'doubles' | 'facts' | 'records' | 'teambest' | 'tripledouble';

export type PostIdea = {
  id: string;
  seasonId: number;
  league: string;
  season: string;
  kind: PostKind;
  priority: number;
  title: string;
  why: string;
  visual: string;
  caption: string;
  mentions: Mention[];
  /** Постер зураг зурах бүтэцтэй өгөгдөл (src/app/api/fb-posts/image) */
  poster: Poster;
};

// ── Постерийн өгөгдөл: зураг нь зөвхөн эдгээрээс зурагдана (тоо бүр DB-ээс) ──
export type PosterTeam = { name: string; logo: string | null };
export type Poster = { headline: string; sub?: string } & (
  | { t: 'player'; big: string; bigLabel: string; name: string; photo?: string | null; team: PosterTeam; chips: [string, string][]; foot: string }
  | { t: 'game'; home: PosterTeam; away: PosterTeam; hs: number; as: number; badge?: string; quarters: string[]; foot?: string }
  | { t: 'games'; rows: { home: PosterTeam; away: PosterTeam; mid: string; when?: string }[]; table?: [string, string][] }
  | { t: 'team'; team: PosterTeam; big: string; bigLabel: string; chips: [string, string][] }
  | { t: 'versus'; home: PosterTeam; away: PosterTeam; homeRec?: string; awayRec?: string; when: string; where?: string; prev?: string }
  | { t: 'list'; rows: { rank: string; name: string; photo?: string | null; sub: string; value: string; unit?: string }[]; extra?: [string, string][] }
  | { t: 'facts'; rows: { big: string; label: string }[] }
  | { t: 'table'; rows: { rank: number; team: PosterTeam; gp: number; w: number; l: number; diff: number; streak: string | null }[] }
);

export type MentionKind = 'league' | 'team' | 'player';
export type Mention = { kind: MentionKind; id: number; name: string; url: string | null };
/** kind → ref_id → FB url (fb_links хүснэгтээс) */
export type FbLinks = Record<MentionKind, Record<number, string>>;

export const KIND_META: Record<PostKind, [label: string, icon: string]> = {
  star: ['Шилдэг тоглогч', 'star'],
  thriller: ['Ширүүн тоглолт', 'local_fire_department'],
  upset: ['Гэнэтийн ялалт', 'bolt'],
  recap: ['Тойм', 'scoreboard'],
  standings: ['Хүснэгт', 'format_list_numbered'],
  doubles: ['Double-double', 'workspace_premium'],
  streak: ['Цуврал', 'trending_up'],
  preview: ['Урьдчилгаа', 'sports'],
  schedule: ['Хуваарь', 'event'],
  leaders: ['Тэргүүлэгчид', 'leaderboard'],
  poll: ['Санал асуулга', 'how_to_vote'],
  facts: ['Сонирхолтой баримт', 'lightbulb'],
  records: ['Дээд амжилт', 'military_tech'],
  teambest: ['Багийн шилдэг', 'shield'],
  tripledouble: ['Трипл-дабл', 'stars'],
};

export type SeasonWarning = { seasonId: number; league: string; season: string; text: string };

const WEEKDAY = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
/** "2026-12-09 19:00" → "12-р сарын 9 (Лхагва) 19:00" */
export function mnDate(dt: string, withTime = true) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/.exec(dt);
  if (!m) return dt;
  const wd = WEEKDAY[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return `${+m[2]}-р сарын ${+m[3]} (${wd})${withTime && m[4] && m[4] !== '00:00' ? ` ${m[4]}` : ''}`;
}
const tag = (s: string) => '#' + s.replace(/[^\p{L}\p{N}]+/gu, '');
const tags = (s: Row, ...extra: string[]) => ['#LigMN', '#Сагсанбөмбөг', tag(s.leagueTag ?? s.league), ...extra.map(tag)].filter((v, i, a) => v.length > 1 && a.indexOf(v) === i).join(' ');
const statBits = (p: Row, withPts = true) =>
  [
    withPts ? `${p.pts} оноо` : '',
    p.reb ? `${p.reb} самбар` : '',
    p.ast ? `${p.ast} дамжуулалт` : '',
    p.stl >= 3 ? `${p.stl} таслалт` : '',
    p.blk >= 3 ? `${p.blk} хаалт` : '',
  ].filter(Boolean).join(', ');
const shotLine = (p: Row) => {
  const [fm, fa] = String(p.fg).split('/').map(Number);
  const [tm, ta] = String(p.three).split('/').map(Number);
  const out: string[] = [];
  if (fa > 0) out.push(`🔥 Талбайн шидэлт ${p.fg}`);
  if (ta > 0 && tm > 0) out.push(`🎯 3 оноо ${p.three}`);
  if (fm === 0 && fa === 0 && tm === 0 && ta === 0) return [];
  return out;
};
const rankLine = (s: Row, TM: (n: string) => string, n = 4) =>
  s.standings.slice(0, n).filter((t: Row) => t.gp > 0).map((t: Row) => `${t.rank}. ${TM(t.team)} — ${t.w}-${t.l}`).join('\n');

export function buildIdeas(data: Row, links: FbLinks = { league: {}, team: {}, player: {} }): { ideas: PostIdea[]; warnings: SeasonWarning[] } {
  const ideas: PostIdea[] = [];
  const warnings: SeasonWarning[] = [];
  const days = data.window?.past_days ?? 7;

  const perLeague = new Map<string, number>();
  for (const s of data.seasons as Row[]) perLeague.set(s.league, (perLeague.get(s.league) ?? 0) + 1);

  for (const s0 of data.seasons as Row[]) {
    // Нэг лигт олон идэвхтэй улирал (MCBA Division 1 / Women) байвал нэрэнд нь улирлыг нэмнэ
    const s = (perLeague.get(s0.league) ?? 0) > 1 ? { ...s0, league: `${s0.league} ${s0.season}`, leagueTag: s0.league } : s0;
    const base = { seasonId: s.season_id as number, league: (s0.league) as string, season: s.season as string };
    // Mention: caption бүрт entity-г нэг удаа @-тай (FB хаягтай бол), бусад удаа энгийн нэрээр
    let cur = new Map<string, Mention>();
    const M = (kind: MentionKind, id: number | undefined, name: string) => {
      if (!id) return name;
      const k = `${kind}:${id}`;
      if (cur.has(k)) return name;
      const url = links[kind][id] ?? null;
      cur.set(k, { kind, id, name, url });
      return url ? `@${name}` : name;
    };
    const LG = () => M('league', s.league_id, s0.league);
    const TM = (name: string) => M('team', s.team_ids?.[name], name);
    const PL = (p: Row) => M('player', p.player_id, p.short);
    const add = (i: Omit<PostIdea, keyof typeof base | 'id' | 'mentions'> & { key: string }) => {
      const { key, ...rest } = i;
      const order: MentionKind[] = ['league', 'team', 'player'];
      const mentions = [...cur.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
      cur = new Map();
      ideas.push({ id: `${s.season_id}-${key}`, ...base, ...rest, mentions });
    };
    const warn = (text: string) => warnings.push({ ...base, text });
    const T = (name: string): PosterTeam => ({ name, logo: s.team_logos?.[name] ?? null });
    const scores = (r: Row) => {
      const [hs, as] = String(r.score).split(':').map(Number);
      return { hs, as };
    };
    const statChips = (p: Row): [string, string][] =>
      ([[String(p.reb), 'САМБАР'], [String(p.ast), 'ДАМЖУУЛАЛТ'], [String(p.stl), 'ТАСЛАЛТ'], [String(p.blk), 'ХААЛТ']] as [string, string][])
        .filter(([v], i) => i < 2 || Number(v) >= 2)
        .concat(p.fg !== '0/0' ? [[p.fg, 'FG']] : [])
        .slice(0, 4);
    const recent: Row[] = s.recent_results;
    const upcoming: Row[] = s.upcoming;
    const highs: Row = s.season_highs;

    // ── Анхааруулга: дутуу дата ──
    const noBox = recent.filter((r) => !r.has_boxscore);
    if (noBox.length) warn(`${noBox.length} тоглолтын boxscore ороогүй тул тоглогчийн статистикийн пост гарахгүй: ${noBox.map((r) => `${r.home} ${r.score} ${r.away}`).join('; ')}`);
    const noShots = recent.filter((r) => r.has_boxscore && r.top_performers.every((p: Row) => p.fg === '0/0' && p.pts > 0));
    if (noShots.length) warn(`Шидэлтийн (FG/3PT/FT) статистик хоосон: ${noShots.map((r) => `${r.home} ${r.score} ${r.away}`).join('; ')}`);
    if (!recent.length && !upcoming.length && s.game_facts.games_remaining > 0)
      warn(`Сүүлийн ${days} хоногт тоглолт болоогүй, ойрын хугацаанд товлосон тоглолт ч алга. Үлдсэн ${s.game_facts.games_remaining} тоглолтын хуваарийг шалгаарай.`);

    // ── 1. Шилдэг тоглогч: цонхонд гарсан хамгийн өндөр оноо ──
    const perfs = recent.flatMap((r) => r.top_performers.map((p: Row) => ({ p, r })));
    const best = perfs.sort((a, b) => b.p.pts - a.p.pts)[0];
    if (best && (best.p.pts >= 25 || best.p.triple_double)) {
      const { p, r } = best;
      const seasonHigh = highs.points[0]?.in_window && highs.points[0]?.match_id === r.match_id && highs.points[0]?.value === p.pts;
      const threeHigh = highs.threes[0]?.in_window && highs.threes[0]?.match_id === r.match_id && highs.threes[0]?.value === p.tpm && p.tpm >= 4;
      const won = r.winner === p.team;
      const opp = r.home === p.team ? r.away : r.home;
      const second = perfs.find((x) => x.p.player === p.player && x.r.match_id !== r.match_id);
      add({
        key: `star-${r.match_id}`,
        kind: 'star',
        priority: seasonHigh ? 100 : p.triple_double ? 92 : p.pts >= 35 ? 85 : 70,
        title: `${p.short} — ${p.pts} оноо${p.triple_double ? ', triple-double' : ''}`,
        why: seasonHigh ? 'Энэ улирлын нэг тоглолтын хамгийн өндөр оноо — дөнгөж сая тогтоосон.' : p.triple_double ? 'Triple-double ховор тохиолддог.' : 'Долоо хоногийн хамгийн өндөр хувийн оноо.',
        visual: `Тоглогчийн (${p.short}) зураг + том "${p.pts}" тоо + статистик карт. Багийн лого, эцсийн оноо ${r.score}.`,
        poster: {
          t: 'player', headline: p.triple_double ? 'TRIPLE-DOUBLE' : seasonHigh ? 'УЛИРЛЫН ДЭЭД АМЖИЛТ' : 'ШИЛДЭГ ТОГЛОГЧ',
          sub: mnDate(r.date, false), big: String(p.pts), bigLabel: 'ОНОО', name: p.player, photo: p.photo, team: T(p.team),
          chips: [...(p.tpm >= 3 ? [[p.three, '3 ОНОО'] as [string, string]] : []), ...statChips(p)].slice(0, 4),
          foot: `${r.home} ${r.score} ${r.away}`,
        },
        caption: [
          `${p.pts} ОНОО. Нэг тоглолтод. 🤯`,
          '',
          `${LG()}, ${mnDate(r.date, false)}: ${TM(p.team)} багийн ${PL(p)} ${TM(opp)} багийн эсрэг ${p.pts} оноо авч${won ? `, багаа ${r.score} харьцаатай ялалтад хөтөллөө!` : ' гайхалтай тоглосон ч баг нь ' + r.score + ' харьцаатай ялагдлаа.'}`,
          '',
          ...shotLine(p),
          `💪 ${[statBits(p, false), p.min ? `${p.min} минут` : ''].filter(Boolean).join(', ')}`,
          ...(seasonHigh ? ['', `📈 Энэ бол энэ улирлын нэг тоглолтын хамгийн өндөр оноо${threeHigh ? `, мөн хамгийн олон 3 оноо (${p.tpm})` : ''}!`] : []),
          ...(second ? [`Дараагийн тоглолтод мөн ${second.p.pts} оноо нэмсэн.`] : []),
          '',
          'Түүнийг зогсоох баг байна уу? 👇',
          `Бүтэн статистик 👉 ${r.url}`,
          '',
          tags(s, p.team),
        ].join('\n'),
      });
    }

    // ── 2. Ширүүн тоглолт: OT эсвэл ≤3 оноо ──
    const thriller = [...recent].filter((r) => r.overtime || r.margin <= 3).sort((a, b) => Number(b.overtime) - Number(a.overtime) || a.margin - b.margin)[0];
    if (thriller) {
      const r = thriller;
      const top = r.top_performers.filter((p: Row) => p.team === r.winner)[0];
      add({
        key: `thriller-${r.match_id}`,
        kind: 'thriller',
        priority: r.overtime ? 88 : r.margin <= 1 ? 84 : 76,
        title: `${r.home} ${r.score} ${r.away}${r.overtime ? ' (OT)' : ''}`,
        why: r.overtime ? 'Нэмэлт цаг хүртэл үргэлжилсэн тоглолт.' : `Ердөө ${r.margin} онооны зөрүүтэй дууссан.`,
        visual: `Хоёр багийн лого + том оноо ${r.score}${r.overtime ? ' + "OT" тэмдэг' : ''}. Үеийн оноо байвал доор нь.`,
        poster: {
          t: 'game', headline: r.overtime ? 'НЭМЭЛТ ЦАГ!' : `${r.margin} ОНООНЫ ЗӨРҮҮ`, sub: mnDate(r.date, false),
          home: T(r.home), away: T(r.away), ...scores(r), badge: r.overtime ? 'OT' : undefined, quarters: r.quarters,
          foot: top ? `${top.short} · ${statBits(top)}` : undefined,
        },
        caption: [
          r.overtime ? 'Цаг дуусахад тэнцүү... тэгээд нэмэлт цаг! ⏱️🔥' : `${r.margin} оноо. Сүүлийн секунд хүртэл! 😱`,
          '',
          `${LG()}: ${TM(r.home)} ${r.score} ${TM(r.away)}${r.overtime ? ' (нэмэлт цаг)' : ''}`,
          `🏆 Ялагч: ${TM(r.winner)} баг`,
          ...(r.quarters.length ? ['', `📊 Үеүүд: ${r.quarters.join(' | ')}`] : []),
          ...(top ? ['', `⭐ ${PL(top)}: ${statBits(top)}`] : []),
          '',
          'Та энэ тоглолтыг үзсэн үү? Сэтгэгдлээ үлдээгээрэй 👇',
          `Бүтэн статистик 👉 ${r.url}`,
          '',
          tags(s, r.winner),
        ].join('\n'),
      });
    }

    // ── 3. Гэнэтийн ялалт: доор байрын баг дээд байрын багийг ──
    const st = (team: string) => (s.standings as Row[]).find((t) => t.team === team);
    const pct = (t?: Row) => (t && t.gp ? t.w / t.gp : 0);
    const upset = [...recent]
      .filter((r) => {
        const w = st(r.winner), l = st(r.loser);
        return r.winner_rank && r.loser_rank && r.winner_rank - r.loser_rank >= 3 && w && l && w.gp >= 4 && l.gp >= 4
          && pct(l) - pct(w) >= 0.25 && r.match_id !== thriller?.match_id;
      })
      .sort((a, b) => b.winner_rank - b.loser_rank - (a.winner_rank - a.loser_rank))[0];
    if (upset) {
      const r = upset;
      add({
        key: `upset-${r.match_id}`,
        kind: 'upset',
        priority: 74,
        title: `${r.winner} баг №${r.loser_rank} байрын ${r.loser} багийг буулгалаа`,
        why: `Хүснэгтийн №${r.winner_rank} байрын баг №${r.loser_rank} байрын багийг ялсан.`,
        visual: `Ялсан багийн лого том, "UPSET" эсвэл "ГЭНЭТИЙН ЯЛАЛТ" бичиг, оноо ${r.score}.`,
        poster: {
          t: 'game', headline: 'ГЭНЭТИЙН ЯЛАЛТ', sub: `№${r.winner_rank} байрын баг №${r.loser_rank} байрын багийг ялав`,
          home: T(r.home), away: T(r.away), ...scores(r), quarters: r.quarters,
          foot: r.top_performers[0] ? `${r.top_performers[0].short} · ${statBits(r.top_performers[0])}` : undefined,
        },
        caption: [
          'Хэн ч хүлээгээгүй ялалт! ⚡',
          '',
          `${LG()}: Хүснэгтийн №${r.winner_rank} байрт буй ${TM(r.winner)} баг (${st(r.winner)!.w}-${st(r.winner)!.l}) №${r.loser_rank} байрын ${TM(r.loser)} багийг (${st(r.loser)!.w}-${st(r.loser)!.l}) ялав.`,
          `🏀 ${TM(r.home)} ${r.score} ${TM(r.away)}`,
          ...(r.top_performers[0] ? [`⭐ ${PL(r.top_performers[0])} (${TM(r.top_performers[0].team)}): ${statBits(r.top_performers[0])}`] : []),
          '',
          'Энэ ялалт хүснэгтийг өөрчлөх үү? 🤔',
          `👉 ${r.url}`,
          '',
          tags(s, r.winner),
        ].join('\n'),
      });
    }

    // ── 4. Тойм: цонхны бүх үр дүн + хүснэгт ──
    if (recent.length >= 2) {
      add({
        key: 'recap',
        kind: 'recap',
        priority: 68 + Math.min(recent.length, 6),
        title: `${s.league}: ${recent.length} тоглолтын үр дүн`,
        why: 'Бүх үр дүнг нэг дор — фэнүүд хамгийн их хуваалцдаг төрөл.',
        visual: 'Үр дүнгийн постер: багийн лого + оноо, доор нь хүснэгтийн эхний байрууд.',
        poster: {
          t: 'games', headline: 'ҮР ДҮН', sub: 'Сүүлийн тоглолтууд',
          // Хамгийн сүүлийн тоглолт эхэнд (recent нь огноогоор өсөх дараалалтай)
          rows: [...recent].reverse().slice(0, 8).map((r) => ({ home: T(r.home), away: T(r.away), mid: r.score + (r.overtime ? ' OT' : '') })),
          table: (s.standings as Row[]).filter((t) => t.gp > 0).slice(0, 4).map((t) => [`${t.rank}. ${t.team}`, `${t.w}-${t.l}`] as [string, string]),
        },
        caption: [
          `🏀 ${LG()} — сүүлийн тоглолтуудын үр дүн`,
          '',
          ...[...recent].reverse().map((r) => `${TM(r.home)} ${r.score} ${TM(r.away)}${r.overtime ? ' (OT)' : ''}`),
          '',
          '📊 Хүснэгт:',
          rankLine(s, TM),
          '',
          `Бүтэн хүснэгт, статистик 👉 ${s.url}`,
          '',
          tags(s),
        ].join('\n'),
      });
    }

    // ── 4b. Хүснэгт: улирлын одоогийн байрлал ──
    const table = (s.standings as Row[]).filter((t) => t.gp > 0);
    if (table.length >= 3) {
      const leader = table[0];
      const standingsUrl = String(s.url).replace('?s=', '/standings?s=');
      const sign = (n: number) => `${n > 0 ? '+' : ''}${n}`;
      add({
        key: 'standings',
        kind: 'standings',
        priority: recent.length ? 62 : 40,
        title: `${s.league}: хүснэгт — ${leader.team} тэргүүлж байна`,
        why: 'Хүснэгтийн байрлал — тоглолт болсон долоо хоног бүр шинэчлэгддэг, хуваалцахад тохиромжтой.',
        visual: 'Байр, багийн лого, ялалт-ялагдал, онооны зөрүү, цуврал бүхий хүснэгт.',
        poster: {
          t: 'table', headline: 'ХҮСНЭГТ', sub: `${s.game_facts.games_played} тоглолтын дараа`,
          rows: table.map((t) => ({ rank: t.rank, team: T(t.team), gp: t.gp, w: t.w, l: t.l, diff: t.diff, streak: t.streak })),
        },
        caption: [
          `📊 ${LG()} — хүснэгт`,
          '',
          ...table.slice(0, 10).map((t) => `${t.rank}. ${TM(t.team)} — ${t.w}-${t.l} (зөрүү ${sign(t.diff)}${/^W([2-9]|\d{2})/.test(t.streak ?? '') ? `, ${t.streak.slice(1)} дараалсан ялалт` : ''})`),
          ...(table.length > 10 ? [`…болон өөр ${table.length - 10} баг`] : []),
          '',
          leader.l === 0
            ? `👑 ${leader.team} баг ялагдалгүй ${leader.w}-0 амжилттай тэргүүлж байна.`
            : `👑 ${leader.team} баг ${leader.w}-${leader.l} амжилттай тэргүүлж байна.`,
          'Таны баг хэддүгээрт явна? 👇',
          `Бүтэн хүснэгт 👉 ${standingsUrl}`,
          '',
          tags(s),
        ].join('\n'),
      });
    }

    // ── 5. Double-double-ууд ──
    const dds = recent.flatMap((r) =>
      r.double_doubles
        .filter((p: Row) => !p.triple_double || p.player !== best?.p.player)
        .map((p: Row) => ({ ...p, opp: r.home === p.team ? r.away : r.home })),
    );
    if (dds.length >= 2) {
      add({
        key: 'doubles',
        kind: 'doubles',
        priority: 58 + dds.length,
        title: `${dds.length} double-double`,
        why: 'Олон тоглогчийг нэг постод — багийн фэнүүд өөрийн тоглогчоо хуваалцана.',
        visual: 'Тоглогч бүр 2 үзүүлэлттэй (жишээ 28 оноо / 18 самбар) жагсаалт.',
        poster: {
          t: 'list', headline: 'DOUBLE-DOUBLE', sub: 'Сүүлийн тоглолтууд',
          rows: dds.slice(0, 6).map((p: Row) => ({
            rank: '', name: p.short, photo: p.photo, sub: `${p.team} · ${p.opp} багийн эсрэг`,
            value: `${p.pts}/${Math.max(p.reb, p.ast)}`, unit: p.reb >= p.ast ? 'ОНОО/САМБАР' : 'ОНОО/ДАМЖ.',
          })),
        },
        caption: [
          'Самбарын эзэд, double-double-ийн мастерууд 💪',
          '',
          `${LG()} — сүүлийн тоглолтууд:`,
          ...dds.slice(0, 6).map((p: Row) => `• ${PL(p)} (${TM(p.team)}, ${TM(p.opp)} багийн эсрэг) — ${statBits(p)}`),
          '',
          'Хэнийх нь хамгийн гайхалтай байв? 👇',
          s.url,
          '',
          tags(s),
        ].join('\n'),
      });
    }

    // ── 6. Цуврал / ялагдалгүй баг ──
    const hot = (s.standings as Row[])
      .filter((t) => t.streak && t.streak.startsWith('W') && (Number(t.streak.slice(1)) >= 4 || (t.l === 0 && t.w >= 3)))
      .sort((a, b) => Number(b.streak.slice(1)) - Number(a.streak.slice(1)))[0];
    if (hot) {
      const n = Number(hot.streak.slice(1));
      add({
        key: `streak-${hot.team}`,
        kind: 'streak',
        priority: (recent.length ? 66 : 50) + Math.min(n, 10),
        title: hot.l === 0 ? `${hot.team} — ялагдалгүй ${hot.w}-0` : `${hot.team} — дараалан ${n} ялалт`,
        why: hot.l === 0 ? 'Лигт ялагдалгүй явж буй баг.' : `${n} тоглолт дараалан ялсан.`,
        visual: `Багийн лого + "${hot.l === 0 ? `${hot.w}-0` : `${n} ДАРААЛСАН ЯЛАЛТ`}" том бичиг.`,
        poster: {
          t: 'team', headline: hot.l === 0 ? 'ЯЛАГДАЛГҮЙ' : 'ДАРААЛСАН ЯЛАЛТ', sub: `Хүснэгтийн №${hot.rank}`,
          team: T(hot.team), big: hot.l === 0 ? `${hot.w}-0` : String(n), bigLabel: hot.l === 0 ? 'ЯЛАЛТ - ЯЛАГДАЛ' : 'ДАРААЛСАН ЯЛАЛТ',
          chips: [[String(hot.ppg ?? '—'), 'АВСАН ОНОО'], [String(hot.oppg ?? '—'), 'АЛДСАН ОНОО'], [`${hot.diff > 0 ? '+' : ''}${hot.diff}`, 'ЗӨРҮҮ']],
        },
        caption: [
          hot.l === 0 ? `${hot.w}-0. Ялагдал гэж юу байдгийг мэдэхгүй байна 😤` : `${n} тоглолт дараалан ялалт! 🔥`,
          '',
          `${LG()}: ${TM(hot.team)} баг ${hot.w} ялалт, ${hot.l} ялагдалтай хүснэгтийн №${hot.rank} байрт явна.`,
          `📈 Дундаж ${hot.ppg} оноо авч, ${hot.oppg} оноо алдаж байна (зөрүү ${hot.diff > 0 ? '+' : ''}${hot.diff}).`,
          '',
          `Энэ багийг хэн зогсоох вэ? 👇`,
          s.url,
          '',
          tags(s, hot.team),
        ].join('\n'),
      });
    }

    // ── 7. Урьдчилгаа: хамгийн хүчтэй уулзалт ──
    const rankOf = (rec: string | null) => Number(/#(\d+)/.exec(rec ?? '')?.[1] ?? 99);
    const big = [...upcoming].sort((a, b) => rankOf(a.home_record) + rankOf(a.away_record) - (rankOf(b.home_record) + rankOf(b.away_record)))[0];
    if (big) {
      add({
        key: `preview-${big.match_id}`,
        kind: 'preview',
        priority: 78,
        title: `${big.home} vs ${big.away} — ${mnDate(big.date)}`,
        why: big.previous_meetings.length ? 'Өмнө нь уулзаж байсан хоёр багийн дахин тулаан.' : 'Ойрын тоглолтуудаас хүснэгтийн хамгийн дээд байрын багуудын уулзалт.',
        visual: 'Хоёр багийн лого VS, огноо, цаг, заал. Багийн рекорд доор нь.',
        poster: {
          t: 'versus', headline: 'ТОГЛОЛТЫН ӨМНӨХ', home: T(big.home), away: T(big.away),
          homeRec: big.home_record ?? undefined, awayRec: big.away_record ?? undefined,
          when: mnDate(big.date), where: big.arena ?? undefined,
          prev: big.previous_meetings.length ? `Өмнөх уулзалт: ${big.previous_meetings.at(-1).slice(11)}` : undefined,
        },
        caption: [
          `🆚 ${TM(big.home)} vs ${TM(big.away)}`,
          `📅 ${mnDate(big.date)}${big.arena ? `\n📍 ${big.arena}` : ''}`,
          '',
          ...(big.home_record ? [`${TM(big.home)}: ${big.home_record}`] : []),
          ...(big.away_record ? [`${TM(big.away)}: ${big.away_record}`] : []),
          ...(big.previous_meetings.length ? ['', '🔁 Энэ улирлын өмнөх уулзалт:', ...big.previous_meetings] : []),
          '',
          'Хэн ялах вэ? Сэтгэгдэлд таамаглалаа бичээрэй 👇',
          big.url,
          '',
          tags(s, big.home, big.away),
        ].join('\n'),
      });
    }

    // ── 8. Хуваарь ──
    if (upcoming.length >= 2) {
      add({
        key: 'schedule',
        kind: 'schedule',
        priority: 72,
        title: `${s.league}: ойрын ${upcoming.length} тоглолт`,
        why: 'Хуваарийн пост фэнүүдийг заалд, шууд дамжуулалтад татна.',
        visual: 'Хуваарийн постер: лого + огноо + цаг.',
        poster: {
          t: 'games', headline: 'ТОГЛОЛТЫН ХУВААРЬ', sub: 'Ойрын тоглолтууд',
          rows: upcoming.slice(0, 8).map((m) => ({ home: T(m.home), away: T(m.away), mid: 'VS', when: mnDate(m.date) })),
        },
        caption: [
          `📅 ${LG()} — ойрын тоглолтууд`,
          '',
          ...upcoming.map((m) => `${mnDate(m.date)} — ${TM(m.home)} vs ${TM(m.away)}${m.arena ? ` (${m.arena})` : ''}`),
          '',
          'Аль тоглолтыг хамгийн их хүлээж байна? 👇',
          s.url,
          '',
          tags(s),
        ].join('\n'),
      });
    }

    // ── 9. Тэргүүлэгчид (байнгын контент) ──
    const L: Row = s.leaders;
    if (L.points.length >= 3) {
      const t3 = (L.threes_made_total as Row[])[0];
      add({
        key: 'leaders',
        kind: 'leaders',
        priority: recent.length ? 45 : 35,
        title: `${s.league}: улирлын тэргүүлэгчид`,
        why: 'Шинэ тоглолт байхгүй үед ч нийтэлж болох байнгын контент.',
        visual: 'Тэргүүлэгч 3 тоглогч + дундаж оноо (Top 3 карт).',
        poster: {
          t: 'list', headline: 'МЭРГЭН ШИДЭГЧИД', sub: 'Улирлын дундаж оноо',
          rows: (L.points as Row[]).slice(0, 5).map((p, i) => ({ rank: String(i + 1), name: p.short, photo: p.photo, sub: `${p.team} · ${p.gp} тоглолт`, value: String(p.avg), unit: 'ОНОО' })),
          extra: [
            ...(L.rebounds[0] ? [[`${L.rebounds[0].avg}`, `САМБАР · ${L.rebounds[0].short}`] as [string, string]] : []),
            ...(L.assists[0] ? [[`${L.assists[0].avg}`, `ДАМЖУУЛАЛТ · ${L.assists[0].short}`] as [string, string]] : []),
            ...(t3?.made ? [[`${t3.made}`, `3 ОНОО · ${t3.short}`] as [string, string]] : []),
          ],
        },
        caption: [
          `👑 ${LG()} — улирлын шилдэг мэргэн шидэгчид`,
          '',
          ...(L.points as Row[]).slice(0, 3).map((p, i) => `${['🥇', '🥈', '🥉'][i]} ${PL(p)} (${TM(p.team)}) — дунджаар ${p.avg} оноо`),
          ...(L.rebounds[0] ? [`\n💪 Самбар: ${PL(L.rebounds[0])} — ${L.rebounds[0].avg}`] : []),
          ...(L.assists[0] ? [`🤝 Дамжуулалт: ${PL(L.assists[0])} — ${L.assists[0].avg}`] : []),
          ...(t3?.made ? [`🎯 3 оноо: ${PL(t3)} — нийт ${t3.made}${t3.pct != null ? ` (${t3.pct}%)` : ''}`] : []),
          '',
          '(Дунджийг boxscore орсон тоглолтуудаар тооцов.)',
          `Бүтэн статистик 👉 ${s.url}`,
          '',
          tags(s),
        ].join('\n'),
      });
    }

    // ── 9b. Улирлын дата (src/lib/season-insights.ts): сонирхолтой баримт, дээд амжилт, багийн шилдэг ──
    const ins: Row | null = s.insights ?? null;
    const statsUrl = String(s.url).replace('?s=', '/stats?s=');
    // Баримтын текстэд байгаа нэрийг mention болгоно (нэг удаа)
    const withWho = (f: Row) => {
      let txt: string = f.text;
      for (const w of (f.who ?? []) as Row[]) {
        const m = w.kind === 'team' ? TM(w.name) : PL({ player_id: w.id, short: w.name });
        if (m !== w.name) txt = txt.replace(w.name, m);
      }
      return txt;
    };
    const fs = ((ins?.facts ?? []) as Row[]).filter((f) => f.big);
    if (fs.length >= 3) {
      const pick = fs.slice(0, 5);
      add({
        key: 'facts',
        kind: 'facts',
        priority: 48,
        title: `${s.league}: улирлын сонирхолтой ${pick.length} баримт`,
        why: 'Улирлын бүх тоглолтын датанаас гаргасан баримтууд. Шинэ тоглолт байхгүй үед ч нийтэлж болно.',
        visual: 'Том тоо + богино тайлбартай жагсаалт.',
        poster: { t: 'facts', headline: 'ТА МЭДЭХ ҮҮ?', sub: `${ins!.overview.played} тоглолтын дата`, rows: pick.map((f) => ({ big: String(f.big), label: String(f.label) })) },
        caption: [
          `🤓 Та мэдэх үү? ${LG()} — улирлын сонирхолтой ${pick.length} баримт`,
          '',
          ...pick.map((f, i) => `${['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'][i]} ${withWho(f)}`),
          '',
          'Аль нь таныг хамгийн их гайхшруулав? 👇',
          `Улирлын статистик 👉 ${statsUrl}`,
          '',
          tags(s, 'Статистик'),
        ].join('\n'),
      });
    }

    const recs = ((ins?.highs ?? []) as Row[])
      .filter((h) => ['Оноо', 'Самбар', 'Дамжуулалт', '3 оноо', 'Таслалт', 'Хаалт'].includes(h.label) && h.rows[0]?.value > 0)
      .map((h) => ({ label: h.label as string, r: h.rows[0] as Row }));
    if (recs.length >= 3) {
      const UNIT: Record<string, string> = { Оноо: 'ОНОО', Самбар: 'САМБАР', Дамжуулалт: 'ДАМЖ.', '3 оноо': '3 ОНОО', Таслалт: 'ТАСЛАЛТ', Хаалт: 'ХААЛТ' };
      const EMO: Record<string, string> = { Оноо: '🔥', Самбар: '💪', Дамжуулалт: '🤝', '3 оноо': '🎯', Таслалт: '🖐', Хаалт: '🚫' };
      add({
        key: 'records',
        kind: 'records',
        priority: 46,
        title: `${s.league}: улирлын нэг тоглолтын дээд амжилтууд`,
        why: 'Улирлын хамгийн гайхалтай хувь хүний тоглолтууд нэг дор.',
        visual: 'Ангилал бүрийн дээд амжилт, тоглогч, тоглолтын огноо.',
        poster: {
          t: 'list', headline: 'ДЭЭД АМЖИЛТ', sub: 'Нэг тоглолтод',
          rows: recs.map(({ label, r }) => ({ rank: '', name: r.player.name, photo: r.player.photo, sub: `${r.player.team.name} · ${mnDate(r.game.date, false)}`, value: String(r.value), unit: UNIT[label] })),
        },
        caption: [
          `🏆 ${LG()} — улирлын нэг тоглолтын дээд амжилтууд`,
          '',
          ...recs.map(({ label, r }) => `${EMO[label]} ${label}: ${r.value} — ${PL({ player_id: r.player.id, short: r.player.name })} (${TM(r.player.team.name)}), ${mnDate(r.game.date, false)}`),
          '',
          'Энэ амжилтуудыг хэн эвдэх бол? 👇',
          `Улирлын статистик 👉 ${statsUrl}`,
          '',
          tags(s, 'ДээдАмжилт'),
        ].join('\n'),
      });
    }

    const ts = ((ins?.teamStats ?? []) as Row[]).filter((t) => t.gp > 0);
    if (ts.length >= 3) {
      const top = (key: string, low = false) =>
        [...ts].filter((t) => t[key] != null).sort((a, b) => (low ? a[key] - b[key] : b[key] - a[key]))[0];
      const cats = [
        { k: 'ppg', name: 'ДОВТОЛГОО', cap: 'Довтолгоо', unit: 'ОНОО', d: 'нэг тоглолтод авдаг оноо' },
        { k: 'oppg', low: true, name: 'ХАМГААЛАЛТ', cap: 'Хамгаалалт', unit: 'АЛДДАГ', d: 'нэг тоглолтод алддаг оноо' },
        { k: 'reb', name: 'САМБАР', cap: 'Самбар', unit: 'САМБАР', d: 'нэг тоглолтын самбар' },
        { k: 'ast', name: 'ДАМЖУУЛАЛТ', cap: 'Дамжуулалт', unit: 'ДАМЖ.', d: 'нэг тоглолтын оновчтой дамжуулалт' },
        { k: 'fg', name: 'ШИДЭЛТ', cap: 'Шидэлтийн хувь', unit: 'FG%', d: 'талбайн шидэлтийн хувь' },
        { k: 'tpmPg', name: '3 ОНОО', cap: '3 оноо', unit: '3PM', d: 'нэг тоглолтод оносон 3 оноо' },
      ].map((c) => ({ ...c, t: top(c.k, c.low) })).filter((c) => c.t);
      if (cats.length >= 3)
        add({
          key: 'teambest',
          kind: 'teambest',
          priority: 44,
          title: `${s.league}: аль баг юугаараа шилдэг вэ?`,
          why: 'Баг бүрийн хүч чадлыг харьцуулсан контент. Фенүүд багаа өмгөөлж сэтгэгдэл бичдэг.',
          visual: 'Ангилал бүрийн шилдэг баг, дундаж үзүүлэлт.',
          poster: {
            t: 'list', headline: 'БАГИЙН ШИЛДЭГ', sub: 'Улирлын дундаж',
            rows: cats.map((c) => ({ rank: '', name: c.t!.team.name, sub: `${c.name} · ${c.d}`, value: String(c.t![c.k]), unit: c.unit })),
          },
          caption: [
            `📈 ${LG()} — аль баг юугаараа шилдэг вэ?`,
            '',
            ...cats.map((c) => `• ${c.cap}: ${TM(c.t!.team.name)} — ${c.t![c.k]}${c.k === 'fg' ? '%' : ''} (${c.d})`),
            '',
            'Таны баг аль ангилалд тэргүүлэх ёстой вэ? 👇',
            `Улирлын статистик 👉 ${statsUrl}`,
            '',
            tags(s, 'Статистик'),
          ].join('\n'),
        });
    }

    // Улирлын бүх трипл-дабл (10+ дор хаяж 3 ангилалд)
    const tds = (ins?.tripleDoubles ?? []) as Row[];
    if (tds.length) {
      const CAT: [string, string, string][] = [['pts', 'оноо', 'ОНОО'], ['reb', 'самбар', 'САМБАР'], ['ast', 'дамжуулалт', 'ДАМЖ'], ['stl', 'таслалт', 'ТАСЛ'], ['blk', 'хаалт', 'ХААЛТ']];
      const tens = (t: Row) => CAT.filter(([k]) => t[k] >= 10);
      const full = (t: Row) => CAT.filter(([k], i) => i < 3 || t[k] > 0).map(([k, l]) => `${t[k]} ${l}`).join(', ');
      const vs = (t: Row) => {
        const g = t.game, home = g.home.stid === t.player.team.stid;
        const [mine, opp] = home ? [g.hs, g.as] : [g.as, g.hs];
        return { opp: (home ? g.away : g.home).name as string, score: `${mine}:${opp}`, won: mine > opp };
      };
      const one = tds.length === 1 ? tds[0] : null;
      const last = tds[tds.length - 1];
      add({
        key: 'tripledouble',
        kind: 'tripledouble',
        priority: 52,
        title: one ? `${s.league}: ${one.player.name} трипл-дабл хийсэн` : `${s.league}: улирлын ${tds.length} трипл-дабл`,
        why: 'Сагсан бөмбөгт ховор тохиолддог амжилт. Тоглогчийг нь mention хийвэл хуваалцагдах магадлал өндөр.',
        visual: one ? 'Тоглогчийн том оноо + самбар, дамжуулалтын чипүүд.' : 'Трипл-дабл бүр: тоглогч, баг, огноо, 10+ үзүүлэлтүүд.',
        poster: one
          ? {
              t: 'player', headline: 'TRIPLE-DOUBLE', sub: mnDate(one.game.date, false),
              big: String(one.pts), bigLabel: 'ОНОО', name: one.player.name, photo: one.player.photo, team: { name: one.player.team.name, logo: one.player.team.logo },
              chips: CAT.slice(1).filter(([k]) => one[k] > 0).slice(0, 4).map(([k, , u]) => [String(one[k]), u] as [string, string]),
              foot: `${vs(one).opp} багийн эсрэг · ${vs(one).score} ${vs(one).won ? 'ялалт' : 'ялагдал'}`,
            }
          : {
              t: 'list', headline: 'TRIPLE-DOUBLE', sub: `Улирлын ${tds.length} трипл-дабл`,
              rows: tds.slice(0, 6).map((t) => ({ rank: '', name: t.player.name, photo: t.player.photo, sub: `${t.player.team.name} · ${mnDate(t.game.date, false)}`, value: tens(t).map(([k]) => t[k]).join('/'), unit: tens(t).map(([, , u]) => u).join(' · ') })),
            },
        caption: [
          one
            ? `🔥 TRIPLE-DOUBLE! ${PL({ player_id: one.player.id, short: one.player.name })} (${TM(one.player.team.name)}) ${LG()}-д трипл-дабл хийлээ`
            : `🔥 ${LG()} — улирлын ${tds.length} трипл-дабл`,
          '',
          ...tds.map((t, i) => {
            const v = vs(t);
            const who = one ? '' : `${tds.length > 1 ? `${i + 1}. ` : ''}${PL({ player_id: t.player.id, short: t.player.name })} (${TM(t.player.team.name)}) — `;
            return `${who}${full(t)} · ${mnDate(t.game.date, false)}, ${v.opp} багийн эсрэг ${v.score} ${v.won ? 'ялалт' : 'ялагдал'}`;
          }),
          '',
          tds.length > 1 ? `Хамгийн сүүлийнх нь ${last.player.name} 👏 Дараагийнх нь хэн байх бол? 👇` : 'Ийм тоглолтыг хэр олон удаа харсан бэ? 👇',
          `Улирлын статистик 👉 ${statsUrl}`,
          '',
          tags(s, 'TripleDouble'),
        ].join('\n'),
      });
    }

    // ── 10. MVP санал асуулга ──
    if (L.points.length >= 4 && s.game_facts.games_played >= 6) {
      const c = (L.points as Row[]).slice(0, 4);
      const emo = ['👍', '❤️', '😮', '🥰'];
      add({
        key: 'poll',
        kind: 'poll',
        priority: recent.length ? 42 : 32,
        title: `${s.league}: улирлын MVP хэн бэ?`,
        why: 'Реакшнээр санал өгөх пост — хамгийн их оролцоо татдаг.',
        visual: '4 нэр дэвшигч, тус бүрт реакшн.',
        poster: {
          t: 'list', headline: 'MVP ХЭН БЭ?', sub: 'Реакшнээр саналаа өгөөрэй',
          rows: c.map((p, i) => ({ rank: ['LIKE', 'LOVE', 'WOW', 'CARE'][i], name: p.short, photo: p.photo, sub: p.team, value: String(p.avg), unit: 'ОНОО' })),
        },
        caption: [
          `🗳️ ${LG()} — одоогоор улирлын MVP хэн бэ?`,
          '',
          ...c.map((p, i) => `${emo[i]} ${PL(p)} (${TM(p.team)}) — ${p.avg} оноо, ${L.rebounds.find((r: Row) => r.player === p.player)?.avg ?? '—'} самбар`),
          '',
          'Реакшнээр саналаа өгөөрэй! Таны сонголтыг сэтгэгдэлд тайлбарлаарай 👇',
          '',
          tags(s),
        ].join('\n').replace(/, — самбар/g, ''),
      });
    }
  }

  ideas.sort((a, b) => b.priority - a.priority);
  return { ideas, warnings };
}
