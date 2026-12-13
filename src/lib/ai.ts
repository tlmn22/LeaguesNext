import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

// Claude — FB пост, дэлхийн мэдээний орчуулга, мэдээний ноорог. Түлхүүр: ANTHROPIC_API_KEY (.env.local / Vercel).
// Үр дүн бүр НООРОГ — хүн уншиж засаад нийтэлнэ. Ямар ч зүйл автоматаар нийтлэгдэхгүй.
const MODEL = 'claude-opus-5-5';
// Аюулгүй байдлын шүүлтүүр татгалзвал API өөр загвараар дахин оролдоно
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };

export const hasAiKey = () => !!process.env.ANTHROPIC_API_KEY?.trim();

let client: Anthropic | null = null;
function ai(): Anthropic {
  if (!hasAiKey()) throw new Error('ANTHROPIC_API_KEY тохируулаагүй байна.');
  client ??= new Anthropic();
  return client;
}

export class AiRefusalError extends Error {}

/** Хэрэглэгчид харуулах алдааны текст */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof AiRefusalError) return 'Claude энэ хүсэлтээс татгалзлаа.';
  if (err instanceof Anthropic.AuthenticationError) return 'API түлхүүр буруу байна.';
  if (err instanceof Anthropic.RateLimitError) return 'Хэт олон хүсэлт — түр хүлээгээд дахин оролдоно уу.';
  if (err instanceof Anthropic.APIError) return `Claude API алдаа (${err.status ?? '?'}).`;
  return err instanceof Error ? err.message : String(err);
}

// ── 1. FB пост ─────────────────────────────────────────────────────────────────

const FbPost = z.object({ text: z.string() });

const FB_SYSTEM = `You write Facebook posts for Lig.mn, a Mongolian site with results, standings and box-score stats for Mongolian basketball leagues.

You get FACTS (JSON) and a TEMPLATE post that already contains the correct numbers. Write one better post in natural, lively Mongolian (Cyrillic) for Mongolian basketball fans.

Rules:
- Use only the facts given. Never invent numbers, records, ranks, players, quotes, injuries or events. If a fact is not given, do not mention it.
- "Highest of the season" type claims only when the facts say so, and always scoped to this season.
- Keep player, team and league names exactly as written. Never attach a Mongolian case suffix to a name, with or without a hyphen ("Г.Болд-ын", "Ундаргын" are wrong). Put the suffix on a common noun instead: "Ундарга баг|ийн", "Г.Болд тоглогч|ийн", "99:84 харьцаатай", or rephrase so the name stays in its base form.
- Write plain, natural sports Mongolian; avoid odd or forced slang.
- Every @mention in the template (e.g. "@Ундарга") must appear once in your post, written exactly the same.
- Keep every URL from the template exactly as it is, on its own line.
- Length: about 4–10 lines. A strong hook in the first line, a few emojis (not on every line), one clear call to action (a question or "see the full stats").
- End with the hashtags from the template (you may reorder; always keep #LigMN).
- Plain text only, no markdown (no **bold**, no headings).`;

/** Загвар постыг Claude-оор дахин бичнэ. Буцаах: постын текст */
export async function writeFbPost(facts: unknown, template: string): Promise<string> {
  const response = await ai().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    ...FALLBACK,
    output_config: { effort: 'low', format: betaZodOutputFormat(FbPost) },
    system: FB_SYSTEM,
    messages: [{ role: 'user', content: `<facts>\n${JSON.stringify(facts, null, 2)}\n</facts>\n\n<template>\n${template}\n</template>` }],
  });
  if (response.stop_reason === 'refusal') throw new AiRefusalError('refused');
  const text = response.parsed_output?.text.trim();
  if (!text) throw new Error('Claude хоосон хариу өглөө.');
  return text.slice(0, 5000);
}

// ── 2. Дэлхийн мэдээний гарчиг ─────────────────────────────────────────────────

const HeadlineBatch = z.object({
  items: z.array(z.object({ id: z.number(), title_mn: z.string(), gist_mn: z.string() })),
});

const HEADLINE_SYSTEM = `You translate basketball news headlines (NBA, EuroLeague and other European basketball) into Mongolian for a Mongolian basketball site's editor.
For every item return:
- title_mn: a natural Mongolian headline (Cyrillic). Keep player, team, league and competition names in their original Latin spelling.
- gist_mn: one short Mongolian sentence saying what the story is about, based only on the given title and teaser. Do not add facts.
Return exactly one entry per input id.`;

export type HeadlineInput = { id: number; title: string; teaser: string };

export async function translateHeadlines(items: HeadlineInput[]): Promise<Map<number, { titleMn: string; gistMn: string }>> {
  const out = new Map<number, { titleMn: string; gistMn: string }>();
  if (!items.length) return out;
  const response = await ai().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: 'low', format: betaZodOutputFormat(HeadlineBatch) },
    system: HEADLINE_SYSTEM,
    messages: [{ role: 'user', content: JSON.stringify(items.map((i) => ({ id: i.id, title: i.title, teaser: i.teaser.slice(0, 400) }))) }],
  });
  if (response.stop_reason === 'refusal') throw new AiRefusalError('refused');
  for (const it of response.parsed_output?.items ?? []) out.set(it.id, { titleMn: it.title_mn.slice(0, 300), gistMn: it.gist_mn.slice(0, 600) });
  return out;
}

// ── 3. Монгол мэдээний ноорог ──────────────────────────────────────────────────

const Draft = z.object({ title: z.string(), summary: z.string(), body: z.string() });
export type MongolianDraft = z.infer<typeof Draft>;

const DRAFT_SYSTEM = `You are an editor at Lig.mn, a Mongolian basketball site.
From a foreign basketball news article (or only its teaser, when the full text is unavailable), write an ORIGINAL Mongolian news post for Mongolian fans.

Rules:
- Write in your own words in natural Mongolian (Cyrillic). Do not translate sentence by sentence and do not reproduce the article's structure; report the key facts concisely. Aim for 120–300 words, clearly shorter than the source. If you only have a teaser, write a short 60–120 word item and do not pad it.
- Use only facts stated in the source. If something is unclear, leave it out rather than guess. Keep every number exactly as in the source.
- Quotes: at most one or two short quotes, translated into Mongolian and attributed to the speaker.
- Keep player, team, league and competition names in their original Latin spelling.
- Where it helps, add one sentence of context for Mongolian readers, clearly as context, not as a claim from the source.
- body: plain text paragraphs separated by one blank line. No markdown, no headings, no bullet symbols. Do not add a source line; the site adds it.
- summary: one or two sentences (max 300 characters) for the news card.
- title: a clear Mongolian headline (max 120 characters).`;

export async function writeMongolianDraft(input: { title: string; url: string; sourceName: string; text: string; teaserOnly: boolean }): Promise<MongolianDraft> {
  const response = await ai().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: 'medium', format: betaZodOutputFormat(Draft) },
    system: DRAFT_SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          `Source: ${input.sourceName} (${input.url})`,
          `Original title: ${input.title}`,
          input.teaserOnly ? 'Only the teaser is available:' : 'Article text:',
          '<article>',
          input.text,
          '</article>',
        ].join('\n'),
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new AiRefusalError('refused');
  const d = response.parsed_output;
  if (!d) throw new Error('Claude ноорог буцаасангүй.');
  return { title: d.title.trim().slice(0, 255), summary: d.summary.trim().slice(0, 500), body: d.body.trim() };
}
