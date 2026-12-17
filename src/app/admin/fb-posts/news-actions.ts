'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isAdmin, requireRole } from '@/lib/auth';
import { execute, scalar } from '@/lib/db';
import { flashRedirect } from '@/lib/flash';
import { int, intOrNull, str } from '@/lib/form';
import { canSeason } from '@/lib/scope';
import type { PostKind } from '@/lib/fb-posts';
import { loadIdea } from '@/lib/fb-idea';
import { posterLeague, renderPoster } from '@/lib/poster';
import { saveImageBuffer } from '@/lib/upload';

// Постын төрөл → мэдээний ангилал (src/lib/news-categories.ts)
const CATEGORY: Record<PostKind, string> = {
  star: 'recap', thriller: 'recap', upset: 'recap', recap: 'recap', doubles: 'recap',
  standings: 'feature', facts: 'feature', records: 'feature', teambest: 'feature', tripledouble: 'feature',
  streak: 'feature', leaders: 'feature', poll: 'feature',
  preview: 'announcement', schedule: 'announcement',
};

/** FB текстийг вэб мэдээнд тохируулна: @mention → энгийн нэр, хэштэгийн мөр хасна, илүү хоосон мөрийг шахна */
function toWebText(caption: string) {
  return caption
    .replace(/(^|[\s(])@(?=\S)/g, '$1')
    .split('\n')
    .filter((l) => !/^\s*(#\S+\s*)+$/.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** FB постын санаанаас мэдээний НООРОГ үүсгээд засах хуудас руу шилжүүлнэ (нийтлэхгүй) */
export async function createNewsFromIdea(fd: FormData) {
  const user = await requireRole(['admin', 'commissioner']);
  const seasonId = intOrNull(fd, 'season_id');
  const title = str(fd, 'title').slice(0, 255);
  const kind = str(fd, 'kind') as PostKind;
  const content = toWebText(str(fd, 'caption')).slice(0, 20000);
  if (!title || !content) return flashRedirect('danger', 'Гарчиг эсвэл текст хоосон байна.', '/admin/fb-posts');
  if (seasonId == null ? !isAdmin(user) : !(await canSeason(user, seasonId))) return flashRedirect('danger', 'Эрхгүй.', '/admin/fb-posts');

  // Ижил гарчигтай ноорог сүүлийн 3 хоногт үүссэн бол түүнийг нээнэ (давхар дарахаас сэргийлнэ)
  const dup = await scalar<number>(
    "SELECT id FROM news WHERE title=? AND season_id IS NOT DISTINCT FROM ? AND status='draft' AND created_at > app_now() - interval '3 days' ORDER BY id DESC LIMIT 1",
    [title, seasonId],
  );
  if (dup) redirect(`/admin/news/${dup}`);

  // Эхний утга учиртай мөрийг товч тайлбар болгоно
  const excerpt = content.split('\n').map((l) => l.trim()).find((l) => l.length > 40)?.slice(0, 300) ?? null;

  // Мэдээний cover: постерын 16:9 хувилбарыг сервер дээр зурж хадгална. Алдаа гарвал cover-гүй үүсгэнэ.
  let cover: string | null = null;
  const ideaId = str(fd, 'idea_id');
  if (ideaId) {
    try {
      const r = await loadIdea(user, ideaId, int(fd, 'days', 7));
      if (!('error' in r)) {
        const img = await renderPoster(r.idea.poster, posterLeague(r.idea.league, r.idea.season), undefined, 'cover');
        cover = await saveImageBuffer(Buffer.from(await img.arrayBuffer()), 'news', 'news');
      }
    } catch (err) {
      console.error('[fb-posts cover]', err instanceof Error ? err.message : err);
    }
  }

  const { insertId } = await execute(
    `INSERT INTO news (title, season_id, category, excerpt, content, status, cover_image, created_by) VALUES (?,?,?,?,?,'draft',?,?)`,
    [title, seasonId, CATEGORY[kind] ?? 'general', excerpt, content, cover, user.id],
  );
  revalidatePath('/admin/news');
  redirect(`/admin/news/${insertId}`);
}
