'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import type { PostKind } from '@/lib/fb-posts';
import { createNewsFromIdea } from './news-actions';
import { rewriteIdeaWithAi } from './ai-actions';

const BTN_SM =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors';

function NewsButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${BTN_SM} border-line2 text-ink2 hover:border-primary hover:text-ink disabled:opacity-50`} title="Энэ текстээр сайтын мэдээний ноорог үүсгэнэ">
      <span className="material-icons-round text-sm" aria-hidden="true">{pending ? 'hourglass_top' : 'newspaper'}</span>
      {pending ? 'Үүсгэж байна...' : 'Мэдээ болгох'}
    </button>
  );
}

export default function PostCard({ caption, title, seasonId, kind, ideaId, days, aiEnabled }: {
  caption: string; title: string; seasonId: number; kind: PostKind; ideaId: string; days: number; aiEnabled: boolean;
}) {
  const [text, setText] = useState(caption);
  const [copied, setCopied] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<{ ok: boolean; msg: string } | null>(null);
  const edited = text !== caption;

  async function rewrite() {
    setAiBusy(true);
    setAiNote(null);
    try {
      const r = await rewriteIdeaWithAi(ideaId, days);
      if (r.ok) {
        setText(r.text);
        setAiNote({ ok: true, msg: 'Claude бичлээ — тоо, нэрийг шалгаад нийтлээрэй.' });
      } else setAiNote({ ok: false, msg: r.error });
    } catch {
      setAiNote({ ok: false, msg: 'Сервертэй холбогдож чадсангүй.' });
    }
    setAiBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Хуучин браузер / http — textarea-аас сонгож хуулна
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(18, Math.max(6, text.split('\n').length + 1))}
        className="w-full bg-raise/50 border border-line2 rounded-lg px-3 py-2.5 text-sm text-ink leading-relaxed focus:outline-none focus:border-primary resize-y"
      />
      <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
        <span className="text-[11px] text-muted">{text.length} тэмдэгт{edited ? ' · засварласан' : ''}</span>
        <div className="flex items-center gap-2 flex-wrap">
          {edited && (
            <button type="button" onClick={() => { setText(caption); setAiNote(null); }} className={`${BTN_SM} border-line2 text-ink2 hover:border-primary`}>
              <span className="material-icons-round text-sm" aria-hidden="true">undo</span> Анхны
            </button>
          )}
          {aiEnabled && (
            <button type="button" onClick={rewrite} disabled={aiBusy} className={`${BTN_SM} border-line2 text-ink2 hover:border-primary hover:text-ink disabled:opacity-50`} title="Claude энэ постыг бодит датаас дахин бичнэ">
              <span className={`material-icons-round text-sm ${aiBusy ? 'animate-spin' : ''}`} aria-hidden="true">{aiBusy ? 'progress_activity' : 'auto_awesome'}</span>
              {aiBusy ? 'Бичиж байна...' : 'AI-аар бичих'}
            </button>
          )}
          {/* Засварласан текстээр мэдээний ноорог үүсгэнэ — @, хэштэгийг сервер дээр цэвэрлэнэ */}
          <form action={createNewsFromIdea}>
            <input type="hidden" name="title" value={title} />
            <input type="hidden" name="season_id" value={seasonId} />
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="idea_id" value={ideaId} />
            <input type="hidden" name="days" value={days} />
            <input type="hidden" name="caption" value={text} />
            <NewsButton />
          </form>
          <button
            type="button"
            onClick={copy}
            className={`${BTN_SM} ${copied ? 'border-open text-open bg-open/10' : 'border-primary text-primary-ink hover:bg-primary/10'}`}
          >
            <span className="material-icons-round text-sm" aria-hidden="true">{copied ? 'check' : 'content_copy'}</span>
            {copied ? 'Хуулагдлаа' : 'Хуулах'}
          </button>
        </div>
      </div>
      {aiNote && <div className={`text-[11px] mt-1.5 ${aiNote.ok ? 'text-open' : 'text-live'}`}>{aiNote.msg}</div>}
    </div>
  );
}
