import { db, updateBook } from './db';
import { searchOpenLibrary } from './catalog';
import { spineColorFromCover } from './color';
import { createStore } from './store';
import { nowIso } from './util';

export const enrichStatus = createStore<{ running: boolean; done: number; total: number }>({ running: false, done: 0, total: 0 });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let active = false;

/**
 * Fill in covers / missing details for imported books from Open Library,
 * one request a second so we stay polite to the public API.
 */
export async function enrichLibrary() {
  if (active || !navigator.onLine) return;
  active = true;
  try {
    const todo = await db.books.filter((b) => !b.deleted && !b.enrichedAt && !b.olWorkKey && !b.googleId).toArray();
    enrichStatus.set({ running: todo.length > 0, done: 0, total: todo.length });
    for (const [i, b] of todo.entries()) {
      try {
        const q = b.isbn13 ?? `${b.title} ${b.authors[0] ?? ''}`;
        let [hit] = await searchOpenLibrary(q);
        if (!hit && b.isbn13) [hit] = await searchOpenLibrary(`${b.title} ${b.authors[0] ?? ''}`);
        const patch: Record<string, unknown> = { enrichedAt: nowIso() };
        if (hit) {
          if (hit.coverUrl) patch.coverUrl = hit.coverUrl;
          patch.olWorkKey = hit.olWorkKey;
          if (!b.isbn13 && hit.isbn13) patch.isbn13 = hit.isbn13;
          if (!b.pages && hit.pages) patch.pages = hit.pages;
          if (!b.year && hit.year) patch.year = hit.year;
          if (!b.publisher && hit.publisher) patch.publisher = hit.publisher;
          if (!b.subjects?.length && hit.subjects?.length) patch.subjects = hit.subjects;
        }
        const cover = (patch.coverUrl as string) ?? b.coverUrl;
        if (cover && !b.spineColor) patch.spineColor = await spineColorFromCover(cover);
        await updateBook(b.id, patch);
      } catch { /* network hiccup — try again next launch */ }
      enrichStatus.set({ done: i + 1 });
      await sleep(1000);
    }
  } finally {
    active = false;
    enrichStatus.set({ running: false });
  }
}

/** Compute spine colours for books that have a cover but no colour yet. */
export async function fillSpineColors() {
  const todo = await db.books.filter((b) => !b.deleted && !!b.coverUrl && !b.spineColor).toArray();
  for (const b of todo) {
    const c = await spineColorFromCover(b.coverUrl!);
    if (c) await db.books.update(b.id, { spineColor: c });
  }
}

/**
 * Audiobooks imported without a length (Bookmory stores page counts for them):
 * look the length up on Audible by title + author, through our Worker.
 */
export async function fillAudioLengths() {
  if (!navigator.onLine) return;
  const isAudio = (b: import('./types').Book) => b.formats.includes('audiobook') || b.reads.some((r) => r.format === 'audiobook');
  const todo = await db.books.filter((b) => !b.deleted && isAudio(b) && !b.durationSeconds && !b.audioCheckedAt).toArray();
  for (const b of todo) {
    try {
      const params = new URLSearchParams({ title: b.title });
      if (b.authors[0]) params.set('author', b.authors[0]);
      const res = await fetch(`/api/lookup?${params}`);
      if (!res.ok && res.status !== 404) continue; // network/server trouble: try again next launch
      const { result } = (await res.json()) as { result: import('./types').BookCandidate | null };
      const patch: Partial<import('./types').Book> = { audioCheckedAt: nowIso() };
      if (result?.durationSeconds) {
        patch.durationSeconds = result.durationSeconds;
        patch.reads = b.reads.map((r) => (r.format === 'audiobook' && !r.totalSeconds ? { ...r, totalSeconds: result.durationSeconds } : r));
        if (!b.narrators?.length && result.narrators?.length) patch.narrators = result.narrators;
        if (!b.asin && result.asin) patch.asin = result.asin;
        if (!b.series && result.series) patch.series = result.series;
      }
      await updateBook(b.id, patch);
    } catch { /* offline — try next launch */ }
    await sleep(800);
  }
}
