import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Book } from '../lib/types';
import { openBook } from '../lib/bookTransition';

/** A link to a book that plays the cover-opening transition from its cover image. */
export function BookLink({ book, className, children }: { book: Book; className?: string; children: ReactNode }) {
  const nav = useNavigate();
  return (
    <Link to={`/book/${book.id}`} className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        const el = (e.currentTarget as HTMLElement).querySelector('[data-cover]') ?? e.currentTarget;
        if (!openBook(book, el)) nav(`/book/${book.id}`);
      }}>
      {children}
    </Link>
  );
}
