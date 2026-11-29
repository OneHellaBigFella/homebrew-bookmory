import { createStore } from './store';
import type { Book } from './types';

export interface BookTransition {
  phase: 'idle' | 'opening' | 'closing';
  book?: Book;
  rect?: { left: number; top: number; width: number; height: number };
  fromSpine?: boolean;
  /** bumps on every request so repeated taps restart cleanly */
  seq: number;
}

export const bookTransition = createStore<BookTransition>({ phase: 'idle', seq: 0 });

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where we left the library, so closing a book lands back on the same shelf. */
export function rememberLibraryScroll() {
  if (location.pathname === '/') try { sessionStorage.setItem('libScroll', String(window.scrollY)); } catch { /* ignore */ }
}
export function takeLibraryScroll(): number {
  try { const y = Number(sessionStorage.getItem('libScroll') || 0); sessionStorage.removeItem('libScroll'); return y; } catch { return 0; }
}

/**
 * Open a book with the cover-swing animation, starting from the element that was tapped.
 * Returns false when animation is off (reduced motion), so the caller should just navigate.
 */
export function openBook(book: Book, el: Element | null, fromSpine = false): boolean {
  rememberLibraryScroll();
  if (reducedMotion() || !el) return false;
  if (book.coverUrl) { const img = new Image(); img.src = book.coverUrl; } // warm the cache for the flying cover
  const r = el.getBoundingClientRect();
  bookTransition.set({ phase: 'opening', book, fromSpine, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, seq: bookTransition.get().seq + 1 });
  return true;
}

/** Close the open book (reverse animation). Returns false if the caller should navigate itself. */
export function closeBook(book: Book): boolean {
  if (reducedMotion()) return false;
  const prev = bookTransition.get();
  const sameBook = prev.book?.id === book.id;
  bookTransition.set({ phase: 'closing', book, rect: sameBook ? prev.rect : undefined, fromSpine: sameBook ? prev.fromSpine : false, seq: prev.seq + 1 });
  return true;
}
