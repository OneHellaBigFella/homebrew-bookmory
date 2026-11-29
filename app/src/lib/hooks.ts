import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export function useBooks() {
  return useLiveQuery(() => db.books.filter((b) => !b.deleted).toArray(), [], undefined);
}

export function useBook(id?: string) {
  return useLiveQuery(() => (id ? db.books.get(id) : undefined), [id]);
}
