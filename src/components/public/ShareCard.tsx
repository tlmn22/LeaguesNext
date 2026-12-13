'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react';

export type ShareAvg = {
  gp: number; pts: number; reb: number; ast: number; stl: number; mpg: string;
  fg_pct: number; t3_pct: number; ft_pct: number;
  blk?: number;
};

type Props = {
  ac: string;
  playerName: string;
  /** Нэрийг хоёр мөрөөр харуулахад (овог жижиг, нэр том) */
  lastName?: string;
  firstName?: string;
  fileBase: string;
  photo: string | null;
  initial: string;
  leagueName: string;
  seasonName: string;
  teamName: string | null;
  teamLogo?: string | null;
  position: string | null;
  jersey: string | null;
  avg: ShareAvg;
  variant?: 'button' | 'link';
};

// Сошиал сүлжээний стандарт хэмжээ (px) — зураг яг энэ хэмжээгээр гарна
const FORMATS = {
  feed: { w: 1080, h: 1350, label: 'Пост 4:5' },
  story: { w: 1080, h: 1920, label: 'Story 9:16' },
} as const;
type Format = keyof typeof FORMATS;

const DISPLAY = 'var(--font-oswald), Oswald, "Arial Narrow", sans-serif';
const SANS = 'var(--font-manrope), Manrope, system-ui, sans-serif';

