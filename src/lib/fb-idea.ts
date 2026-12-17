import 'server-only';
import { isAdmin, type User } from './auth';
import { query } from './db';
import { collect, type Row } from './fb-content';
import { buildIdeas, type PostIdea } from './fb-posts';

/**
 * Нэг постын санааг DB-ээс дахин бодож авна (хуудастай ижил параметр: days, ahead 14).
 * Комиссар зөвхөн өөрийн лигийнхийг. Постер, мэдээний cover, AI бичвэр бүгд үүнийг ашиглана.
 */
export async function loadIdea(user: User, id: string, days: number): Promise<{ idea: PostIdea; season: Row } | { error: string; status: number }> {
  const sid = Number(/^(\d+)-/.exec(id)?.[1]);
  if (!sid) return { error: 'Буруу пост.', status: 400 };
  const { out } = await collect((sql, params = []) => query<Row>(sql, params as never), {
    days: Math.min(30, Math.max(1, Number(days) || 7)), ahead: 14, season: sid,
  });
  const season = (out.seasons as Row[])[0];
  if (!season) return { error: 'Улирал олдсонгүй.', status: 404 };
  if (!isAdmin(user) && season.league_id !== user.league_id) return { error: 'Эрхгүй.', status: 403 };
  const idea = buildIdeas(out).ideas.find((i) => i.id === id);
  if (!idea) return { error: 'Пост олдсонгүй — хуудсаа шинэчилнэ үү.', status: 404 };
  return { idea, season };
}
