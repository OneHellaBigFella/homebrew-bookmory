import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { insightsFor } from '../insights';
import { canonTag, genresOf, hasCanonTag } from '../tags';
import { statsFor } from '../stats';
import { parseBookmoryXlsx, draftToBook } from '../imports';
import type { Book, ReadThrough } from '../types';

let n = 0;
const book = (o: Partial<Book> & { reads?: ReadThrough[] }): Book => ({
  id: `b${n++}`, title: `Book ${n}`, authors: ['A'], shelf: 'read', formats: ['paperback'], tags: [], reads: [], sessions: [], quotes: [],
  dateAdded: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z', ...o,
});
const fin = (finishedAt: string | undefined, startedAt?: string, format: ReadThrough['format'] = 'paperback'): ReadThrough => ({ id: `r${n++}`, format, status: 'finished', startedAt, finishedAt });
const dnf = (finishedAt?: string): ReadThrough => ({ id: `r${n++}`, format: 'paperback', status: 'dnf', finishedAt });

describe('tags', () => {
  it('merges duplicates and drops non-genres', () => {
    expect(canonTag('Nonfiction')).toBe('Non-Fiction');
    expect(canonTag('SelfHelp')).toBe('Self-Help');
    expect(canonTag('Self-Help')).toBe('Self-Help');
    expect(canonTag('MentalHealth')).toBe('Mental Health');
    expect(canonTag('philosophy')).toBe('Philosophy');
    expect(canonTag('FrenchLiterature')).toBe('French Literature');
    expect(genresOf(['Non-Fiction', 'Nonfiction', 'Audiobook', 'paused', '20thCentury', 'series: X, #1', 'Fiction', 'Horror', 'horror'])).toEqual(['Horror']);
    expect(hasCanonTag(['Nonfiction'], 'Non-Fiction')).toBe(true);
    expect(hasCanonTag(['series: Fiction, #1'], 'Fiction')).toBe(false);
  });
});

