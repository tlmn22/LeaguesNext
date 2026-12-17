// Нэг улирлын "сонирхолтой дата" — /admin/season-insights хуудсанд. DB-ээс зөвхөн уншина.
// SQL нь `?` placeholder (src/lib/db.ts). Плэйофф тоглолт хүснэгтэд орохгүй, бусад бүх статистикт орно.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
export type Q = (sql: string, params?: unknown[]) => Promise<Row[]>;

export type TeamRef = { stid: number; name: string; logo: string | null };
export type PlayerRef = { id: number; name: string; photo: string | null; team: TeamRef };
export type GameRef = { id: number; date: string; home: TeamRef; away: TeamRef; hs: number; as: number; stage: string; ot: boolean };

const pct = (m: number, a: number) => (a ? (100 * m) / a : null);
const r1 = (v: number | null) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const pir = (l: Row) =>
  l.points + l.reb_total + l.assists + l.steals + l.blocks - (l.fg_attempts - l.fg_made) - (l.ft_attempts - l.ft_made) - l.turnovers;

export async function seasonInsights(q: Q, seasonId: number) {
  const [season] = await q(
    `SELECT s.id, s.name, s.status, s.league_id, l.name AS league, l.slug,
            to_char(s.start_date,'YYYY-MM-DD') AS start_date, to_char(s.end_date,'YYYY-MM-DD') AS end_date
       FROM seasons s JOIN leagues l ON l.id = s.league_id WHERE s.id = ?`,
    [seasonId],
  );
  if (!season) return null;

  const teamRows = await q(
    `SELECT st.id AS stid, st.team_id, t.name, t.logo_path FROM season_teams st JOIN teams t ON t.id = st.team_id
      WHERE st.season_id = ? ORDER BY t.name`,
    [seasonId],
  );
  const teams = new Map<number, TeamRef>(teamRows.map((t) => [t.stid, { stid: t.stid, name: t.name, logo: t.logo_path }]));
  const byTeamId = new Map<number, TeamRef>(teamRows.map((t) => [t.team_id, teams.get(t.stid)!]));

  const matches = await q(
    `SELECT m.id, to_char(m.match_datetime,'YYYY-MM-DD') AS date, m.status, COALESCE(m.stage,'regular') AS stage,
            m.home_score, m.away_score, m.home_season_team_id AS hid, m.away_season_team_id AS aid,
            EXISTS (SELECT 1 FROM match_status ms WHERE ms.match_id = m.id AND ms.period = 'OT') AS ot
       FROM matches m WHERE m.season_id = ? AND m.status <> 'cancelled' ORDER BY m.match_datetime NULLS LAST, m.id`,
    [seasonId],
  );
  const finished = matches.filter((m) => m.status === 'finished' && teams.has(m.hid) && teams.has(m.aid));
  const game = (m: Row): GameRef => ({
    id: m.id, date: m.date ?? '', home: teams.get(m.hid)!, away: teams.get(m.aid)!, hs: m.home_score, as: m.away_score, stage: m.stage, ot: !!m.ot,
  });
  const games = finished.map(game);
  const gameById = new Map(games.map((g) => [g.id, g]));

  const periods = await q(
    `SELECT ms.match_id, ms.period, ms.home_score, ms.away_score FROM match_status ms
       JOIN matches m ON m.id = ms.match_id WHERE m.season_id = ? AND m.status = 'finished' ORDER BY ms.match_id, ms.id`,
    [seasonId],
  );

  const lines = (
    await q(
      `SELECT mps.match_id, mps.player_id, mps.team_id, p.first_name, p.last_name, p.photo_path,
              mps.points, mps.reb_total, mps.reb_off, mps.reb_def, mps.assists, mps.steals, mps.blocks, mps.turnovers,
              mps.fg_made, mps.fg_attempts, mps.three_made, mps.three_attempts, mps.ft_made, mps.ft_attempts,
              COALESCE(mps.minutes,0) AS minutes
         FROM match_player_stats mps
         JOIN matches m ON m.id = mps.match_id AND m.status = 'finished'
         JOIN players p ON p.id = mps.player_id
        WHERE m.season_id = ? AND (COALESCE(mps.minutes,0) > 0 OR COALESCE(mps.seconds,0) > 0 OR mps.points > 0
              OR mps.fg_attempts > 0 OR mps.reb_total > 0 OR mps.assists > 0)`,
      [seasonId],
    )
  ).filter((l) => byTeamId.has(l.team_id) && gameById.has(l.match_id));
  const boxIds = new Set(lines.map((l) => l.match_id));

  // ── Ерөнхий ──────────────────────────────────────────────────────────────
  const total = games.reduce((s, g) => s + g.hs + g.as, 0);
  const margins = games.map((g) => Math.abs(g.hs - g.as));
  const overview = {
    played: games.length,
    scheduled: matches.length,
    playoff: games.filter((g) => g.stage === 'playoff').length,
    avgTotal: games.length ? r1(total / games.length) : null,
    avgMargin: games.length ? r1(margins.reduce((a, b) => a + b, 0) / games.length) : null,
    close: margins.filter((m) => m <= 5).length,
    blowouts: margins.filter((m) => m >= 20).length,
    ot: games.filter((g) => g.ot).length,
    homeWins: games.filter((g) => g.hs > g.as).length,
    players: new Set(lines.map((l) => l.player_id)).size,
    threes: lines.reduce((s, l) => s + l.three_made, 0),
    boxscores: boxIds.size,
    teams: teams.size,
  };

  // ── Баг бүрийн профайл ───────────────────────────────────────────────────
  type T = Row & { team: TeamRef };
  const tp = new Map<number, T>();
  for (const t of teams.values())
    tp.set(t.stid, {
      team: t, gp: 0, w: 0, l: 0, pf: 0, pa: 0, hw: 0, hl: 0, aw: 0, al: 0, cw: 0, cl: 0, res: [] as string[],
      bgp: 0, reb: 0, oreb: 0, ast: 0, tov: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, players: new Set<number>(),
    });
  for (const g of games) {
    const h = tp.get(g.home.stid)!, a = tp.get(g.away.stid)!;
    const hw = g.hs > g.as, close = Math.abs(g.hs - g.as) <= 5;
    for (const [t, pf, pa, won, home] of [[h, g.hs, g.as, hw, true], [a, g.as, g.hs, !hw, false]] as const) {
      if (g.stage !== 'playoff') {
        t.gp++; t.pf += pf; t.pa += pa; t.res.push(won ? 'W' : 'L');
        if (won) t.w++; else t.l++;
        if (home) { if (won) t.hw++; else t.hl++; } else if (won) t.aw++; else t.al++;
        if (close) { if (won) t.cw++; else t.cl++; }
      }
    }
  }
  const boxTeamGames = new Map<number, Set<number>>();
  for (const l of lines) {
    const t = tp.get(byTeamId.get(l.team_id)!.stid)!;
    t.reb += l.reb_total; t.oreb += l.reb_off; t.ast += l.assists; t.tov += l.turnovers; t.stl += l.steals; t.blk += l.blocks;
    t.fgm += l.fg_made; t.fga += l.fg_attempts; t.tpm += l.three_made; t.tpa += l.three_attempts; t.ftm += l.ft_made; t.fta += l.ft_attempts;
    t.players.add(l.player_id);
    const s = boxTeamGames.get(t.team.stid) ?? new Set<number>();
    s.add(l.match_id); boxTeamGames.set(t.team.stid, s);
  }
  const winPct = (t: Row) => (t.gp ? t.w / t.gp : 0);
  const teamStats = [...tp.values()]
    .map((t) => {
      const bgp = boxTeamGames.get(t.team.stid)?.size ?? 0;
      const per = (v: number) => (bgp ? r1(v / bgp) : null);
      const last = t.res.at(-1);
      let n = 0;
      for (let i = t.res.length - 1; i >= 0 && t.res[i] === last; i--) n++;
      return {
        team: t.team, gp: t.gp, w: t.w, l: t.l,
        ppg: t.gp ? r1(t.pf / t.gp) : null, oppg: t.gp ? r1(t.pa / t.gp) : null, diff: t.gp ? r1((t.pf - t.pa) / t.gp) : null,
        home: `${t.hw}-${t.hl}`, away: `${t.aw}-${t.al}`, close: `${t.cw}-${t.cl}`, closeGames: t.cw + t.cl,
        last5: t.res.slice(-5) as string[], streak: last ? `${last}${n}` : null,
        bgp, reb: per(t.reb), oreb: per(t.oreb), ast: per(t.ast), tov: per(t.tov), stl: per(t.stl), blk: per(t.blk),
        fg: r1(pct(t.fgm, t.fga)), three: r1(pct(t.tpm, t.tpa)), ft: r1(pct(t.ftm, t.fta)), tpmPg: per(t.tpm),
        roster: t.players.size,
      };
    })
    .sort((a, b) => winPct(b) - winPct(a) || b.w - a.w || (b.diff ?? 0) - (a.diff ?? 0));

  // ── Үе тус бүр ──────────────────────────────────────────────────────────
  const qByMatch = new Map<number, Row[]>();
  for (const p of periods) {
    if (!p.period) continue;
    const arr = qByMatch.get(p.match_id) ?? [];
    arr.push(p); qByMatch.set(p.match_id, arr);
  }
  const QS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
  const qAgg = new Map<number, Record<string, { f: number; a: number; n: number }>>();
  const comebacks: { game: GameRef; winner: TeamRef; deficit: number; when: string }[] = [];
  const quarterHighs: { game: GameRef; team: TeamRef; period: string; pts: number }[] = [];
  for (const g of games) {
    const ps = qByMatch.get(g.id);
    if (!ps?.length) continue;
    const sides = [[g.home, 'home_score', 'away_score'], [g.away, 'away_score', 'home_score']] as const;
    for (const [t, mine, opp] of sides) {
      const agg = qAgg.get(t.stid) ?? Object.fromEntries(QS.map((k) => [k, { f: 0, a: 0, n: 0 }]));
      for (const p of ps) {
        if (p.period in agg) { agg[p.period].f += p[mine]; agg[p.period].a += p[opp]; agg[p.period].n++; }
        quarterHighs.push({ game: g, team: t, period: p.period, pts: p[mine] });
      }
      qAgg.set(t.stid, agg);
    }
    // Ялагч баг хамгийн ихдээ хэдээр хоцорч байсан (үеийн төгсгөлөөр)
    const homeWon = g.hs > g.as;
    let h = 0, a = 0, worst = 0, when = '';
    for (const p of ps.filter((p) => p.period !== 'OT')) {
      h += p.home_score; a += p.away_score;
      const d = homeWon ? a - h : h - a;
      if (d > worst) { worst = d; when = p.period; }
    }
    if (worst >= 5) comebacks.push({ game: g, winner: homeWon ? g.home : g.away, deficit: worst, when });
  }
  const quarters = [...qAgg.entries()].map(([stid, agg]) => ({
    team: teams.get(stid)!,
    q: QS.map((k) => (agg[k].n ? { f: r1(agg[k].f / agg[k].n)!, a: r1(agg[k].a / agg[k].n)!, net: r1((agg[k].f - agg[k].a) / agg[k].n)! } : null)),
    games: Math.max(...QS.map((k) => agg[k].n)),
  })).sort((x, y) => teamStats.findIndex((t) => t.team.stid === x.team.stid) - teamStats.findIndex((t) => t.team.stid === y.team.stid));
  const bestQuarter = QS.map((k, i) => {
    const c = quarters.filter((t) => t.q[i]);
    const best = [...c].sort((a, b) => b.q[i]!.net - a.q[i]!.net)[0];
    const avg = c.length ? r1(c.reduce((s, t) => s + t.q[i]!.f, 0) / c.length) : null;
    return { period: k, best: best ? { team: best.team, net: best.q[i]!.net } : null, avg };
  });

  // ── Тоглогчид ───────────────────────────────────────────────────────────
  const pl = new Map<number, Row>();
  const linesBy = new Map<number, Row[]>();
  for (const l of lines) {
    const team = byTeamId.get(l.team_id)!;
    const p = pl.get(l.player_id) ?? {
      ref: { id: l.player_id, name: `${l.last_name?.[0] ? l.last_name[0] + '.' : ''} ${l.first_name}`.trim(), photo: l.photo_path || null, team } as PlayerRef,
      gp: 0, pts: 0, reb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, min: 0, pir: 0,
      dd: 0, td: 0, g20: 0, g10: 0,
    };
    p.ref.team = team;
    p.gp++; p.pts += l.points; p.reb += l.reb_total; p.oreb += l.reb_off; p.ast += l.assists; p.stl += l.steals; p.blk += l.blocks; p.tov += l.turnovers;
    p.fgm += l.fg_made; p.fga += l.fg_attempts; p.tpm += l.three_made; p.tpa += l.three_attempts; p.ftm += l.ft_made; p.fta += l.ft_attempts;
    p.min += l.minutes; p.pir += pir(l);
    const tens = [l.points, l.reb_total, l.assists, l.steals, l.blocks].filter((v) => v >= 10).length;
    if (tens >= 3) p.td++; else if (tens === 2) p.dd++;
    if (l.points >= 20) p.g20++;
    if (l.points >= 10) p.g10++;
    pl.set(l.player_id, p);
    const arr = linesBy.get(l.player_id) ?? []; arr.push(l); linesBy.set(l.player_id, arr);
  }
  const all = [...pl.values()];
  const maxGp = Math.max(0, ...all.map((p) => p.gp));
  const minGp = Math.max(1, Math.ceil(maxGp / 3));
  const qual = all.filter((p) => p.gp >= minGp);
  type Leader = { player: PlayerRef; value: number; sub: string };
  const avgBoard = (key: string, sub: (p: Row) => string): Leader[] =>
    [...qual].sort((a, b) => b[key] / b.gp - a[key] / a.gp).slice(0, 5).map((p) => ({ player: p.ref, value: r1(p[key] / p.gp)!, sub: sub(p) }));
  const totalBoard = (key: string, sub: (p: Row) => string, filter = (_p: Row) => true): Leader[] =>
    all.filter((p) => p[key] > 0 && filter(p)).sort((a, b) => b[key] - a[key] || a.gp - b.gp).slice(0, 5).map((p) => ({ player: p.ref, value: p[key], sub: sub(p) }));
  const gpS = (p: Row) => `${p.gp} тоглолт`;
  const fgMin = Math.max(10, minGp * 4), ftMin = Math.max(6, minGp * 2), tpMin = Math.max(6, minGp * 2);
  const pctBoard = (m: string, a: string, min: number): Leader[] =>
    all.filter((p) => p[a] >= min).sort((x, y) => y[m] / y[a] - x[m] / x[a]).slice(0, 5)
      .map((p) => ({ player: p.ref, value: r1(pct(p[m], p[a]))!, sub: `${p[m]}/${p[a]}` }));
  const leaders = {
    minGp,
    boards: [
      { key: 'pts', label: 'Оноо', unit: 'дундаж', rows: avgBoard('pts', gpS) },
      { key: 'reb', label: 'Самбар', unit: 'дундаж', rows: avgBoard('reb', gpS) },
      { key: 'ast', label: 'Оновчтой дамжуулалт', unit: 'дундаж', rows: avgBoard('ast', gpS) },
      { key: 'stl', label: 'Бөмбөг таслалт', unit: 'дундаж', rows: avgBoard('stl', gpS) },
      { key: 'blk', label: 'Хаалт', unit: 'дундаж', rows: avgBoard('blk', gpS) },
      { key: 'pir', label: 'Үр бүтээмж (EFF)', unit: 'дундаж', rows: avgBoard('pir', gpS) },
      { key: 'tpm', label: '3 онооны шидэлт', unit: 'нийт', rows: totalBoard('tpm', (p) => `${p.tpm}/${p.tpa} · ${p.gp} тоглолт`) },
      { key: 'fg', label: 'Шидэлтийн хувь', unit: `%, ≥${fgMin} оролдлого`, rows: pctBoard('fgm', 'fga', fgMin) },
      { key: 'three', label: '3 онооны хувь', unit: `%, ≥${tpMin} оролдлого`, rows: pctBoard('tpm', 'tpa', tpMin) },
      { key: 'ft', label: 'Торгуулийн хувь', unit: `%, ≥${ftMin} оролдлого`, rows: pctBoard('ftm', 'fta', ftMin) },
      { key: 'dd', label: 'Дабл-дабл', unit: 'нийт', rows: totalBoard('dd', (p) => (p.td ? `+${p.td} трипл-дабл` : gpS(p))) },
      { key: 'g20', label: '20+ оноотой тоглолт', unit: 'нийт', rows: totalBoard('g20', gpS) },
    ],
  };

  // ── Нэг тоглолтын дээд амжилт ────────────────────────────────────────────
  type High = { player: PlayerRef; value: number; game: GameRef; line: string };
  const lineStr = (l: Row) => `${l.points} оноо · ${l.reb_total} самбар · ${l.assists} дамж.`;
  const high = (f: (l: Row) => number, n = 3): High[] =>
    [...lines].sort((a, b) => f(b) - f(a)).slice(0, n).filter((l) => f(l) > 0)
      .map((l) => ({ player: { ...pl.get(l.player_id)!.ref, team: byTeamId.get(l.team_id)! }, value: f(l), game: gameById.get(l.match_id)!, line: lineStr(l) }));
  const highs = [
    { label: 'Оноо', rows: high((l) => l.points) },
    { label: 'Самбар', rows: high((l) => l.reb_total) },
    { label: 'Дамжуулалт', rows: high((l) => l.assists) },
    { label: '3 оноо', rows: high((l) => l.three_made) },
    { label: 'Таслалт', rows: high((l) => l.steals) },
    { label: 'Хаалт', rows: high((l) => l.blocks) },
    { label: 'EFF', rows: high(pir) },
  ];
  const tripleDoubles = lines
    .filter((l) => [l.points, l.reb_total, l.assists, l.steals, l.blocks].filter((v) => v >= 10).length >= 3)
    .map((l) => ({
      player: { ...pl.get(l.player_id)!.ref, team: byTeamId.get(l.team_id)! }, game: gameById.get(l.match_id)!,
      line: `${l.points}/${l.reb_total}/${l.assists}/${l.steals}/${l.blocks}`,
      pts: l.points as number, reb: l.reb_total as number, ast: l.assists as number, stl: l.steals as number, blk: l.blocks as number,
    }))
    .sort((a, b) => a.game.date.localeCompare(b.game.date));

  // Багийн нэг тоглолтын дээд
  const teamGame = new Map<string, Row>();
  for (const l of lines) {
    const k = `${l.match_id}:${l.team_id}`;
    const t = teamGame.get(k) ?? { match_id: l.match_id, team: byTeamId.get(l.team_id)!, tpm: 0, ast: 0, reb: 0, fgm: 0, fga: 0, scorers: 0 };
    t.tpm += l.three_made; t.ast += l.assists; t.reb += l.reb_total; t.fgm += l.fg_made; t.fga += l.fg_attempts;
    if (l.points >= 10) t.scorers++;
    teamGame.set(k, t);
  }
  const tg = [...teamGame.values()];
  const tHigh = (f: (t: Row) => number, fmt: (t: Row) => string) => {
    const t = [...tg].sort((a, b) => f(b) - f(a))[0];
    return t ? { team: t.team as TeamRef, game: gameById.get(t.match_id)!, value: fmt(t) } : null;
  };
  const realG = games.filter((g) => g.hs > 0 && g.as > 0);
  const topTeamPts = realG.flatMap((g) => [{ g, t: g.home, v: g.hs }, { g, t: g.away, v: g.as }]).sort((a, b) => b.v - a.v)[0];
  const lowTeamPts = realG.flatMap((g) => [{ g, t: g.home, v: g.hs }, { g, t: g.away, v: g.as }]).sort((a, b) => a.v - b.v)[0];
  const L = (label: string, x: { team: TeamRef; game: GameRef; value: string } | null | undefined) => (x ? { label, ...x } : null);
  const teamHighs = [
    L('Хамгийн их оноо', topTeamPts && { team: topTeamPts.t, game: topTeamPts.g, value: `${topTeamPts.v} оноо` }),
    L('Хамгийн бага оноо', lowTeamPts && { team: lowTeamPts.t, game: lowTeamPts.g, value: `${lowTeamPts.v} оноо` }),
    L('Хамгийн олон 3 оноо', tHigh((t) => t.tpm, (t) => `${t.tpm} шидэлт`)),
    L('Хамгийн олон дамжуулалт', tHigh((t) => t.ast, (t) => `${t.ast} дамжуулалт`)),
    L('Хамгийн олон самбар', tHigh((t) => t.reb, (t) => `${t.reb} самбар`)),
    L('Шидэлтийн хамгийн өндөр хувь', tHigh((t) => (t.fga >= 30 ? t.fgm / t.fga : 0), (t) => `${r1(pct(t.fgm, t.fga))}% (${t.fgm}/${t.fga})`)),
    L('10+ оноотой хамгийн олон тоглогч', tHigh((t) => t.scorers, (t) => `${t.scorers} тоглогч`)),
  ].filter(Boolean) as { label: string; team: TeamRef; game: GameRef; value: string }[];

  // ── Тоглолтын онцлох ─────────────────────────────────────────────────────
  // 0 оноотой (хасагдсан/forfeit) тоглолтыг дээд амжилтын жагсаалтад оруулахгүй
  const real = games.filter((g) => g.hs > 0 && g.as > 0);
  const sortG = (f: (g: GameRef) => number) => [...real].sort((a, b) => f(a) - f(b));
  const gameLists = {
    closest: sortG((g) => Math.abs(g.hs - g.as)).slice(0, 5),
    blowouts: sortG((g) => -Math.abs(g.hs - g.as)).slice(0, 5),
    highest: sortG((g) => -(g.hs + g.as)).slice(0, 5),
    lowest: sortG((g) => g.hs + g.as).slice(0, 5),
    overtime: games.filter((g) => g.ot),
    comebacks: comebacks.sort((a, b) => b.deficit - a.deficit).slice(0, 5),
    quarterHighs: quarterHighs.sort((a, b) => b.pts - a.pts).slice(0, 5),
  };

  // ── Уулзалтын матриц (энгийн шат) ────────────────────────────────────────
  const order = teamStats.map((t) => t.team);
  const h2h: Record<string, { w: number; l: number; scores: string[] }> = {};
  for (const g of games.filter((g) => g.stage !== 'playoff')) {
    for (const [me, op, mine, theirs] of [[g.home, g.away, g.hs, g.as], [g.away, g.home, g.as, g.hs]] as const) {
      const k = `${me.stid}:${op.stid}`;
      const c = (h2h[k] ??= { w: 0, l: 0, scores: [] });
      if (mine > theirs) c.w++; else c.l++;
      c.scores.push(`${mine}:${theirs}`);
    }
  }

  // ── Сонирхолтой баримтууд (өгүүлбэрээр) ─────────────────────────────────
  // big/label: постерт (том тоо + богино тайлбар); who: FB mention хийх нэрс
  type Who = { kind: 'team' | 'player'; id: number; name: string };
  type Fact = { key: string; icon: string; text: string; big?: string; label?: string; who?: Who[] };
  const facts: Fact[] = [];
  const nm = (t: TeamRef) => t.name;
  const tw = (t: TeamRef): Who => ({ kind: 'team', id: t.stid, name: t.name });
  const pw = (p: PlayerRef): Who => ({ kind: 'player', id: p.id, name: p.name });
  if (games.length) {
    const hp = Math.round((100 * overview.homeWins) / games.length);
    facts.push({ key: 'home', icon: 'home', text: `Талбайн эзэд ${overview.homeWins}/${games.length} тоглолтод (${hp}%) яласан.`, big: `${hp}%`, label: `Талбайн эзний ялалт (${overview.homeWins}/${games.length} тоглолт)` });
  }
  const unbeatenHome = teamStats.filter((t) => t.home !== '0-0' && t.home.endsWith('-0') && Number(t.home.split('-')[0]) >= 2)
    .sort((a, b) => Number(b.home.split('-')[0]) - Number(a.home.split('-')[0]));
  if (unbeatenHome.length)
    facts.push({ key: 'homeUnbeaten', icon: 'shield', text: `Талбайдаа ялагдаагүй: ${unbeatenHome.map((t) => `${nm(t.team)} (${t.home})`).join(', ')}.`, big: unbeatenHome[0].home, label: `${nm(unbeatenHome[0].team)} талбайдаа ялагдаагүй`, who: unbeatenHome.map((t) => tw(t.team)) });
  const clutch = [...teamStats].filter((t) => t.closeGames >= 2 && Number(t.close.split('-')[0]) > Number(t.close.split('-')[1])).sort((a, b) => Number(b.close.split('-')[0]) / b.closeGames - Number(a.close.split('-')[0]) / a.closeGames || b.closeGames - a.closeGames)[0];
  if (clutch) facts.push({ key: 'clutch', icon: 'timer', text: `Ширүүн тоглолтын баг: зөрүү 5 ба түүнээс бага тоглолтод ${nm(clutch.team)} ${clutch.close} амжилттай.`, big: clutch.close, label: `${nm(clutch.team)} · 5 хүртэлх онооны зөрүүтэй тоглолтод`, who: [tw(clutch.team)] });
  const funGames = [...teamStats].filter((t) => t.gp).sort((a, b) => (b.ppg ?? 0) + (b.oppg ?? 0) - ((a.ppg ?? 0) + (a.oppg ?? 0)))[0];
  if (funGames) {
    const v = r1((funGames.ppg ?? 0) + (funGames.oppg ?? 0));
    facts.push({ key: 'fun', icon: 'local_fire_department', text: `Хамгийн их оноотой тоглолтууд: ${nm(funGames.team)} оролцсон тоглолтод дунджаар ${v} оноо гардаг.`, big: String(v), label: `${nm(funGames.team)} оролцсон тоглолтын дундаж нийт оноо`, who: [tw(funGames.team)] });
  }
  const defense = [...teamStats].filter((t) => t.gp).sort((a, b) => (a.oppg ?? 999) - (b.oppg ?? 999))[0];
  if (defense) facts.push({ key: 'defense', icon: 'security', text: `Хамгийн хатуу хамгаалалт: ${nm(defense.team)} өрсөлдөгчөө дунджаар ${defense.oppg} оноонд барьдаг.`, big: String(defense.oppg), label: `${nm(defense.team)} өрсөлдөгчдөө өгдөг дундаж оноо`, who: [tw(defense.team)] });
  // Багийн онооны хэдэн хувийг нэг тоглогч авдаг
  const share = all.filter((p) => p.gp >= minGp).map((p) => {
    const tPts = lines.filter((l) => byTeamId.get(l.team_id)!.stid === p.ref.team.stid && linesBy.get(p.ref.id)!.some((x) => x.match_id === l.match_id)).reduce((s, l) => s + l.points, 0);
    return { p, share: tPts ? p.pts / tPts : 0 };
  }).sort((a, b) => b.share - a.share)[0];
  if (share && share.share > 0.2) {
    const v = Math.round(share.share * 100);
    facts.push({ key: 'share', icon: 'person', text: `${share.p.ref.name} (${nm(share.p.ref.team)}) тоглосон тоглолтуудад багийнхаа онооны ${v}%-ийг ганцаараа авсан.`, big: `${v}%`, label: `${share.p.ref.name} (${nm(share.p.ref.team)}) · багийнхаа онооноос`, who: [pw(share.p.ref), tw(share.p.ref.team)] });
  }
  const steady = qual.filter((p) => p.gp >= 3 && p.g10 === p.gp).sort((a, b) => b.gp - a.gp || b.pts - a.pts);
  if (steady.length) facts.push({ key: 'steady', icon: 'trending_up', text: `Тоглосон бүх тоглолтдоо 10+ оноо авсан: ${steady.slice(0, 4).map((p) => `${p.ref.name} (${p.gp}/${p.gp})`).join(', ')}${steady.length > 4 ? ` болон өөр ${steady.length - 4}` : ''}.`, big: String(steady.length), label: 'тоглогч тоглосон бүх тоглолтдоо 10+ оноо авсан', who: steady.slice(0, 4).map((p) => pw(p.ref)) });
  const deep = [...teamStats].filter((t) => t.roster).sort((a, b) => b.roster - a.roster)[0];
  if (deep) facts.push({ key: 'deep', icon: 'groups', text: `Хамгийн олон тоглогч ашигласан баг: ${nm(deep.team)}, ${deep.roster} тоглогч.`, big: String(deep.roster), label: `тоглогч ашигласан · ${nm(deep.team)}`, who: [tw(deep.team)] });
  const longest = [...teamStats].filter((t) => t.streak).sort((a, b) => Number(b.streak!.slice(1)) - Number(a.streak!.slice(1)))[0];
  if (longest && Number(longest.streak!.slice(1)) >= 3) {
    const win = longest.streak![0] === 'W', n = longest.streak!.slice(1);
    facts.push({ key: 'streak', icon: win ? 'whatshot' : 'ac_unit', text: `${nm(longest.team)} одоогоор ${n} тоглолт дараалан ${win ? 'ялж' : 'ялагдаж'} байна.`, big: n, label: `${nm(longest.team)} · дараалсан ${win ? 'ялалт' : 'ялагдал'}`, who: [tw(longest.team)] });
  }
  const bq = bestQuarter.filter((b) => b.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))[0];
  if (bq) facts.push({ key: 'quarter', icon: 'schedule', text: `Хамгийн их оноо гардаг үе нь ${bq.period}: нэг баг дунджаар ${bq.avg} оноо авдаг.`, big: bq.period, label: `хамгийн их оноо гардаг үе · баг бүр дунджаар ${bq.avg} оноо` });
  if (overview.boxscores < games.length)
    facts.push({ key: 'note', icon: 'info', text: `Тайлбар: ${games.length} тоглолтоос ${overview.boxscores}-д нь тоглогчийн статистик орсон. Тоглогчийн үзүүлэлтүүд зөвхөн эдгээр тоглолтоос тооцогдсон.` });

  return {
    season, overview, teamStats, quarters, bestQuarter, leaders, highs, tripleDoubles, teamHighs, gameLists, order, h2h, facts,
  };
}
export type SeasonInsights = NonNullable<Awaited<ReturnType<typeof seasonInsights>>>;
