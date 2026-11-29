import Papa from 'papaparse';
import type { Book } from './types';

const BINDING: Record<string, string> = { hardcover: 'Hardcover', paperback: 'Paperback', ebook: 'Kindle Edition', audiobook: 'Audiobook' };
const SHELF: Record<string, string> = { want: 'to-read', reading: 'currently-reading', read: 'read', dnf: 'did-not-finish' };
const grDate = (d?: string) => (d ? d.slice(0, 10).replace(/-/g, '/') : '');

/** Goodreads-compatible CSV so the library can move anywhere. */
export function toGoodreadsCsv(books: Book[]) {
  return Papa.unparse(books.filter((b) => !b.deleted).map((b) => {
    const finished = b.reads.filter((r) => r.status === 'finished');
    return {
      Title: b.title, Author: b.authors[0] ?? '', 'Additional Authors': b.authors.slice(1).join(', '),
      ISBN: b.isbn10 ? `="${b.isbn10}"` : '', ISBN13: b.isbn13 ? `="${b.isbn13}"` : '',
      'My Rating': b.rating ? Math.round(b.rating) : 0, Publisher: b.publisher ?? '', Binding: BINDING[b.formats[0]] ?? '',
      'Number of Pages': b.pages ?? '', 'Original Publication Year': b.year ?? '',
      'Date Read': grDate(finished.at(-1)?.finishedAt), 'Date Added': grDate(b.dateAdded),
      Bookshelves: [SHELF[b.shelf], ...b.tags].join(', '), 'Exclusive Shelf': SHELF[b.shelf],
      'My Review': b.review ?? '', 'Private Notes': b.notes ?? '', 'Read Count': finished.length, 'Owned Copies': b.owned ? 1 : 0,
    };
  }));
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
