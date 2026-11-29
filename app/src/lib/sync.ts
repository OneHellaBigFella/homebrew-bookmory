import { db, getMeta, setMeta, onLocalChange } from './db';
import { supabase } from './supabase';
import { createStore } from './store';
import type { Book } from './types';

export const syncStatus = createStore<{ state: 'off' | 'idle' | 'syncing' | 'error' | 'offline'; lastSynced?: string; error?: string }>({ state: supabase ? 'idle' : 'off' });

let running: Promise<void> | null = null;
let again = false;

function toRow(b: Book, userId: string) {
  const { dirty, ...data } = b;
  return {
    id: b.id, user_id: userId, title: b.title, authors: b.authors, cover_url: b.coverUrl ?? null,
    shelf: b.shelf, rating: b.rating ?? null, data, updated_at: b.updatedAt, deleted: !!b.deleted,
  };
}

async function runSync() {
  if (!supabase) return;
  if (!navigator.onLine) { syncStatus.set({ state: 'offline' }); return; }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { syncStatus.set({ state: 'idle' }); return; }
  const userId = session.user.id;
  syncStatus.set({ state: 'syncing', error: undefined });
  try {
    // A different account on this device: start from that account's cloud copy.
    // Books made while signed out (no owner yet) are adopted by the first account.
    const owner = await getMeta<string>('ownerId');
    if (owner && owner !== userId) { await db.books.clear(); await setMeta('lastPull', null); }
    await setMeta('ownerId', userId);

    // Push local changes.
    const dirty = await db.books.where('dirty').equals(1).toArray();
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200);
      const { error } = await supabase.from('stacks_books').upsert(chunk.map((b) => toRow(b, userId)));
      if (error) throw error;
      await db.transaction('rw', db.books, async () => {
        for (const b of chunk) {
          const cur = await db.books.get(b.id);
          if (cur && cur.updatedAt === b.updatedAt) await db.books.update(b.id, { dirty: 0 });
        }
      });
    }

    // Pull remote changes since the last server cursor. Newest edit wins.
    let cursor = (await getMeta<string>('lastPull')) ?? '1970-01-01T00:00:00Z';
    for (;;) {
      const { data, error } = await supabase.from('stacks_books').select('id, data, updated_at, synced_at')
        .gt('synced_at', cursor).order('synced_at', { ascending: true }).limit(500);
      if (error) throw error;
      if (!data?.length) break;
      await db.transaction('rw', db.books, async () => {
        for (const row of data) {
          const local = await db.books.get(row.id);
          const remoteTime = new Date(row.updated_at).getTime();
          if (!local || remoteTime > new Date(local.updatedAt).getTime() || (local.dirty !== 1 && remoteTime !== new Date(local.updatedAt).getTime())) {
            await db.books.put({ ...(row.data as Book), id: row.id, dirty: 0 });
          }
        }
      });
      cursor = data[data.length - 1].synced_at;
      await setMeta('lastPull', cursor);
      if (data.length < 500) break;
    }
    syncStatus.set({ state: 'idle', lastSynced: new Date().toISOString() });
  } catch (e) {
    syncStatus.set({ state: 'error', error: (e as Error).message ?? String(e) });
  }
}

export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = runSync().finally(() => {
    running = null;
    if (again) { again = false; void syncNow(); }
  });
  return running;
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function scheduleSync(delay = 2000) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export function startSyncLoop() {
  if (!supabase) return;
  onLocalChange(() => scheduleSync());
  window.addEventListener('online', () => scheduleSync(200));
  window.addEventListener('offline', () => syncStatus.set({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(300); });
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, 60_000);
  supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') scheduleSync(100); });
}
