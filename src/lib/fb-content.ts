// Facebook постын "контентийн бриф" — DB-ээс зөвхөн уншина. Admin хуудас (src/app/admin/fb-posts) болон
// scripts/fb-content-data.ts хоёулаа ашиглана. SQL нь `?` placeholder (src/lib/sql-params.ts).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { seasonInsights } from './season-insights';

export type Row = Record<string, any>;

const name = (r: Row) => `${r.last_name?.[0] ? r.last_name[0] + '.' : ''}${r.first_name}`.trim();

/** SITE_URL нь localhost бол постод тавих линк ажиллахгүй — production домэйн ашиглана */
export function publicSite(url = process.env.SITE_URL): string {
  const u = (url ?? '').replace(/\/$/, '');
  return !u || /localhost|127\.0\.0\.1/.test(u) ? 'https://www.lig.mn' : u;
}

export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>;

/** Бүх уншилтыг энд хийнэ — `q` нь READ ONLY transaction доторх query функц. */
export async function collect(q: Query, opts: { days?: number; ahead?: number; season?: string | number; leagueId?: number | null; site?: string } = {}) {
  const DAYS = opts.days ?? 7, AHEAD = opts.ahead ?? 7, SEASON = opts.season, SITE = publicSite(opts.site);
  const [{ today }] = await q(`SELECT to_char(public.app_now(), 'YYYY-MM-DD HH24:MI') AS today`);

  const seasons = await q(
    `SELECT s.id, s.name, s.status, s.start_date, s.end_date, s.league_id, l.name AS league, l.slug
       FROM seasons s JOIN leagues l ON l.id = s.league_id
      WHERE ${SEASON ? 's.id = ?' : "s.status = 'active'"} ${opts.leagueId != null ? 'AND s.league_id = ?' : ''}
      ORDER BY l.tier, l.name, s.id`,
    [...(SEASON ? [Number(SEASON)] : []), ...(opts.leagueId != null ? [opts.leagueId] : [])],
  );

  const out: Row = {
    generated_at_ulaanbaatar: today,
    window: { past_days: DAYS, ahead_days: AHEAD },
    site: SITE,
    note: 'Бүх тоо DB-ээс шууд. Огноо/цаг нь Улаанбаатарын цаг. Пост бичихдээ зөвхөн энэ датаг ашигла.',
    seasons: [] as Row[],
  };

  for (const s of seasons) {
    const sid = s.id;
    const lgUrl = `${SITE}/league/${encodeURIComponent(s.slug)}?s=${sid}`;

    // Бүх тоглолт (дуусаагүй нь ч мөн) — багийн нэр, OT эсэх
    const matches = await q(
      `SELECT m.id, to_char(m.match_datetime,'YYYY-MM-DD HH24:MI') AS dt, m.status, COALESCE(m.stage,'regular') AS stage,
              m.arena_name, m.home_score, m.away_score, m.home_season_team_id AS hid, m.away_season_team_id AS aid,
              ht.name AS home, at.name AS away, ht.id AS home_tid, at.id AS away_tid, ht.logo_path AS home_logo, at.logo_path AS away_logo,
              EXISTS (SELECT 1 FROM match_status ms WHERE ms.match_id = m.id AND ms.period = 'OT') AS overtime,
              m.match_datetime >= public.app_now() - make_interval(days => ?) AND m.match_datetime <= public.app_now() AS recent,
              m.match_datetime > public.app_now() - interval '3 hours' AND m.match_datetime <= public.app_now() + make_interval(days => ?) AS upcoming
         FROM matches m
         JOIN season_teams hs ON hs.id = m.home_season_team_id JOIN teams ht ON ht.id = hs.team_id
         JOIN season_teams aws ON aws.id = m.away_season_team_id JOIN teams at ON at.id = aws.team_id
        WHERE m.season_id = ? AND m.status <> 'cancelled'
        ORDER BY m.match_datetime NULLS LAST, m.id`,
      [DAYS, AHEAD, sid],
    );
    const finished = matches.filter((m) => m.status === 'finished');

    // Үеийн оноо
    const periods = await q(
      `SELECT ms.match_id, ms.period, ms.home_score, ms.away_score FROM match_status ms
         JOIN matches m ON m.id = ms.match_id WHERE m.season_id = ? ORDER BY ms.match_id, ms.id`,
      [sid],
    );

    // Тоглогчийн тоглолт бүрийн статистик
    const lines = await q(
      `SELECT mps.match_id, mps.player_id, p.first_name, p.last_name, NULLIF(p.photo_path,'') AS photo, t.name AS team,
              mps.points, mps.reb_total, mps.assists, mps.steals, mps.blocks, mps.turnovers,
              mps.three_made, mps.three_attempts, mps.fg_made, mps.fg_attempts, mps.ft_made, mps.ft_attempts,
              mps.minutes, mps.plus_minus, COALESCE(m.stage,'regular') AS stage
         FROM match_player_stats mps
         JOIN matches m ON m.id = mps.match_id AND m.status = 'finished'
         JOIN players p ON p.id = mps.player_id
         JOIN teams t ON t.id = mps.team_id
        WHERE m.season_id = ? AND (COALESCE(mps.minutes,0) > 0 OR COALESCE(mps.seconds,0) > 0 OR mps.points > 0)`,
      [sid],
    );
    const statLine = (l: Row) => {
      const dd = [l.points, l.reb_total, l.assists, l.steals, l.blocks].filter((v) => v >= 10).length;
      return {
        player_id: l.player_id, player: `${l.last_name} ${l.first_name}`.trim(), short: name(l), photo: l.photo, team: l.team,
        pts: l.points, reb: l.reb_total, ast: l.assists, stl: l.steals, blk: l.blocks,
        tpm: l.three_made, fg: `${l.fg_made}/${l.fg_attempts}`, three: `${l.three_made}/${l.three_attempts}`, ft: `${l.ft_made}/${l.ft_attempts}`,
        min: l.minutes, ...(dd >= 3 ? { triple_double: true } : dd === 2 ? { double_double: true } : {}),
      };
    };

    // Хүснэгт + цуврал (зөвхөн энгийн шат)
    const teams = new Map<number, Row>();
    for (const m of matches) {
      for (const [id, nm] of [[m.hid, m.home], [m.aid, m.away]] as const)
        if (!teams.has(id)) teams.set(id, { stid: id, team: nm, w: 0, l: 0, pf: 0, pa: 0, results: [] as string[] });
    }
    for (const m of finished.filter((m) => m.stage !== 'playoff')) {
      const h = teams.get(m.hid)!, a = teams.get(m.aid)!;
      const hw = m.home_score > m.away_score;
      h.pf += m.home_score; h.pa += m.away_score; a.pf += m.away_score; a.pa += m.home_score;
      (hw ? h : a).w++; (hw ? a : h).l++;
      h.results.push(hw ? 'W' : 'L'); a.results.push(hw ? 'L' : 'W');
    }
    const pct = (t: { w: number; l: number }) => (t.w + t.l ? t.w / (t.w + t.l) : 0);
    const standings = [...teams.values()]
      .map((t) => {
        const last = t.results.at(-1);
        let streak = 0;
        for (let i = t.results.length - 1; i >= 0 && t.results[i] === last; i--) streak++;
        return {
          team: t.team, gp: t.w + t.l, w: t.w, l: t.l, pf: t.pf, pa: t.pa, diff: t.pf - t.pa,
          ppg: t.w + t.l ? +(t.pf / (t.w + t.l)).toFixed(1) : null, oppg: t.w + t.l ? +(t.pa / (t.w + t.l)).toFixed(1) : null,
          streak: last ? `${last}${streak}` : null, last5: t.results.slice(-5).join(''),
          stid: t.stid,
        };
      })
      // Тоглосон тоо ялгаатай байж болох тул ялалтын хувиар эрэмбэлнэ
      .sort((a, b) => pct(b) - pct(a) || b.w - a.w || b.diff - a.diff || b.pf - a.pf)
      .map((t, i) => ({ rank: i + 1, ...t }));
    const rec = (stid: number) => standings.find((t) => t.stid === stid);

    // Сүүлийн үр дүн
    const recent_results = finished.filter((m) => m.recent).map((m) => {
      const ml = lines.filter((l) => l.match_id === m.id).sort((a, b) => b.points - a.points);
      const hw = m.home_score > m.away_score;
      const winner = hw ? m.home : m.away;
      return {
        match_id: m.id, url: `${SITE}/match/${m.id}`, date: m.dt, stage: m.stage, arena: m.arena_name,
        home: m.home, away: m.away, score: `${m.home_score}:${m.away_score}`, winner, loser: hw ? m.away : m.home,
        winner_rank: rec(hw ? m.hid : m.aid)?.rank ?? null, loser_rank: rec(hw ? m.aid : m.hid)?.rank ?? null,
        margin: Math.abs(m.home_score - m.away_score), total_points: m.home_score + m.away_score, overtime: m.overtime,
        quarters: periods.filter((p) => p.match_id === m.id).map((p) => `${p.period} ${p.home_score}:${p.away_score}`),
        top_performers: ml.slice(0, 4).map(statLine),
        double_doubles: ml.map(statLine).filter((x: Row) => x.double_double || x.triple_double),
        has_boxscore: ml.length > 0,
      };
    });

    // Удахгүй болох тоглолт + энэ улирлын өмнөх уулзалт
    const upcoming = matches.filter((m) => m.upcoming && m.status !== 'finished').map((m) => ({
      match_id: m.id, url: `${SITE}/match/${m.id}`, date: m.dt, stage: m.stage, arena: m.arena_name, status: m.status,
      home: m.home, away: m.away,
      home_record: rec(m.hid) && `${rec(m.hid)!.w}-${rec(m.hid)!.l} (#${rec(m.hid)!.rank}, ${rec(m.hid)!.streak ?? '-'})`,
      away_record: rec(m.aid) && `${rec(m.aid)!.w}-${rec(m.aid)!.l} (#${rec(m.aid)!.rank}, ${rec(m.aid)!.streak ?? '-'})`,
      previous_meetings: finished
        .filter((f) => (f.hid === m.hid && f.aid === m.aid) || (f.hid === m.aid && f.aid === m.hid))
        .map((f) => `${f.dt.slice(0, 10)} ${f.home} ${f.home_score}:${f.away_score} ${f.away}`),
    }));

    // Улирлын тэргүүлэгчид (дундаж, энгийн шат, ≥ багийн тоглолтын 1/3)
    const regLines = lines.filter((l) => l.stage !== 'playoff');
    const byPlayer = new Map<number, Row>();
    for (const l of regLines) {
      const p = byPlayer.get(l.player_id) ?? { player_id: l.player_id, player: `${l.last_name} ${l.first_name}`.trim(), short: name(l), photo: l.photo, team: l.team, gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tpm: 0, tpa: 0, fgm: 0, fga: 0 };
      p.gp++; p.pts += l.points; p.reb += l.reb_total; p.ast += l.assists; p.stl += l.steals; p.blk += l.blocks;
      p.tpm += l.three_made; p.tpa += l.three_attempts; p.fgm += l.fg_made; p.fga += l.fg_attempts; p.team = l.team;
      byPlayer.set(l.player_id, p);
    }
    const maxGp = Math.max(0, ...[...byPlayer.values()].map((p) => p.gp));
    const qualified = [...byPlayer.values()].filter((p) => p.gp >= Math.max(1, Math.ceil(maxGp / 3)));
    const top = (key: string, n = 5) =>
      [...qualified].sort((a, b) => b[key] / b.gp - a[key] / a.gp).slice(0, n)
        .map((p) => ({ player_id: p.player_id, player: p.player, short: p.short, photo: p.photo, team: p.team, gp: p.gp, avg: +(p[key] / p.gp).toFixed(1), total: p[key] }));
    const leaders = {
      min_games_to_qualify: Math.max(1, Math.ceil(maxGp / 3)),
      points: top('pts'), rebounds: top('reb'), assists: top('ast'), steals: top('stl'), blocks: top('blk'),
      threes_made_total: [...byPlayer.values()].sort((a, b) => b.tpm - a.tpm).slice(0, 5)
        .map((p) => ({ player_id: p.player_id, player: p.player, short: p.short, photo: p.photo, team: p.team, made: p.tpm, attempts: p.tpa, pct: p.tpa ? +((100 * p.tpm) / p.tpa).toFixed(1) : null })),
    };

    // Улирлын нэг тоглолтын дээд амжилт (энэ цонхонд гарсан эсэхийг тэмдэглэнэ)
    const recentIds = new Set(recent_results.map((r) => r.match_id));
    const high = (key: string) =>
      [...lines].sort((a, b) => b[key] - a[key]).slice(0, 5).map((l) => {
        const m = matches.find((x) => x.id === l.match_id)!;
        return { value: l[key], player_id: l.player_id, player: `${l.last_name} ${l.first_name}`.trim(), short: name(l), photo: l.photo, team: l.team, match_id: m.id, url: `${SITE}/match/${m.id}`, match: `${m.home} ${m.home_score}:${m.away_score} ${m.away}`, date: m.dt.slice(0, 10), in_window: recentIds.has(l.match_id) };
      });
    const season_highs = { points: high('points'), rebounds: high('reb_total'), assists: high('assists'), threes: high('three_made'), steals: high('steals'), blocks: high('blocks') };

    // Тоглолтын түвшний сонирхолтой баримт
    const gm = finished.map((m) => ({ match: `${m.home} ${m.home_score}:${m.away_score} ${m.away}`, date: m.dt.slice(0, 10), margin: Math.abs(m.home_score - m.away_score), total: m.home_score + m.away_score, overtime: m.overtime, in_window: !!m.recent }));
    const game_facts = {
      closest: [...gm].sort((a, b) => a.margin - b.margin).slice(0, 3),
      biggest_wins: [...gm].sort((a, b) => b.margin - a.margin).slice(0, 3),
      highest_scoring: [...gm].sort((a, b) => b.total - a.total).slice(0, 3),
      overtime_games: gm.filter((g) => g.overtime),
      games_played: finished.length, playoff_games_played: finished.filter((m) => m.stage === 'playoff').length,
      games_unscheduled_or_future: matches.filter((m) => m.status !== 'finished' && !m.upcoming).length, games_remaining: matches.filter((m) => m.status !== 'finished').length,
    };

    // Давхардуулахгүйн тулд сүүлийн мэдээний гарчиг
    const recent_news = await q(
      `SELECT title, category, to_char(published_at,'YYYY-MM-DD') AS date FROM news
        WHERE season_id = ? AND status = 'published' ORDER BY published_at DESC NULLS LAST LIMIT 8`,
      [sid],
    ).catch(() => [] as Row[]);

    // Улирлын дата (баримт, дээд амжилт, багийн шилдэг) — алдаа гарвал бусад постыг саатуулахгүй
    const insights = await seasonInsights(q, sid).catch(() => null);

    out.seasons.push({
      insights,
      season_id: sid, league_id: s.league_id,
      team_ids: Object.fromEntries(matches.flatMap((m) => [[m.home, m.home_tid], [m.away, m.away_tid]])),
      team_logos: Object.fromEntries(matches.flatMap((m) => [[m.home, m.home_logo], [m.away, m.away_logo]])), league: s.league, season: s.name, status: s.status, url: lgUrl,
      standings: standings.map(({ stid, ...t }) => t), recent_results, upcoming, leaders, season_highs, game_facts, recent_news,
    });
  }
  return { today: String(today), out };
}