describe('insights', () => {
  const books = [
    book({ authors: ['Frank Herbert'], tags: ['Fiction', 'SciFi', 'Classics'], rating: 5, pages: 600, year: 1965, reads: [fin('2024-10-10', '2024-10-01')] }),
    book({ authors: ['Frank Herbert'], tags: ['Fiction', 'ScienceFiction'], rating: 4, pages: 400, year: 1969, reads: [fin('2024-11-05', '2024-10-20', 'audiobook')] }),
    book({ authors: ['frank herbert', 'Brian Herbert'], tags: ['Fiction', 'Sci-Fi'], rating: 3, pages: 500, year: 1976, reads: [fin('2025-01-15', '2025-01-10')] }),
    book({ authors: ['Ann Writer'], tags: ['Nonfiction', 'Psychology', 'Audiobook'], pages: 300, reads: [fin('2025-02-02', '2025-01-02', 'audiobook'), fin('2025-10-02', '2025-10-01', 'audiobook')] }),
    book({ authors: ['Ann Writer'], tags: ['Non-Fiction', 'Psychology'], rating: 2, pages: 200, year: 1990, reads: [fin('2025-03-03')] }),
    book({ authors: ['Zed'], tags: ['Non-Fiction', 'Psychology'], shelf: 'dnf', reads: [dnf('2025-04-04')] }),
    book({ authors: ['Zed'], tags: ['Horror'], shelf: 'dnf', reads: [dnf('2025-05-05')] }),
    book({ authors: ['Zed'], tags: ['Horror'], pages: 250, rating: 4.5, year: 2001, reads: [dnf('2024-01-01'), fin('2024-02-02', '2024-01-30')] }), // dropped, then finished
    book({ authors: ['Nobody'], tags: [], shelf: 'dnf', reads: [dnf()] }),
    book({ authors: ['Kid'], tags: ['Fiction'], shelf: 'want', reads: [] }),
  ];
  const all = insightsFor(books, 'all');

  it('counts books and reads', () => {
    expect(all.books).toBe(6); // 3 Herbert + 2 Ann + Zed's finished one
    expect(all.reads).toBe(7); // Ann's first book was read twice
  });
  it('ranks authors case-insensitively and credits co-authors', () => {
    expect(all.topAuthors[0]).toMatchObject({ label: 'Frank Herbert', value: 3 });
    expect(all.topAuthors.find((a) => a.label === 'Brian Herbert')?.value).toBe(1);
    expect(all.topAuthors[1]).toMatchObject({ label: 'Ann Writer', value: 2 });
  });
  it('merges genre aliases and ignores non-genres', () => {
    const sf = all.topGenres.find((g) => g.label === 'Sci-Fi');
    expect(sf?.value).toBe(3);
    expect(all.topGenres.map((g) => g.label)).not.toContain('Audiobook');
    expect(all.topGenres.map((g) => g.label)).not.toContain('Fiction');
    expect(all.topGenres.find((g) => g.label === 'Psychology')?.value).toBe(2);
  });
  it('finds dropped genres, ignoring books you later finished', () => {
    expect(all.droppedBooks).toBe(3);
    // Horror: 1 dropped + 1 finished = only 2 started, too few for a rate. Psychology: 1 of 3.
    expect(all.droppedGenres.map((g) => `${g.label}:${g.value}%:${g.note}`)).toEqual(['Psychology:33%:1 of 3 dropped']);
    expect(all.droppedList).toHaveLength(3);
    expect(all.droppedUntagged).toBe(1);
  });
  it('needs 3 rated books before ranking a genre by rating', () => {
    expect(all.ratedGenres.map((g) => g.label)).toEqual(['Sci-Fi']);
    expect(all.ratedGenres[0].value).toBe(4);
  });
  it('splits fiction and non-fiction', () => {
    expect(all.split).toEqual({ fiction: 3, nonfiction: 2, mixed: 0, untagged: 1 });
  });
  it('measures pace from start/finish dates', () => {
    // inclusive days: 10, 17, 6, 32, 2 (second read), 4 → sorted 2,4,6,10,17,32 → median 8
    expect(all.medianDays).toBe(8);
    expect(all.fastest?.days).toBe(2);
    expect(all.slowest?.days).toBe(32);
    expect(all.paceByFormat.find((p) => p.key === 'audiobook')).toMatchObject({ value: 17, note: '3 reads' }); // 17, 32, 2 days
    expect(all.paceByFormat.find((p) => p.key === 'hardcover')).toBeUndefined(); // needs 3+ reads of a format
  });
  it('builds the rating histogram', () => {
    expect(all.rated).toBe(5);
    expect(all.ratingHist[9]).toBe(1); // 5★
    expect(all.ratingHist[7]).toBe(1); // 4★
    expect(all.ratingHist[8]).toBe(1); // 4.5★
    expect(all.avgRating).toBeCloseTo((5 + 4 + 3 + 2 + 4.5) / 5);
    expect(all.lovedShare).toBeCloseTo(3 / 5);
  });
  it('builds the monthly rhythm', () => {
    expect(all.perYear).toEqual([[2024, 3], [2025, 4]]);
    expect(all.byMonth[9]).toBe(2); // October (2024 + 2025)
    expect(all.heat[1].months[1]).toBe(1);
  });
  it('scopes to a single year', () => {
    const y = insightsFor(books, 2025);
    expect(y.books).toBe(3); // Herbert #3 + Ann's two books
    expect(y.reads).toBe(4); // Ann's first book was read twice that year
    expect(y.droppedBooks).toBe(2);
    expect(y.droppedGenres.map((g) => `${g.label}:${g.value}%`)).toEqual(['Psychology:33%']); // 1 of 3 started that year
  });
  it('writes highlights only from supported data', () => {
    const texts = all.highlights.map((h) => h.text).join('\n');
    expect(texts).toContain('Frank Herbert');
    expect(texts).toContain('Sci-Fi');
    expect(insightsFor([], 'all').highlights).toEqual([]);
  });
  it('handles undated finished reads in all-time stats', () => {
    const b = [book({ reads: [fin(undefined)] })];
    expect(statsFor(b, 'all').finished).toHaveLength(1);
    expect(insightsFor(b, 'all').books).toBe(1);
    expect(insightsFor(b, 2025).books).toBe(0);
  });
});

const real = process.env.BOOKMORY_FILE;
describe.runIf(!!real && existsSync(real!))('real export', () => {
  it('produces sensible insights', () => {
    const books = parseBookmoryXlsx(readFileSync(real!)).map(draftToBook);
    const i = insightsFor(books, 'all');
    console.log('REAL', JSON.stringify({
      books: i.books, dropped: i.droppedBooks, authors: i.topAuthors.slice(0, 4).map((a) => `${a.label} ${a.value}`),
      genres: i.topGenres.map((g) => `${g.label} ${g.value}`), droppedGenres: i.droppedGenres.map((g) => `${g.label} ${g.value} ${g.note}`),
      rated: i.ratedGenres.map((g) => `${g.label} ${g.value} (${g.note})`), split: i.split, median: i.medianDays, pace: i.paceByFormat.map((p) => `${p.label} ${p.value} ${p.note}`),
      perYear: i.perYear, decades: i.decades.length, highlights: i.highlights.length,
    }));
    expect(i.books).toBeGreaterThan(100);
  });
});
