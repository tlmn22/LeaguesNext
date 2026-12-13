/**
 * Facebook пост бэлдэхэд зориулсан "контентийн бриф" — DB-ээс ЗӨВХӨН УНШИНА (READ ONLY transaction).
 *
 *   npm run fb:data                       # идэвхтэй бүх улирал, сүүлийн 7 хоног + дараагийн 7 хоног
 *   npm run fb:data -- --days 3 --ahead 5
 *   npm run fb:data -- --season 12
 *
 * Гаралт: reports/fb/data-YYYY-MM-DD.json (замыг stdout-д хэвлэнэ)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { postgresConfig, postgresTypes } from '../src/lib/postgres';

import { collect, type Query, type Row } from '../src/lib/fb-content';
import { bindParams } from '../src/lib/sql-params';

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const DAYS = Number(arg('days', '7'));
const AHEAD = Number(arg('ahead', '7'));
const SEASON = arg('season');

async function main() {
  const client = new Client({ ...postgresConfig(), types: postgresTypes, application_name: 'fb-content-data' });
  await client.connect();
  const q: Query = async (sql, params = []) => {
    const { text, values } = bindParams(sql, params);
    return (await client.query(text, values)).rows as Row[];
  };
  try {
    await client.query('BEGIN READ ONLY');
    const { today, out } = await collect(q, { days: DAYS, ahead: AHEAD, season: SEASON });
    await client.query('COMMIT');
    const dir = path.resolve('reports/fb');
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `data-${String(today).slice(0, 10)}.json`);
    writeFileSync(file, JSON.stringify(out, null, 2), 'utf8');
    console.log(file);
    console.error(`Улирал: ${out.seasons.length}; сүүлийн үр дүн: ${out.seasons.reduce((n: number, s: Row) => n + s.recent_results.length, 0)}; удахгүй: ${out.seasons.reduce((n: number, s: Row) => n + s.upcoming.length, 0)}`);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    await client.end();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
