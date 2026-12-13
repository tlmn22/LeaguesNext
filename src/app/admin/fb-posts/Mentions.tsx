'use client';

import { useState, useTransition } from 'react';
import type { Mention } from '@/lib/fb-posts';
import { saveFbLink } from './actions';

const KIND_LABEL = { league: 'Лиг', team: 'Баг', player: 'Тоглогч' } as const;

function Row({ m, canEdit }: { m: Mention; canEdit: boolean }) {
  const [url, setUrl] = useState(m.url);
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    start(async () => {
      const r = await saveFbLink(fd);
      if (!r.ok) return setErr(r.error ?? 'Алдаа');
      setUrl(r.url ?? null);
      setErr(null);
      setEditing(false);
    });
  }

  return (
    <li className="py-1.5 text-xs">
      <div className="flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wide text-muted w-12 shrink-0">{KIND_LABEL[m.kind]}</span>
        <span className={`font-medium truncate ${url ? 'text-ink' : 'text-ink2'}`}>{url ? `@${m.name}` : m.name}</span>
        {url && !editing && (
          <a href={url} target="_blank" rel="noopener" className="text-primary-ink hover:underline truncate" title={url}>
            FB ↗
          </a>
        )}
        {canEdit && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="ml-auto text-muted hover:text-primary shrink-0">
            {url ? 'засах' : '+ FB хаяг'}
          </button>
        )}
      </div>
      {editing && (
        <form action={submit} className="flex items-center gap-1.5 mt-1.5 pl-14">
          <input type="hidden" name="kind" value={m.kind} />
          <input type="hidden" name="id" value={m.id} />
          <input
            name="url"
            defaultValue={url ?? ''}
            autoFocus
            placeholder="facebook.com/... эсвэл @username (хоосон = устгах)"
            className="flex-1 min-w-0 bg-surface border border-line2 rounded-md px-2 py-1 text-xs focus:outline-none focus:border-primary"
          />
          <button disabled={pending} className="px-2 py-1 rounded-md border border-primary text-primary-ink text-xs disabled:opacity-50">
            {pending ? '...' : 'OK'}
          </button>
          <button type="button" onClick={() => { setEditing(false); setErr(null); }} className="text-muted text-xs px-1">✕</button>
        </form>
      )}
      {err && <div className="text-live mt-1 pl-14">{err}</div>}
    </li>
  );
}

export default function Mentions({ mentions, canEdit }: { mentions: Mention[]; canEdit: boolean }) {
  if (!mentions.length) return null;
  const tagged = mentions.filter((m) => m.url).length;
  return (
    <details className="mt-3 border-t border-line pt-2" open={tagged > 0}>
      <summary className="cursor-pointer text-xs font-medium text-ink2">
        Tag хийх ({tagged}/{mentions.length} FB хаягтай)
      </summary>
      <p className="text-[11px] text-muted mt-1">
        FB дээр хуулж тавьсан <b>@нэр</b>-ийг устгаад <b>@</b> гэж бичиж жагсаалтаас сонговол tag болно.
      </p>
      <ul className="divide-y divide-line">
        {mentions.map((m) => (
          <Row key={`${m.kind}:${m.id}`} m={m} canEdit={canEdit} />
        ))}
      </ul>
    </details>
  );
}
