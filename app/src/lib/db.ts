import Dexie, { type Table } from 'dexie';
import type { Book, Format, Shelf, ReadThrough } from './types';
import { nowIso, today, uid, normalize } from './util';

interface Meta { key: string; value: unknown }

class StacksDB extends Dexie {
  books!: Table<Book, string>;
  meta!: Table<Meta, string>;
  constructor() {
    super('stacks');
    this.version(1).stores({ books: 'id, shelf, updatedAt, isbn13, dirty', meta: 'key' });
  }
}

export const db = new StacksDB();

type Listener = () => void;
const changeListeners = new Set<Listener>();
export const onLocalChange = (fn: Listener) => { changeListeners.add(fn); return () => changeListeners.delete(fn); };
const emit = () => changeListeners.forEach((fn) => fn());

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown) { await db.meta.put({ key, value }); }

export function newBook(partial: Partial<Book> & Pick<Book, 'title'>): Book {
  const t = nowIso();
  return {
    id: uid(), authors: [], shelf: 'want', formats: [], tags: [], reads: [], sessions: [], quotes: [],
    dateAdded: t, updatedAt: t, dirty: 1, source: 'manual', ...partial,
  };
}

export async function saveBook(book: Book) {
  await db.books.put({ ...book, updatedAt: nowIso(), dirty: 1 });
  emit();
}

export async function updateBook(id: string, patch: Partial<Book> | ((b: Book) => Partial<Book>)) {
  const b = await db.books.get(id);
  if (!b) return;
  const p = typeof patch === 'function' ? patch(b) : patch;
  await saveBook({ ...b, ...p });
}

export async function deleteBook(id: string) { await updateBook(id, { deleted: true }); }

/** Moving between shelves also opens / closes read-throughs, like a real reading log. */
export function shelfTransition(b: Book, shelf: Shelf, format?: Format): Partial<Book> {
  const reads: ReadThrough[] = b.reads.map((r) => ({ ...r }));
  const active = [...reads].reverse().find((r) => r.status === 'reading');
  const fmt: Format = format ?? active?.format ?? b.formats[0] ?? 'paperback';
  if (shelf === 'reading' && !active) reads.push({ id: uid(), format: fmt, status: 'reading', startedAt: today() });
  if (shelf === 'read') {
    if (active) { active.status = 'finished'; active.finishedAt = today(); }
    else if (!reads.some((r) => r.status === 'finished')) reads.push({ id: uid(), format: fmt, status: 'finished', finishedAt: today() });
  }
  if (shelf === 'dnf' && active) { active.status = 'dnf'; active.finishedAt = today(); }
  const formats = b.formats.includes(fmt) ? b.formats : [...b.formats, fmt];
  return { shelf, reads, formats };
}

export function dedupeKey(b: Pick<Book, 'isbn13' | 'isbn10' | 'title' | 'authors'>) {
  return b.isbn13 || b.isbn10 || `${normalize(b.title)}|${normalize(b.authors[0] ?? '')}`;
}

export async function findDuplicate(b: Pick<Book, 'isbn13' | 'isbn10' | 'title' | 'authors'>) {
  const all = await db.books.filter((x) => !x.deleted).toArray();
  const key = dedupeKey(b);
  const tKey = `${normalize(b.title)}|${normalize(b.authors[0] ?? '')}`;
  return all.find((x) => dedupeKey(x) === key || `${normalize(x.title)}|${normalize(x.authors[0] ?? '')}` === tKey);
}
