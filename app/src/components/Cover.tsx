import { useState } from 'react';
import type { Book } from '../lib/types';
import { fallbackSpine } from '../lib/util';

/** Book cover image, or a cloth-bound stand-in when no cover exists. */
export function Cover({ book, className = '', large = false, eager = false }: { book: Pick<Book, 'title' | 'authors' | 'coverUrl' | 'spineColor'>; className?: string; large?: boolean; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = large ? book.coverUrl?.replace('-M.jpg', '-L.jpg') : book.coverUrl;
  if (src && !failed) {
    return <img data-cover src={src} alt={`Cover of ${book.title}`} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)}
      style={{ backgroundColor: book.spineColor ?? fallbackSpine(book.title) }}
      className={`object-cover rounded-[3px_8px_8px_3px] shadow-[4px_6px_14px_-4px_rgba(0,0,0,.5)] bg-ink/10 ${className}`} />;
  }
  const bg = book.spineColor ?? fallbackSpine(book.title);
  return (
    <div data-cover className={`relative overflow-hidden rounded-[3px_8px_8px_3px] shadow-[4px_6px_14px_-4px_rgba(0,0,0,.5)] flex flex-col justify-between p-[8%] text-[#f3e3bf] ${className}`}
      style={{ background: `linear-gradient(90deg, rgba(0,0,0,.35), rgba(255,255,255,.06) 8%, transparent 14%), ${bg}` }} role="img" aria-label={`Cover of ${book.title}`}>
      <div className="border border-[#d9b871]/60 absolute inset-[6%] rounded-sm pointer-events-none" />
      <p className={`font-serif font-semibold leading-tight relative ${large ? 'text-xl' : 'text-[11px]'} line-clamp-5 break-words hyphens-auto`}>{book.title}</p>
      <p className={`relative opacity-80 ${large ? 'text-sm' : 'text-[9px]'} line-clamp-2`}>{book.authors[0]}</p>
    </div>
  );
}
