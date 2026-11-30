import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { hasCanonTag, canonTag, isSeriesTag } from '../lib/tags';
import { motion, AnimatePresence } from 'framer-motion';
import { useBooks } from '../lib/hooks';
import { SHELVES, type Book } from '../lib/types';
import { ShelfRow } from '../components/ShelfRow';
import { Desk } from '../components/Desk';
import { Cover } from '../components/Cover';
import { StarRating } from '../components/StarRating';
import { normalize } from '../lib/util';
import { enrichStatus } from '../lib/enrich';
import { BookLink } from '../components/BookLink';
import { takeLibraryScroll } from '../lib/bookTransition';

type View = 'shelf' | 'grid' | 'list';
type Sort = 'recent' | 'title' | 'author' | 'rating';

const load = <T extends string>(k: string, d: T): T => { try { return (localStorage.getItem(k) as T) || d; } catch { return d; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

function sortBooks(books: Book[], sort: Sort) {
  const s = [...books];
  if (sort === 'title') s.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === 'author') s.sort((a, b) => (a.authors[0]?.split(' ').pop() ?? '').localeCompare(b.authors[0]?.split(' ').pop() ?? ''));
  else if (sort === 'rating') s.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  else s.sort((a, b) => lastTouched(b) - lastTouched(a));
  return s;
}
const lastTouched = (b: Book) => {
  const fin = b.reads.map((r) => r.finishedAt ?? r.startedAt).filter(Boolean).sort().pop();
  return new Date(fin ?? b.dateAdded).getTime();
};

export default function LibraryPage() {
  const books = useBooks();
  const [view, setView] = useState<View>(() => load('view', 'shelf'));
  const [sort, setSort] = useState<Sort>(() => load('sort', 'recent'));
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [tag, setTag] = useState<string | undefined>(params.get('tag') ?? undefined);
  const enrich = enrichStatus.use();

  // Come back to the same spot on the shelves after closing a book.
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (!books || restored.current) return;
    restored.current = true;
    const y = takeLibraryScroll();
    window.scrollTo(0, y);
  }, [books]);

  const filtered = useMemo(() => {
    let list = books ?? [];
    if (q) { const n = normalize(q); list = list.filter((b) => normalize(`${b.title} ${b.authors.join(' ')} ${b.tags.join(' ')}`).includes(n)); }
    if (tag) list = list.filter((b) => hasCanonTag(b.tags, tag));
    return sortBooks(list, sort);
  }, [books, q, sort, tag]);

  const topTags = useMemo(() => {
    const c = new Map<string, number>();
    (books ?? []).forEach((b) => new Set(b.tags.filter((t) => !isSeriesTag(t)).map(canonTag)).forEach((t) => c.set(t, (c.get(t) ?? 0) + 1)));
    const top = [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t);
    return tag && !top.includes(tag) ? [tag, ...top] : top; // a tag you arrived with stays visible
  }, [books, tag]);

  if (!books) return null;

  if (!books.length) {
    return (
      <div className="pt-10 text-center">
        <ShelfRow label="Your first shelf" books={[]} emptyHint="Nothing here yet…" />
        <h1 className="font-serif text-3xl mt-4">Welcome to your library</h1>
        <p className="text-muted mt-2 max-w-xs mx-auto">Add a book by title or barcode, or bring your whole history from Goodreads or Bookmory.</p>
        <div className="flex flex-col gap-3 mt-6 max-w-xs mx-auto">
          <Link to="/add" className="btn-primary">Add a book</Link>
          <Link to="/import" className="btn-ghost">Import Goodreads / Bookmory</Link>
        </div>
      </div>
    );
  }

  const reading = filtered.filter((b) => b.shelf === 'reading');

  return (
    <div>
      <header className="flex items-end justify-between mb-4 pt-2">
        <div>
          <h1 className="font-serif text-3xl leading-none">Library</h1>
          <p className="text-sm text-muted mt-1">{books.length} books · {books.filter((b) => b.shelf === 'read').length} read</p>
        </div>
        <div className="flex rounded-xl bg-ink/5 p-1" role="tablist" aria-label="View">
          {(['shelf', 'grid', 'list'] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => { setView(v); save('view', v); }}
              className={`relative px-3 py-1 text-sm capitalize rounded-lg ${view === v ? 'text-white' : 'text-muted'}`}>
              {view === v && <motion.span layoutId="view-pill" className="absolute inset-0 bg-accent rounded-lg" />}
              <span className="relative">{v}</span>
            </button>
          ))}
        </div>
      </header>

      {enrich.running && (
        <div className="paper-card px-4 py-2 mb-4 text-sm flex items-center gap-3">
          <span className="animate-pulse">📚</span> Finding covers… {enrich.done}/{enrich.total}
          <div className="flex-1 h-1 bg-ink/10 rounded-full overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(enrich.done / Math.max(1, enrich.total)) * 100}%` }} /></div>
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <input className="input" placeholder="Search your library" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your library" />
        <select className="input !w-auto" value={sort} onChange={(e) => { setSort(e.target.value as Sort); save('sort', e.target.value); }} aria-label="Sort">
          <option value="recent">Recent</option><option value="title">Title</option><option value="author">Author</option><option value="rating">Rating</option>
        </select>
      </div>
      {topTags.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar mb-5 -mx-4 px-4">
          {topTags.map((t) => <button key={t} onClick={() => setTag(tag === t ? undefined : t)} className={`chip shrink-0 ${tag === t ? 'chip-on' : ''}`}>#{t}</button>)}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
          {view === 'shelf' && (
            <>
              <Desk books={reading} />
              {SHELVES.filter((s) => s.id !== 'reading').map((s) => {
                const list = filtered.filter((b) => b.shelf === s.id);
                if (!list.length && s.id === 'dnf') return null;
                return <ShelfRow key={s.id} label={s.label} books={list} />;
              })}
            </>
          )}
          {view === 'grid' && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-5">
              {filtered.map((b, i) => (
                <motion.div key={b.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 20) * 0.02 }}>
                  <BookLink book={b} className="block">
                    <Cover book={b} className="w-full aspect-[2/3]" />
                    <p className="text-xs mt-1.5 font-medium line-clamp-2">{b.title}</p>
                  </BookLink>
                </motion.div>
              ))}
            </div>
          )}
          {view === 'list' && (
            <ul className="paper-card divide-y divide-ink/10">
              {filtered.map((b) => (
                <li key={b.id}>
                  <BookLink book={b} className="flex items-center gap-3 p-3">
                    <Cover book={b} className="w-10 h-[60px] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{b.title}</p>
                      <p className="text-xs text-muted truncate">{b.authors.join(', ')} · {SHELVES.find((s) => s.id === b.shelf)?.label}</p>
                    </div>
                    {b.rating ? <StarRating value={b.rating} size={14} /> : null}
                  </BookLink>
                </li>
              ))}
            </ul>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
