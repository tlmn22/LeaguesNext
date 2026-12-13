'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { execute, scalar } from '@/lib/db';
import { flashRedirect } from '@/lib/flash';
import { str } from '@/lib/form';
import { fetchArticleText, isKnownSourceUrl } from '@/lib/world-news';
import { aiErrorMessage, hasAiKey, writeMongolianDraft } from '@/lib/ai';

/**
 * Сонгосон гадаад мэдээнээс НООРОГ үүсгэнэ — нийтлэхгүй. Зохиогчийн эрхийн үүднээс эх нийтлэлийг хуулахгүй:
 * зөвхөн гарчиг, RSS-ийн товч тайлбар, эх сурвалжийн линк. Админ монголоор өөрийн үгээр бичиж нийтэлнэ.
 */
export async function createDraftFromWorld(fd: FormData) {
  const user = await requireRole(['admin']);
  const url = str(fd, 'url');
  const title = str(fd, 'title').slice(0, 255);
  const summary = str(fd, 'summary').slice(0, 1200);
  const source = str(fd, 'source').slice(0, 60);
  const transfer = str(fd, 'kind') === 'transfer';
  if (!title || !isKnownSourceUrl(url)) return flashRedirect('danger', 'Мэдээ буруу байна.', '/admin/world-news');

  // Нэг мэдээнээс давхар ноорог үүсгэхгүй
  const existing = await scalar<number>('SELECT id FROM news WHERE content LIKE ? ORDER BY id DESC LIMIT 1', [`%${url}%`]);
  if (existing) redirect(`/admin/news/${existing}`);

  const content = [
    '✍️ [Энд мэдээгээ монголоор, өөрийн үгээр бичнэ үү. Доорх англи тоймыг орчуулж, дэлгэрүүлэн бичээд энэ мөр болон тоймыг устгаарай.]',
    '',
    `[Тойм — ${source}]`,
    summary,
    '',
    `Эх сурвалж: ${source} — ${url}`,
  ].join('\n');

  const { insertId } = await execute(
    `INSERT INTO news (title, season_id, category, excerpt, content, status, created_by) VALUES (?, NULL, ?, NULL, ?, 'draft', ?)`,
    [title, transfer ? 'transfer' : 'general', content, user.id],
  );
  revalidatePath('/admin/news');
  redirect(`/admin/news/${insertId}`);
}

/**
 * Claude-оор монгол мэдээний НООРОГ бичнэ: эх нийтлэлийг уншаад өөрийн үгээр, товчилж (шууд орчуулга биш).
 * Эх сайт хаасан бол RSS тоймоор богино мэдээ бичнэ. Нийтлэхгүй — засах хуудас руу шилжинэ.
 */
export async function createAiDraftFromWorld(fd: FormData) {
  const user = await requireRole(['admin']);
  const url = str(fd, 'url');
  const title = str(fd, 'title').slice(0, 255);
  const summary = str(fd, 'summary').slice(0, 1200);
  const source = str(fd, 'source').slice(0, 60);
  const transfer = str(fd, 'kind') === 'transfer';
  if (!title || !isKnownSourceUrl(url)) return flashRedirect('danger', 'Мэдээ буруу байна.', '/admin/world-news');
  if (!hasAiKey()) return flashRedirect('danger', 'ANTHROPIC_API_KEY тохируулаагүй байна.', '/admin/world-news');

  const existing = await scalar<number>('SELECT id FROM news WHERE content LIKE ? ORDER BY id DESC LIMIT 1', [`%${url}%`]);
  if (existing) redirect(`/admin/news/${existing}`);

  const article = await fetchArticleText(url);
  let draft;
  try {
    draft = await writeMongolianDraft({ title, url, sourceName: source, text: article ?? `${title}\n\n${summary}`, teaserOnly: !article });
  } catch (err) {
    console.error('[world-news ai]', aiErrorMessage(err));
    return flashRedirect('danger', `AI ноорог бичиж чадсангүй: ${aiErrorMessage(err)}`, '/admin/world-news');
  }

  const content = [
    draft.body,
    '',
    `Эх сурвалж: ${source} — ${url}`,
    article ? '' : '(Эх нийтлэлийг уншиж чадаагүй тул RSS тоймоор бичсэн — нийтлэхээсээ өмнө эх сурвалжтай тулгана уу.)',
  ].join('\n').trim();

  const { insertId } = await execute(
    `INSERT INTO news (title, season_id, category, excerpt, content, status, created_by) VALUES (?, NULL, ?, ?, ?, 'draft', ?)`,
    [draft.title, transfer ? 'transfer' : 'general', draft.summary || null, content, user.id],
  );
  revalidatePath('/admin/news');
  redirect(`/admin/news/${insertId}`);
}
