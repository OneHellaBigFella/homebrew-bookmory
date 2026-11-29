import { useEffect, useRef } from 'react';
import { useAnimate } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { bookTransition } from '../lib/bookTransition';
import { Cover } from './Cover';

const EASE = [0.3, 0.7, 0.2, 1] as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A book that flies out of the shelf, turns to face you, swings its cover open,
 * and grows its first page into the book's detail screen (and the reverse on close).
 */
export function BookOpenOverlay() {
  const t = bookTransition.use();
  const nav = useNavigate();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (t.phase === 'idle' || !t.book || !scope.current) return;
    let alive = true;
    const book = t.book;
    const el = scope.current;
    const show = (on: boolean) => { if (wrap.current) { wrap.current.style.visibility = on ? 'visible' : 'hidden'; wrap.current.style.pointerEvents = on ? 'auto' : 'none'; } };
    const vw = window.innerWidth, vh = window.innerHeight;
    const W = Math.min(220, vw * 0.42), H = W * 1.5;
    const closed = { left: (vw - W) / 2, top: (vh - H) / 2 - 24, width: W, height: H };
    const spread = { ...closed, left: vw / 2 - W * 0.08 }; // right page roughly centred, open cover to its left
    // Grow into the app's content column (max-w-xl = 576px): full screen on phones, a tall page on desktop.
    const colW = Math.min(vw, 576);
    const full = { left: (vw - colW) / 2, top: 0, width: colW, height: vh };
    const r = t.rect;
    const startTilt = t.fromSpine ? 78 : 0;

    // While pages swap underneath, keep the document tall enough that the current
    // scroll position stays valid (otherwise fixed elements jump on mobile).
    const lockHeight = () => { document.body.style.minHeight = `${document.documentElement.scrollHeight}px`; };
    const unlockHeight = () => { document.body.style.minHeight = ''; };

    const run = async () => {
      show(true);
      if (t.phase === 'opening') {
        await animate(el, { ...(r ?? closed), rotateY: startTilt, opacity: 1, borderRadius: '3px 8px 8px 3px' }, { duration: 0 });
        await animate('.bo-cover', { rotateY: 0 }, { duration: 0 });
        await animate('.bo-text', { opacity: 0 }, { duration: 0 });
        // 1. out of the shelf, face-out, slight tilt toward you
        await animate(el, { ...closed, rotateY: -14 }, { duration: 0.3, ease: EASE });
        if (!alive) return;
        // 2. cover swings open; the detail page starts mounting underneath
        lockHeight();
        nav(`/book/${book.id}`);
        animate('.bo-text', { opacity: 1 }, { duration: 0.25, delay: 0.12 });
        animate(el, { ...spread, rotateY: 0 }, { duration: 0.45, ease: 'easeInOut' });
        await animate('.bo-cover', { rotateY: -178 }, { duration: 0.45, ease: 'easeInOut' });
        if (!alive) return;
        // 3. the page grows into the screen (the open cover slides off to the left with it).
        // No opacity on 3D parts: fading flattens them and the cover's back face would show through.
        animate('.bo-text', { opacity: 0 }, { duration: 0.2 });
        await animate(el, { ...full, borderRadius: '0px' }, { duration: 0.3, ease: EASE });
        await animate(el, { opacity: 0 }, { duration: 0.18 });
      } else {
        // closing: the page shrinks back into the book and the cover swings shut
        await animate(el, { ...full, rotateY: 0, opacity: 0, borderRadius: '0px' }, { duration: 0 });
        await animate('.bo-cover', { rotateY: -178 }, { duration: 0 });
        await animate('.bo-text', { opacity: 0 }, { duration: 0 });
        await animate(el, { opacity: 1 }, { duration: 0.14 });
        animate('.bo-text', { opacity: 1 }, { duration: 0.25, delay: 0.1 });
        await animate(el, { ...spread, borderRadius: '3px 8px 8px 3px' }, { duration: 0.3, ease: EASE });
        if (!alive) return;
        lockHeight();
        if (window.history.state?.idx > 0) nav(-1); else nav('/');
        animate('.bo-text', { opacity: 0 }, { duration: 0.2 });
        animate(el, { ...closed, rotateY: -14 }, { duration: 0.4, ease: 'easeInOut' });
        await animate('.bo-cover', { rotateY: 0 }, { duration: 0.4, ease: 'easeInOut' });
        if (!alive) return;
        await wait(120); // let the shelf render
        if (r) await animate(el, { ...r, rotateY: startTilt }, { duration: 0.3, ease: EASE });
        await animate(el, { opacity: 0, scale: r ? 1 : 0.85 }, { duration: 0.18 });
        await animate(el, { scale: 1 }, { duration: 0 });
      }
      unlockHeight();
      if (alive) { show(false); bookTransition.set({ phase: 'idle' }); }
    };
    run().catch(() => { unlockHeight(); show(false); bookTransition.set({ phase: 'idle' }); });
    return () => { alive = false; unlockHeight(); };
  }, [t.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const book = t.book;
  return (
    <div ref={wrap} data-book-overlay className="fixed inset-0 z-[60]" style={{ perspective: 1600, visibility: 'hidden', pointerEvents: 'none' }} aria-hidden>
      <div ref={scope} className="absolute" style={{ transformStyle: 'preserve-3d', transformOrigin: 'left center', opacity: 0 }}>
        {/* The page block: cream paper with page edges along the fore-edge */}
        <div className="absolute inset-0 overflow-hidden bg-card" style={{ borderRadius: 'inherit', boxShadow: '6px 10px 30px -10px rgba(0,0,0,.6), inset -6px 0 0 -2px rgba(0,0,0,.06)',
          backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,.14), rgba(0,0,0,0) 7%), repeating-linear-gradient(90deg, transparent 0 calc(100% - 6px), rgba(0,0,0,.07) calc(100% - 6px) calc(100% - 5px))' }}>
          {book && (
            <div key={book.id} className="bo-text absolute inset-0 flex flex-col items-center justify-center text-center px-[12%] gap-2">
              <span className="text-gold text-lg">❦</span>
              <p className="font-serif font-semibold text-ink leading-tight" style={{ fontSize: 'clamp(12px, 4.2vw, 22px)' }}>{book.title}</p>
              <p className="text-muted text-[11px] italic">{book.authors[0]}</p>
            </div>
          )}
        </div>
        {/* The cover: front shows the book's cover, back is the inside endpaper */}
        <div className="bo-cover absolute inset-0" style={{ transformOrigin: 'left center', transformStyle: 'preserve-3d' }}>
          <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
            {book && <Cover key={book.id} book={book} eager className="w-full h-full" />}
          </div>
          <div className="absolute inset-0 rounded-[8px_3px_3px_8px]" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden',
            background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,.08) 0 2px, transparent 3px) 0 0/14px 14px, ${book?.spineColor ?? '#5b3a29'}`,
            boxShadow: 'inset -10px 0 18px -8px rgba(0,0,0,.5)' }} />
        </div>
      </div>
    </div>
  );
}
