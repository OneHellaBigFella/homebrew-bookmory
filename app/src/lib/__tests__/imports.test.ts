import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseGoodreadsCsv, parseBookmoryXlsx, parseDuration } from '../imports';

const fx = (n: string) => fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url));

describe('Goodreads import', () => {
  const books = parseGoodreadsCsv(readFileSync(fx('goodreads-sample.csv'), 'utf8'));
  it('parses every row', () => expect(books).toHaveLength(3));
  it('cleans ISBNs, strips series and maps shelves', () => {
    const [hobbit, phm, dune] = books;
    expect(hobbit.title).toBe('The Hobbit');
    expect(hobbit.tags).toContain('series: The Lord of the Rings, #0');
    expect(hobbit.isbn13).toBe('9780618260300');
    expect(hobbit.shelf).toBe('read');
    expect(hobbit.rating).toBe(5);
    expect(hobbit.reads).toHaveLength(2);
    expect(hobbit.reads[1].finishedAt).toBe('2023-04-02');
    expect(hobbit.review).toBe('Great\nbook');
    expect(hobbit.notes).toBe('secret note');
    expect(hobbit.tags).toEqual(expect.arrayContaining(['favorites', 'fantasy']));
    expect(hobbit.year).toBe(1937);
    expect(phm.shelf).toBe('reading');
    expect(phm.formats).toEqual(['audiobook']);
    expect(phm.isbn13).toBeUndefined();
    expect(phm.rating).toBeUndefined();
    expect(dune.shelf).toBe('want');
    expect(dune.formats).toEqual(['ebook']);
  });
});

describe('Bookmory import', () => {
  const books = parseBookmoryXlsx(readFileSync(fx('bookmory-sample.xlsx')));
  it('parses every row', () => expect(books.map((b) => b.title)).toEqual(['Test Book One', 'Audio Thing', 'Ebook Pct', 'Gave Up Book', 'Someday']));
  it('handles multiple reading logs, purchases and tags', () => {
    const b = books[0];
    expect(b.shelf).toBe('read');
    expect(b.formats).toEqual(['hardcover']);
    expect(b.pages).toBe(1680);
    expect(b.year).toBe(1998);
    expect(b.publisher).toBe('Pub & Co');
    expect(b.reads).toHaveLength(2);
    expect(b.reads[0]).toMatchObject({ startedAt: '2021-01-11', finishedAt: '2021-01-14', status: 'finished' });
    expect(b.rating).toBe(4.5);
    expect(b.review).toBe('Loved it\n\nEven better');
    expect(b.sessions.map((s) => s.minutes)).toEqual([95, 11]);
    expect(b.tags).toEqual(['Fiction', 'Classics', 'Faves', 're-read']);
    expect(b.owned).toBe(true);
    expect(b.notes).toBe('Bought 2025-11-27 from Shop for $20.00\ngift');
  });
  it('maps statuses and formats', () => {
    const [, audio, ebook, dnf, want] = books;
    expect(audio).toMatchObject({ shelf: 'reading', formats: ['audiobook'], authors: ['B Writer', 'C Writer'] });
    expect(audio.reads[0]).toMatchObject({ status: 'reading', startedAt: '2026-01-14', totalSeconds: 51900 });
    expect(ebook.shelf).toBe('reading');
    expect(ebook.tags).toContain('paused');
    expect(ebook.pages).toBeUndefined();
    expect(dnf).toMatchObject({ shelf: 'dnf', rating: 1.5 });
    expect(want.shelf).toBe('want');
    expect(want.reads).toHaveLength(0);
    expect(want.rating).toBeUndefined();
  });
  it('parses durations', () => {
    expect(parseDuration('14h 25m')).toBe(51900);
    expect(parseDuration('1h')).toBe(3600);
    expect(parseDuration('p. 20')).toBeUndefined();
  });

  // Optional check against a real export kept outside the repo.
  const real = process.env.BOOKMORY_FILE;
  it.runIf(!!real && existsSync(real!))('reads a real export', () => {
    const all = parseBookmoryXlsx(readFileSync(real!));
    console.log('real export:', all.length, 'books', Object.entries(all.reduce((a, b) => ({ ...a, [b.shelf]: (a as any)[b.shelf] + 1 || 1 }), {})));
    expect(all.length).toBeGreaterThan(0);
  });
});
