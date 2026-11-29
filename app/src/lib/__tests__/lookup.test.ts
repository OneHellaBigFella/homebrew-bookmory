import { describe, it, expect } from 'vitest';
import { parseIdentifier, isValidIsbn10 } from '../identifiers';
import { handleLookup, lookupApple, lookupAudible } from '../../../worker/lookup';

describe('parseIdentifier', () => {
  it('recognises Audible ASINs and links', () => {
    expect(parseIdentifier('B0DSJSLFXW')).toEqual([{ kind: 'asin', value: 'B0DSJSLFXW' }]);
    expect(parseIdentifier('https://www.audible.com/pd/The-Complete-Hermeticism-Philosophy-Collection-Audiobook/B0DSJSLFXW?ref=x'))
      .toEqual([{ kind: 'asin', value: 'B0DSJSLFXW', titleHint: 'The Complete Hermeticism Philosophy Collection Audiobook' }]);
    expect(parseIdentifier('https://www.amazon.com/Project-Hail-Mary-Novel/dp/B08FHBV4ZX/ref=sr_1_1'))
      .toEqual([{ kind: 'asin', value: 'B08FHBV4ZX', titleHint: 'Project Hail Mary Novel' }]);
  });
  it('recognises Apple Books IDs and links', () => {
    expect(parseIdentifier('1789424385')).toEqual([{ kind: 'apple', value: '1789424385' }]);
    expect(parseIdentifier('id1789424385')).toEqual([{ kind: 'apple', value: '1789424385' }]);
    expect(parseIdentifier('https://books.apple.com/us/audiobook/the-complete-hermeticism/id1789424385'))
      .toEqual([{ kind: 'apple', value: '1789424385' }]);
  });
  it('keeps real ISBNs as ISBNs (and Amazon print ASINs, which are ISBN-10s)', () => {
    expect(isValidIsbn10('0618260307')).toBe(true);
    expect(parseIdentifier('0618260307')).toEqual([{ kind: 'isbn', value: '0618260307' }]);
    expect(parseIdentifier('978-0-618-26030-0')).toEqual([{ kind: 'isbn', value: '9780618260300' }]);
    expect(parseIdentifier('https://www.amazon.com/Hobbit/dp/0618260307')).toEqual([{ kind: 'isbn', value: '0618260307' }]);
  });
  it('ignores plain titles', () => {
    expect(parseIdentifier('The Hobbit')).toEqual([]);
    expect(parseIdentifier('1984')).toEqual([]);
  });
});

// Sample payloads shaped like the public Audible catalog and iTunes lookup APIs.
const audible = {
  product: {
    asin: 'B0DSJSLFXW', title: 'The Complete Hermeticism Philosophy Collection',
    subtitle: 'The Kybalion, Corpus Hermeticum, The Emerald Tablets of Thoth',
    authors: [{ name: 'Various Hermetic Philosophers' }], narrators: [{ name: 'Ken Gerzin' }],
    runtime_length_min: 1322, product_images: { 500: 'https://m.media-amazon.com/images/I/x._SL500_.jpg' },
    publisher_name: 'Example Audio', release_date: '2025-01-10',
    publisher_summary: '<p>All of Hermes&#39;s works.</p><p>Second para</p>',
    series: [{ title: 'Hermetic Library', sequence: '1' }],
  },
};
const apple = {
  resultCount: 1,
  results: [{ wrapperType: 'audiobook', collectionId: 1789424385, collectionName: 'The Complete Hermeticism Philosophy Collection',
    artistName: 'Various Hermetic Philosophers', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg',
    description: 'All of <b>Hermes</b>.', primaryGenreName: 'Religion & Spirituality', releaseDate: '2025-01-10T08:00:00Z' }],
};

const fakeFetch = (routes: Record<string, unknown>) => (async (input: RequestInfo | URL) => {
  const url = String(input);
  const key = Object.keys(routes).find((k) => url.includes(k));
  return key ? new Response(JSON.stringify(routes[key])) : new Response('{}', { status: 404 });
}) as typeof fetch;

