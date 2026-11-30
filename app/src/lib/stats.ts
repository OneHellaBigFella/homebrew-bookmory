import type { Book, Format } from './types';

export interface YearStats {
  finished: Book[];
  pages: number;
  audioSeconds: number;
  audioMissing: number; // finished audiobooks we don't know the length of
  minutesLogged: number;
  byMonth: number[];
  byFormat: Record<Format, number>;
  avgRating?: number;
  topTags: [string, number][];
}

export function yearsWithReads(books: Book[]) {
  const ys = new Set<number>([new Date().getFullYear()]);
  books.forEach((b) => b.reads.forEach((r) => r.finishedAt && ys.add(Number(r.finishedAt.slice(0, 4)))));
  return [...ys].sort((a, b) => b - a);
}

export function statsFor(books: Book[], year: number | 'all'): YearStats {
  // All-time counts undated finished reads too (e.g. Goodreads rows without a "Date Read").
  const inYear = (d?: string) => year === 'all' || (!!d && d.startsWith(String(year)));
  const finished: Book[] = [];
  const byMonth = Array(12).fill(0);
  const byFormat: Record<Format, number> = { hardcover: 0, paperback: 0, ebook: 0, audiobook: 0 };
  let pages = 0, audioSeconds = 0, minutesLogged = 0, audioMissing = 0;
  const tags = new Map<string, number>();
  for (const b of books) {
    const reads = b.reads.filter((r) => r.status === 'finished' && inYear(r.finishedAt));
    if (reads.length) finished.push(b);
    for (const r of reads) {
      if (r.finishedAt) byMonth[Number(r.finishedAt.slice(5, 7)) - 1]++;
      byFormat[r.format]++;
      if (r.format === 'audiobook') {
        const len = r.totalSeconds ?? b.durationSeconds;
        if (len) audioSeconds += len; else audioMissing++;
      } else pages += b.pages ?? 0;
    }
    // Listening in progress counts too.
    for (const r of b.reads) {
      if (r.status === 'reading' && r.format === 'audiobook' && r.progressSeconds && (year === 'all' || year === new Date().getFullYear())) audioSeconds += r.progressSeconds;
    }
    if (reads.length) b.tags.forEach((t) => tags.set(t, (tags.get(t) ?? 0) + 1));
    minutesLogged += b.sessions.filter((s) => inYear(s.date)).reduce((a, s) => a + s.minutes, 0);
  }
  const rated = finished.filter((b) => b.rating);
  return {
    finished, pages, audioSeconds, audioMissing, minutesLogged, byMonth, byFormat,
    avgRating: rated.length ? rated.reduce((a, b) => a + b.rating!, 0) / rated.length : undefined,
    topTags: [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}
