import type { Book, ReadThrough } from './types';

export function activeRead(book: Book): ReadThrough | undefined {
  return [...book.reads].reverse().find((r) => r.status === 'reading');
}

/** 0..1 progress of the current read-through. */
export function progressOf(book: Book): number {
  if (book.shelf === 'read') return 1;
  const r = activeRead(book);
  if (!r) return 0;
  if (r.format === 'audiobook') {
    const total = r.totalSeconds ?? book.durationSeconds;
    return total ? Math.min(1, (r.progressSeconds ?? 0) / total) : 0;
  }
  if (r.format === 'ebook' && r.progressPercent != null) return r.progressPercent / 100;
  return book.pages ? Math.min(1, (r.progressPages ?? 0) / book.pages) : (r.progressPercent ?? 0) / 100;
}
