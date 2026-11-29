import { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { Book } from '../lib/types';
import { fallbackSpine, hashString } from '../lib/util';
import { progressOf } from '../lib/progress';
import { openBook } from '../lib/bookTransition';

export function spineSize(book: Pick<Book, 'title' | 'pages'>) {
  const h = hashString(book.title);
  const width = Math.round(Math.min(56, Math.max(24, (book.pages ?? 280) / 12)));
  const height = 132 + (h % 36);
  return { width, height };
}

/** One book standing on a shelf. Tapping pulls it out, tilts it toward you, then opens it. */
export function Spine({ book, readOnly, onOpen }: { book: Book; readOnly?: boolean; onOpen?: (b: Book) => void }) {
  const nav = useNavigate();
  const ref = useRef<HTMLButtonElement>(null);
  const controls = useAnimationControls();
  const { width, height } = spineSize(book);
  const color = book.spineColor ?? fallbackSpine(book.title);
  const fresh = book.source === 'manual' && Date.now() - new Date(book.dateAdded).getTime() < 6000;
  const progress = book.shelf === 'reading' ? progressOf(book) : 0;

  useEffect(() => {
    if (fresh) controls.start({ y: 0, opacity: 1, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 14, delay: 0.15 } });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async () => {
    if (onOpen) {
      await controls.start({ y: -26, rotateY: -32, scale: 1.08, transition: { duration: 0.22, ease: 'easeOut' } });
      onOpen(book); controls.start({ y: 0, rotateY: 0, scale: 1 });
      return;
    }
    if (readOnly) return;
    await controls.start({ y: -16, transition: { duration: 0.12, ease: 'easeOut' } });
    if (!openBook(book, ref.current, true)) nav(`/book/${book.id}`);
    setTimeout(() => controls.start({ y: 0, transition: { duration: 0 } }), 400);
  };

  return (
    <motion.button
      ref={ref}
      layout
      type="button"
      onClick={open}
      initial={fresh ? { y: -220, opacity: 0, rotate: -8 } : false}
      animate={controls}
      whileHover={{ y: -8 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 380, damping: 18 }}
      style={{ width, height, backgroundColor: color, transformPerspective: 600 }}
      className="spine relative shrink-0 rounded-[3px] text-[#f5e6c4] flex items-center justify-between py-2 overflow-hidden origin-bottom focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      aria-label={`${book.title}${book.authors[0] ? ` by ${book.authors[0]}` : ''}`}
    >
      <span className="spine-band absolute top-2 left-0 right-0" aria-hidden />
      <span className="spine-band absolute top-[14px] left-0 right-0 opacity-60" aria-hidden />
      <span className="font-serif font-semibold text-[12px] leading-tight line-clamp-2 px-[3px] mt-6 max-h-[calc(100%-56px)] text-ellipsis" style={{ fontSize: width < 30 ? 10 : 12 }}>
        {book.title}
      </span>
      <span className="text-[9px] tracking-wide opacity-80 mb-1 max-h-10 overflow-hidden">{book.authors[0]?.split(' ').pop()}</span>
      <span className="spine-band absolute bottom-2 left-0 right-0" aria-hidden />
      {progress > 0 && <span className="absolute left-0 bottom-0 w-[3px] bg-gold" style={{ height: `${progress * 100}%` }} aria-hidden />}
      {book.favourite && <span className="absolute top-[22px] text-[10px]" aria-hidden>★</span>}
    </motion.button>
  );
}