/** #rrggbb → rgba() */
function alpha(hex: string, a: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(232,96,28,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
const fmt = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(1));

/**
 * Зураг болгох карт. html2canvas inline style-г хамгийн найдвартай дүрсэлдэг тул бүх загвар inline.
 * Нэг компонентыг preview (transform: scale) болон татах (бодит хэмжээ, дэлгэцийн гадна) хоёуланд ашиглана.
 */
export function ShareCardImage({ p, format }: { p: Props; format: Format }) {
  const { w, h } = FORMATS[format];
  const story = format === 'story';
  const ac = p.ac;
  const avg = p.avg;
  const last = p.lastName ?? p.playerName.split(' ').slice(0, -1).join(' ');
  const first = p.firstName ?? p.playerName.split(' ').slice(-1)[0];
  // Нэрийг нэг мөрөнд багтаана: боломжит өргөн ≈ 620px, Oswald том үсэг ≈ 0.58em
  const nameSize = Math.max(56, Math.min(132, Math.floor(620 / (Math.max(first.length, 1) * 0.58))));

  const secondary: [string, string][] = [
    [fmt(avg.reb), 'САМБАР'],
    [fmt(avg.ast), 'ДАМЖУУЛАЛТ'],
    [fmt(avg.stl), 'ТАСЛАЛТ'],
    ...(avg.blk != null ? [[fmt(avg.blk), 'ХААЛТ'] as [string, string]] : []),
  ];
  const shooting: [number, string][] = [
    [avg.fg_pct, 'FG%'],
    [avg.t3_pct, '3P%'],
    [avg.ft_pct, 'FT%'],
  ];

  return (
    <div
      style={{
        width: w, height: h, position: 'relative', overflow: 'hidden', fontFamily: SANS, color: '#fff',
        background: `linear-gradient(160deg, #0b1220 0%, #111a2e 55%, ${alpha(ac, 0.55)} 140%)`,
        display: 'flex', flexDirection: 'column', padding: story ? '120px 80px 110px' : '72px 80px 64px', boxSizing: 'border-box',
      }}
    >
      {/* Чимэглэл: налуу өнгөт зурвас + том дугаар */}
      <div style={{ position: 'absolute', top: -200, right: -260, width: 760, height: 760, borderRadius: '50%', background: alpha(ac, 0.22) }} />
      <div style={{ position: 'absolute', top: 0, left: 0, width: 18, height: h, background: ac }} />
      {p.jersey && (
        <div
          style={{
            position: 'absolute', right: 40, top: story ? 300 : 150, fontFamily: DISPLAY, fontWeight: 700,
            fontSize: 620, lineHeight: 0.8, color: 'rgba(255,255,255,0.045)', letterSpacing: -20,
          }}
        >
          {p.jersey}
        </div>
      )}

      {/* Толгой */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          {p.teamLogo ? (
            <img src={p.teamLogo} crossOrigin="anonymous" alt="" style={{ width: 84, height: 84, borderRadius: 18, objectFit: 'cover', background: '#fff' }} />
          ) : null}
          <div>
            <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 600, letterSpacing: 3, textTransform: 'uppercase', color: '#fff', lineHeight: 1.1 }}>{p.leagueName}</div>
            <div style={{ fontSize: 26, fontWeight: 600, color: '#94a3b8', marginTop: 4 }}>{p.seasonName}</div>
          </div>
        </div>
        <div style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600, letterSpacing: 2, color: '#cbd5e1' }}>
          LIG<span style={{ color: ac }}>.MN</span>
        </div>
      </div>

      {/* Тоглогч */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 40, marginTop: story ? 180 : 52, position: 'relative' }}>
        {p.photo ? (
          <img src={p.photo} crossOrigin="anonymous" alt="" style={{ width: 230, height: 270, borderRadius: 28, objectFit: 'cover', border: `6px solid ${ac}`, flexShrink: 0 }} />
        ) : (
          <div style={{ width: 230, height: 270, borderRadius: 28, background: alpha(ac, 0.18), border: `6px solid ${ac}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: 150, fontWeight: 700, color: ac, flexShrink: 0 }}>
            {p.initial}
          </div>
        )}
        <div style={{ minWidth: 0, paddingBottom: 6 }}>
          {last && <div style={{ fontSize: 40, fontWeight: 600, color: '#cbd5e1', marginBottom: 6 }}>{last}</div>}
          <div style={{ fontFamily: DISPLAY, fontSize: nameSize, fontWeight: 700, lineHeight: 0.95, textTransform: 'uppercase', letterSpacing: 1, whiteSpace: 'nowrap' }}>{first}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 22, flexWrap: 'wrap' }}>
            {p.jersey && <span style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600, padding: '6px 18px', borderRadius: 12, background: ac, color: '#fff' }}>#{p.jersey}</span>}
            {p.position && <span style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600, padding: '6px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.12)', color: '#fff' }}>{p.position}</span>}
            {p.teamName && <span style={{ fontSize: 28, fontWeight: 700, color: '#cbd5e1' }}>{p.teamName}</span>}
          </div>
        </div>
      </div>

      {/* Гол тоо: оноо */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28, marginTop: story ? 150 : 46, position: 'relative' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: story ? 250 : 220, fontWeight: 700, lineHeight: 0.8, color: '#fff', letterSpacing: -4 }}>{fmt(avg.pts)}</div>
        <div style={{ paddingBottom: 14 }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 52, fontWeight: 700, color: ac, letterSpacing: 2, lineHeight: 1 }}>PPG</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#94a3b8', marginTop: 8 }}>дундаж оноо</div>
        </div>
      </div>

      {/* Бусад дундаж */}
      <div style={{ display: 'flex', marginTop: story ? 90 : 40, position: 'relative', borderTop: '2px solid rgba(255,255,255,0.12)', borderBottom: '2px solid rgba(255,255,255,0.12)' }}>
        {secondary.map(([v, l], i) => (
          <div key={l} style={{ flex: 1, padding: story ? '28px 0' : '22px 0', textAlign: 'center', borderLeft: i ? '2px solid rgba(255,255,255,0.12)' : 'none' }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 76, fontWeight: 700, lineHeight: 1 }}>{v}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#94a3b8', letterSpacing: 2, marginTop: 10 }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Шидэлт */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: story ? 22 : 14, marginTop: story ? 90 : 34, position: 'relative' }}>
        {shooting.map(([v, l]) => (
          <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
            <div style={{ width: 96, fontFamily: DISPLAY, fontSize: 32, fontWeight: 600, color: '#cbd5e1' }}>{l}</div>
            <div style={{ flex: 1, height: 18, borderRadius: 9, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(0, Math.min(100, Number(v) || 0))}%`, height: 18, borderRadius: 9, background: ac }} />
            </div>
            <div style={{ width: 150, textAlign: 'right', fontFamily: DISPLAY, fontSize: 40, fontWeight: 700 }}>{fmt(v)}%</div>
          </div>
        ))}
      </div>

      {/* Хөл */}
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', fontSize: 26, fontWeight: 700, color: '#94a3b8' }}>
        <div>
          <span style={{ color: '#fff' }}>{avg.gp}</span> тоглолт · <span style={{ color: '#fff' }}>{avg.mpg}</span> мин/тоглолт
        </div>
        <div style={{ color: '#cbd5e1' }}>Lig.mn</div>
      </div>
    </div>
  );
}

