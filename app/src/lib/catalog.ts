import type { BookCandidate } from './types';
import { cleanIsbn } from './util';
import { parseIdentifier } from './identifiers';

const OL = 'https://openlibrary.org';
const cache = new Map<string, BookCandidate[]>();

function olCover(id?: number) { return id ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : undefined; }

function pickIsbns(list?: string[]) {
  const isbns = (list ?? []).map(cleanIsbn).filter(Boolean) as string[];
  return { isbn13: isbns.find((i) => i.length === 13), isbn10: isbns.find((i) => i.length === 10) };
}

export async function searchOpenLibrary(q: string, signal?: AbortSignal): Promise<BookCandidate[]> {
  const isbn = cleanIsbn(q);
  const params = new URLSearchParams({
    fields: 'key,title,subtitle,author_name,first_publish_year,cover_i,isbn,number_of_pages_median,subject,publisher',
    limit: '15',
  });
  if (isbn) params.set('isbn', isbn); else params.set('q', q);
  const res = await fetch(`${OL}/search.json?${params}`, { signal });
  if (!res.ok) throw new Error(`Open Library ${res.status}`);
  const data = await res.json();
  return (data.docs ?? []).map((d: any): BookCandidate => ({
    title: d.title,
    subtitle: d.subtitle,
    authors: d.author_name ?? [],
    coverUrl: olCover(d.cover_i),
    ...pickIsbns(isbn ? [isbn, ...(d.isbn ?? [])] : d.isbn),
    pages: d.number_of_pages_median,
    publisher: d.publisher?.[0],
    year: d.first_publish_year,
    subjects: (d.subject ?? []).slice(0, 8),
    olWorkKey: d.key,
    source: 'openlibrary',
  }));
}

export async function searchGoogle(q: string, signal?: AbortSignal): Promise<BookCandidate[]> {
  const isbn = cleanIsbn(q);
  const query = isbn ? `isbn:${isbn}` : q;
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=15&printType=books`, { signal });
  if (!res.ok) throw new Error(`Google Books ${res.status}`);
  const data = await res.json();
  return (data.items ?? []).map((it: any): BookCandidate => {
    const v = it.volumeInfo ?? {};
    const ids: string[] = (v.industryIdentifiers ?? []).map((x: any) => x.identifier);
    return {
      title: v.title, subtitle: v.subtitle, authors: v.authors ?? [],
      coverUrl: v.imageLinks?.thumbnail?.replace('http://', 'https://'),
      ...pickIsbns(ids), pages: v.pageCount, publisher: v.publisher,
      year: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) : undefined,
      description: v.description, subjects: v.categories, googleId: it.id, source: 'google',
    };
  });
}

/** Apple Books / Audible lookups go through our Worker (those APIs don't allow browser calls). */
export async function lookupStore(kind: 'apple' | 'asin', value: string, signal?: AbortSignal): Promise<BookCandidate | null> {
  const res = await fetch(`/api/lookup?${kind}=${encodeURIComponent(value)}`, { signal });
  if (!res.ok) return null;
  const { result } = (await res.json()) as { result: BookCandidate | null };
  return result ?? null;
}

/**
 * Store IDs and links (Apple Books, Audible/Amazon ASIN) are looked up directly;
 * everything else goes to Open Library first, with Google Books filling in.
 */
export async function searchBooks(q: string, signal?: AbortSignal): Promise<BookCandidate[]> {
  const key = q.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const ids = parseIdentifier(q);
  const store = ids.find((i) => i.kind === 'apple' || i.kind === 'asin');
  if (store && (store.kind === 'apple' || store.kind === 'asin')) {
    let results: BookCandidate[] = [];
    const hit = await lookupStore(store.kind, store.value, signal).catch((e) => { if ((e as Error).name === 'AbortError') throw e; return null; });
    if (hit) results.push(hit);
    // Kindle ASINs aren't on Audible: fall back to the title in the pasted link.
    const hint = store.kind === 'asin' ? store.titleHint : undefined;
    if (!hit && hint) results = await searchBooks(hint, signal);
    cache.set(key, results);
    return results;
  }
  const isbnId = ids.find((i) => i.kind === 'isbn');
  if (isbnId) q = isbnId.value;
  let results: BookCandidate[] = [];
  try { results = await searchOpenLibrary(q, signal); } catch (e) { if ((e as Error).name === 'AbortError') throw e; }
  if (results.length < 3) {
    try {
      const g = await searchGoogle(q, signal);
      const seen = new Set(results.map((r) => r.isbn13 ?? r.title.toLowerCase()));
      results = [...results, ...g.filter((r) => !seen.has(r.isbn13 ?? r.title.toLowerCase()))];
    } catch (e) { if ((e as Error).name === 'AbortError') throw e; }
  }
  cache.set(key, results);
  return results;
}

/** Fetch the long description from the Open Library work record. */
export async function fetchDescription(c: BookCandidate): Promise<string | undefined> {
  if (c.description || !c.olWorkKey) return c.description;
  try {
    const res = await fetch(`${OL}${c.olWorkKey}.json`);
    if (!res.ok) return undefined;
    const w = await res.json();
    const d = typeof w.description === 'string' ? w.description : w.description?.value;
    return d?.replace(/\r\n/g, '\n');
  } catch { return undefined; }
}