describe('store lookups', () => {
  it('maps an Audible product', async () => {
    const r = await lookupAudible('B0DSJSLFXW', fakeFetch({ 'api.audible.com/': audible }));
    expect(r).toMatchObject({
      title: 'The Complete Hermeticism Philosophy Collection', authors: ['Various Hermetic Philosophers'], narrators: ['Ken Gerzin'],
      durationSeconds: 1322 * 60, year: 2025, series: { name: 'Hermetic Library', number: '1' }, formatHint: 'audiobook', source: 'audible',
    });
    expect(r?.description).toBe("All of Hermes's works.\n\nSecond para");
  });
  it('tries other Audible regions, then Audnexus', async () => {
    expect((await lookupAudible('B0DSJW9LQ1', fakeFetch({ 'api.audible.co.uk/': audible })))?.title).toContain('Hermeticism');
    const viaAudnexus = await lookupAudible('B0DSJSLFXW', fakeFetch({ 'api.audnex.us/': { title: 'X', authors: [{ name: 'A' }], runtimeLengthMin: 60 } }));
    expect(viaAudnexus).toMatchObject({ title: 'X', durationSeconds: 3600 });
  });
  it('maps an Apple Books audiobook', async () => {
    const r = await lookupApple('1789424385', fakeFetch({ 'itunes.apple.com/lookup': apple }));
    expect(r).toMatchObject({ title: 'The Complete Hermeticism Philosophy Collection', formatHint: 'audiobook', year: 2025, description: 'All of Hermes.' });
    expect(r?.coverUrl).toContain('600x600bb');
  });
  it('rejects anything that is not a valid id', async () => {
    expect((await handleLookup(new URL('https://x/api/lookup?asin=../../etc'), fakeFetch({}))).status).toBe(400);
    expect((await handleLookup(new URL('https://x/api/lookup?apple=abc'), fakeFetch({}))).status).toBe(400);
    expect((await handleLookup(new URL('https://x/api/lookup?asin=B000000000'), fakeFetch({}))).status).toBe(404);
  });
});

import { searchAudible, isSameBook } from '../../../worker/lookup';
import { statsFor } from '../stats';
import type { Book } from '../types';

describe('Audible title search (for imported audiobook lengths)', () => {
  const p = (title: string, author: string, mins = 600) => ({ asin: 'B0X', title, authors: [{ name: author }], runtime_length_min: mins });
  it('matches the same book, ignoring subtitles, articles and case', () => {
    expect(isSameBook(p('The Body Keeps the Score: Brain, Mind, and Body', 'Bessel van der Kolk'), 'Body Keeps the Score', 'Bessel van der Kolk')).toBe(true);
    expect(isSameBook(p('Dune', 'Frank Herbert'), 'dune', 'F. Herbert')).toBe(true);
  });
  it('rejects different books or authors', () => {
    expect(isSameBook(p('Dune Messiah', 'Frank Herbert'), 'Dune', 'Frank Herbert')).toBe(false);
    expect(isSameBook(p('Dune', 'Someone Else'), 'Dune', 'Frank Herbert')).toBe(false);
  });
  it('picks the first matching product with a length', async () => {
    const f = (async () => new Response(JSON.stringify({ products: [p('Dune Messiah', 'Frank Herbert'), p('Dune', 'Frank Herbert', 1263)] }))) as unknown as typeof fetch;
    expect((await searchAudible('Dune', 'Frank Herbert', f))?.durationSeconds).toBe(1263 * 60);
  });
});

describe('stats: hours listened', () => {
  const base = (over: Partial<Book>): Book => ({ id: 'x', title: 't', authors: [], shelf: 'read', formats: ['audiobook'], tags: [], reads: [], sessions: [], quotes: [], dateAdded: '2025-01-01', updatedAt: '2025-01-01', ...over });
  it('uses the book length when the read has none, and counts unknowns', () => {
    const books = [
      base({ durationSeconds: 3600, reads: [{ id: 'r', format: 'audiobook', status: 'finished', finishedAt: '2025-03-01' }] }),
      base({ reads: [{ id: 'r', format: 'audiobook', status: 'finished', finishedAt: '2025-04-01', totalSeconds: 1800 }] }),
      base({ reads: [{ id: 'r', format: 'audiobook', status: 'finished', finishedAt: '2025-05-01' }], pages: 300 }),
    ];
    const s = statsFor(books, 2025);
    expect(s.audioSeconds).toBe(5400);
    expect(s.audioMissing).toBe(1);
    expect(s.pages).toBe(0);
  });
});
