'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isAdmin, requireRole } from '@/lib/auth';
import { execute, scalar } from '@/lib/db';
import { flashRedirect } from '@/lib/flash';
import { intOrNull, str } from '@/lib/form';
import { canSeason } from '@/lib/scope';
import type { PostKind } from '@/lib/fb-posts';

// Постын төрөл → мэдээний ангилал (src/lib/news-categories.ts)
const CATEGORY: Record<PostKind, string> = {
  star: 'recap', thriller: 'recap', upset: 'recap', recap: 'recap', doubles: 'recap',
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
  const { insertId } = await execute(
    `INSERT INTO news (title, season_id, category, excerpt, content, status, created_by) VALUES (?,?,?,?,?,'draft',?)`,
    [title, seasonId, CATEGORY[kind] ?? 'general', excerpt, content, user.id],
  );
  revalidatePath('/admin/news');
  redirect(`/admin/news/${insertId}`);
}
