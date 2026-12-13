'use server';

import { revalidatePath } from 'next/cache';
import { canManageLeague, isAdmin, requireRole } from '@/lib/auth';
import { execute, query, scalar } from '@/lib/db';
import { int, str } from '@/lib/form';

const KINDS = ['league', 'team', 'player'] as const;

/** "facebook.com/ligmn", "@ligmn", "fb.com/..." → https://www.facebook.com/... ; буруу бол null */
function normalizeFb(raw: string): string | null {
  let v = raw.trim();
  if (!v) return null;
  if (v.startsWith('@')) v = v.slice(1);
  if (!/^https?:\/\//i.test(v)) v = /(^|\.)(facebook|fb)\.com\//i.test(v) ? `https://${v}` : `https://www.facebook.com/${v}`;
  try {
    const u = new URL(v);
    if (!/(^|\.)(facebook\.com|fb\.com|fb\.me)$/i.test(u.hostname)) return null;
    return u.toString().slice(0, 255);
  } catch {
    return null;
  }
}

/** Комиссар зөвхөн өөрийн лигийн лиг/баг/тоглогчид хаяг оноож чадна */
async function leagueIdsOf(kind: (typeof KINDS)[number], id: number): Promise<number[]> {
  if (kind === 'league') return [id];
  const sql =
    kind === 'team'
      ? 'SELECT DISTINCT s.league_id FROM season_teams st JOIN seasons s ON s.id=st.season_id WHERE st.team_id=?'
      : `SELECT DISTINCT s.league_id FROM team_season_roster r JOIN season_teams st ON st.id=r.season_team_id
           JOIN seasons s ON s.id=st.season_id WHERE r.player_id=?`;
  return (await query<{ league_id: number }>(sql, [id])).map((r) => r.league_id);
}

export async function saveFbLink(fd: FormData): Promise<{ ok: boolean; error?: string; url?: string | null }> {
  const user = await requireRole(['admin', 'commissioner']);
  const kind = str(fd, 'kind') as (typeof KINDS)[number];
  const id = int(fd, 'id');
  if (!KINDS.includes(kind) || !id) return { ok: false, error: 'Буруу хүсэлт' };
  if (!isAdmin(user) && !(await leagueIdsOf(kind, id)).some((l) => canManageLeague(user, l)))
    return { ok: false, error: 'Эрх хүрэхгүй байна' };

  const raw = str(fd, 'url');
  try {
    if (!raw) {
      await execute('DELETE FROM fb_links WHERE kind=? AND ref_id=?', [kind, id]);
      revalidatePath('/admin/fb-posts');
      return { ok: true, url: null };
    }
    const url = normalizeFb(raw);
    if (!url) return { ok: false, error: 'Facebook хаяг биш байна' };
    const exists = Number(await scalar('SELECT COUNT(*) FROM fb_links WHERE kind=? AND ref_id=?', [kind, id])) > 0;
    // execute() нь RETURNING-гүй INSERT-д "RETURNING id" нэмдэг — энэ хүснэгтэд id байхгүй тул өөрөө заана
    await execute(
      exists
        ? 'UPDATE fb_links SET url=?, updated_by=?, updated_at=public.app_now() WHERE kind=? AND ref_id=?'
        : 'INSERT INTO fb_links (url, updated_by, kind, ref_id) VALUES (?,?,?,?) RETURNING kind',
      [url, user.id, kind, id],
    );
    revalidatePath('/admin/fb-posts');
    return { ok: true, url };
  } catch (e) {
    if ((e as { code?: string }).code === '42P01') return { ok: false, error: 'fb_links хүснэгт үүсээгүй байна (database/2026-12-07-fb-links.sql)' };
    throw e;
  }
}