export default function ShareCard(props: Props) {
  const { ac } = props;
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>('feed');
  const [busy, setBusy] = useState<'' | 'dl' | 'share'>('');
  const [status, setStatus] = useState('');
  const captureRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(320);

  // Preview-ийг модалын өргөнд яг багтаана (scroll гарахгүй)
  useEffect(() => {
    if (!open || !boxRef.current) return;
    const el = boxRef.current;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    setBoxW(el.clientWidth);
    return () => ro.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const { w, h } = FORMATS[format];
  // Story өндөр тул preview-г дэлгэцийн өндөрт багтаана
  const maxPreviewH = typeof window !== 'undefined' ? window.innerHeight * 0.58 : 600;
  const scale = Math.min(boxW / w, maxPreviewH / h);

  async function render(): Promise<HTMLCanvasElement> {
    setStatus('Зураг үүсгэж байна...');
    if (document.fonts?.ready) await document.fonts.ready;
    const html2canvas = (await import('html2canvas')).default;
    // Карт аль хэдийн 1080px — scale 1 хангалттай
    return html2canvas(captureRef.current!, { scale: 1, width: w, height: h, useCORS: true, backgroundColor: '#0b1220', logging: false });
  }

  const fileName = `${props.fileBase}_${format}.png`;

  async function download() {
    setBusy('dl');
    try {
      const canvas = await render();
      const a = document.createElement('a');
      a.download = fileName;
      a.href = canvas.toDataURL('image/png');
      a.click();
      setStatus('✅ Татагдлаа!');
    } catch {
      setStatus('❌ Алдаа гарлаа.');
    }
    setBusy('');
  }

  async function share() {
    setBusy('share');
    try {
      const canvas = await render();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('blob');
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${props.playerName} — Stat`,
          text: `${props.playerName} | ${props.seasonName} | Lig.mn`,
          files: [file],
        });
        setStatus('✅ Амжилттай!');
      } else {
        const a = document.createElement('a');
        a.download = file.name;
        a.href = URL.createObjectURL(blob);
        a.click();
        setStatus('📥 Татагдлаа (энэ браузер Share дэмжихгүй)');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus('❌ Алдаа: ' + (e as Error).message);
    }
    setBusy('');
  }

  const trigger =
    props.variant === 'link' ? (
      <button type="button" onClick={() => setOpen(true)} className="hidden sm:flex items-center gap-1.5 text-primary-ink hover:text-primary">
        <span className="material-icons-round text-sm">share</span> Share
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm text-white transition-opacity hover:opacity-90"
        style={{ background: ac }}
      >
        <span className="material-icons-round text-base">share</span> Stat share
      </button>
    );

  return (
    <>
      {trigger}
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,.8)' }}
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Stat share"
        >
          <div className="bg-raise rounded-2xl shadow-2xl max-w-md w-full p-5 sm:p-6 max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl uppercase">Stat Share</h3>
              <button type="button" onClick={() => setOpen(false)} className="p-2 rounded-full hover:bg-line transition-colors" aria-label="Хаах">
                <span className="material-icons-round">close</span>
              </button>
            </div>

            <div className="flex gap-1 p-1 mb-4 rounded-xl bg-line/60">
              {(Object.keys(FORMATS) as Format[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${format === f ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                  {FORMATS[f].label}
                </button>
              ))}
            </div>

            {/* Preview — бодит 1080px картыг жижигрүүлж харуулна */}
            <div ref={boxRef} className="w-full flex justify-center">
              <div className="rounded-xl overflow-hidden shadow-lg" style={{ width: w * scale, height: h * scale }}>
                <div style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                  <ShareCardImage p={props} format={format} />
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-5">
              <button
                type="button"
                disabled={!!busy}
                onClick={download}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white transition-all hover:opacity-90 disabled:opacity-60"
                style={{ background: ac }}
              >
                <span className={`material-icons-round text-base ${busy === 'dl' ? 'animate-spin' : ''}`}>{busy === 'dl' ? 'refresh' : 'download'}</span>
                {busy === 'dl' ? '' : 'Татах'}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={share}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm border-2 transition-all hover:opacity-80 disabled:opacity-60"
                style={{ borderColor: ac, color: ac }}
              >
                <span className={`material-icons-round text-base ${busy === 'share' ? 'animate-spin' : ''}`}>{busy === 'share' ? 'refresh' : 'share'}</span> Share
              </button>
            </div>
            <div className="text-center text-xs text-muted mt-2 min-h-4">{status || `${w}×${h} PNG`}</div>
          </div>

          {/* Татах хувилбар — бодит хэмжээгээр, дэлгэцийн гадна (html2canvas transform-ийг муу дүрсэлдэг) */}
          <div aria-hidden="true" style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
            <div ref={captureRef}>
              <ShareCardImage p={props} format={format} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
