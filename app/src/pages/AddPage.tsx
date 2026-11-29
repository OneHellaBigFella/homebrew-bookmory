import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { searchBooks, fetchDescription } from '../lib/catalog';
import { newBook, saveBook, shelfTransition, findDuplicate } from '../lib/db';
import { spineColorFromCover } from '../lib/color';
import { FORMATS, SHELVES, type BookCandidate, type Format, type Shelf } from '../lib/types';
import { Cover } from '../components/Cover';
import { Scanner } from '../components/Scanner';
import { nowIso, formatDuration } from '../lib/util';

export default function AddPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [results, setResults] = useState<BookCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [picked, setPicked] = useState<BookCandidate>();
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState(false);
  const abort = useRef<AbortController>();

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      setLoading(true); setError(undefined);
      try { setResults(await searchBooks(q.trim(), ctl.signal)); }
      catch (e) { if ((e as Error).name !== 'AbortError') setError('Search failed — check your connection.'); }
      finally { if (!ctl.signal.aborted) setLoading(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const onIsbn = useCallback(async (isbn: string) => {
    setScanning(false);
    setQ(isbn);
    const r = await searchBooks(isbn).catch(() => []);
    if (r[0]) setPicked(r[0]);
  }, []);

  return (
    <div>
      <h1 className="font-serif text-3xl pt-2 mb-4">Add a book</h1>
      <div className="flex gap-2 sticky top-0 z-10 py-2 -mx-4 px-4 bg-paper/80 backdrop-blur">
        <input autoFocus className="input text-lg" placeholder="Title, author, ISBN, ASIN or link" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search books" />
        <button className="btn-ghost shrink-0" onClick={() => setScanning(true)} aria-label="Scan barcode">
          <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M16 8v8" /></svg>
        </button>
      </div>

      {loading && <div className="flex justify-center py-8" aria-live="polite"><motion.div className="w-8 h-10 bg-accent rounded-sm" animate={{ rotateY: [0, 180, 360] }} transition={{ repeat: Infinity, duration: 1.2 }} /></div>}
      {error && <p className="text-accent py-4">{error}</p>}

      <ul className="mt-2 space-y-2">
        {results.map((r, i) => (
          <motion.li key={(r.olWorkKey ?? r.googleId ?? r.title) + i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
            <button onClick={() => setPicked(r)} className="paper-card w-full flex gap-3 p-3 text-left">
              <Cover book={{ ...r, spineColor: undefined }} className="w-12 h-[72px] shrink-0" />
              <div className="min-w-0">
                <p className="font-serif font-semibold leading-snug">{r.title}</p>
                <p className="text-sm text-muted truncate">{r.authors.join(', ')}</p>
                <p className="text-xs text-muted">{[r.source === 'audible' ? '🎧 Audible' : r.source === 'apple' ? '📚 Apple Books' : null, r.year, r.pages && `${r.pages} pages`, r.durationSeconds && formatDuration(r.durationSeconds)].filter(Boolean).join(' · ')}</p>
              </div>
            </button>
          </motion.li>
        ))}
      </ul>

      {!loading && q.length >= 2 && !results.length && !error && <p className="text-muted text-center py-6">No matches found.</p>}
      <p className="text-center text-sm text-muted mt-6">
        Can't find it? <button className="underline" onClick={() => setManual(true)}>Add it by hand</button> · <Link className="underline" to="/import">Import a library</Link>
      </p>
      <p className="text-center text-[11px] text-muted/80 mt-3">Tip: paste an Audible or Apple Books link, an ASIN (B0…) or an Apple Books ID to add audiobooks and collections.</p>
      <p className="text-center text-[11px] text-muted/80 mt-1">Book data from Open Library, Google Books, Audible and Apple Books.</p>

      <AnimatePresence>
        {scanning && <Scanner onIsbn={onIsbn} onClose={() => setScanning(false)} />}
        {(picked || manual) && (
          <AddSheet candidate={picked} manual={manual} onClose={() => { setPicked(undefined); setManual(false); }} onAdded={() => nav('/')} />
        )}
      </AnimatePresence>
    </div>
  );
}

function AddSheet({ candidate, manual, onClose, onAdded }: { candidate?: BookCandidate; manual: boolean; onClose: () => void; onAdded: () => void }) {
  const [shelf, setShelf] = useState<Shelf>('want');
  const [format, setFormat] = useState<Format>(candidate?.formatHint ?? 'paperback');
  const [title, setTitle] = useState(candidate?.title ?? '');
  const [author, setAuthor] = useState(candidate?.authors.join(', ') ?? '');
  const [pages, setPages] = useState(candidate?.pages?.toString() ?? '');
  const [busy, setBusy] = useState(false);
  const [dupe, setDupe] = useState<string>();

  useEffect(() => {
    if (candidate) findDuplicate({ ...candidate }).then((d) => setDupe(d?.id));
  }, [candidate]);

  const add = async () => {
    setBusy(true);
    const base = candidate ?? { title, authors: [], source: 'openlibrary' as const };
    const description = candidate ? await fetchDescription(candidate) : undefined;
    const { source: _s, formatHint: _f, ...meta } = base as BookCandidate;
    const durationSeconds = (base as BookCandidate).durationSeconds;
    let book = newBook({
      ...meta, title: title.trim() || base.title, authors: author.split(',').map((a) => a.trim()).filter(Boolean),
      pages: Number(pages) || undefined, description, formats: [format], dateAdded: nowIso(),
    });
    book = { ...book, ...shelfTransition(book, shelf, format) };
    if (format === 'audiobook' && durationSeconds) book.reads = book.reads.map((r) => ({ ...r, totalSeconds: r.totalSeconds ?? durationSeconds }));
    if (book.coverUrl) book.spineColor = await spineColorFromCover(book.coverUrl);
    await saveBook(book);
    onAdded();
  };

  return (
    <motion.div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <motion.div role="dialog" aria-modal className="relative bg-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 safe-bottom max-h-[90vh] overflow-y-auto"
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 300 }}>
        <div className="w-10 h-1 bg-ink/20 rounded-full mx-auto mb-4" />
        <div className="flex gap-4">
          {candidate && <Cover book={{ ...candidate, spineColor: undefined }} className="w-24 h-36 shrink-0" />}
          <div className="flex-1 space-y-2">
            <input className="input font-serif text-lg" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Title" />
            <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author(s), comma separated" aria-label="Authors" />
            <input className="input" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Pages" aria-label="Pages" />
          </div>
        </div>
        {dupe && <p className="text-sm mt-3 text-accent">This book is already in your library. <Link className="underline" to={`/book/${dupe}`}>Open it</Link></p>}

        <p className="text-sm font-medium mt-5 mb-2">Shelf</p>
        <div className="flex flex-wrap gap-2">
          {SHELVES.map((s) => <button key={s.id} onClick={() => setShelf(s.id)} className={`chip ${shelf === s.id ? 'chip-on' : ''}`}>{s.label}</button>)}
        </div>
        <p className="text-sm font-medium mt-4 mb-2">Format</p>
        <div className="flex flex-wrap gap-2">
          {FORMATS.map((f) => <button key={f.id} onClick={() => setFormat(f.id)} className={`chip ${format === f.id ? 'chip-on' : ''}`}>{f.icon} {f.label}</button>)}
        </div>
        <div className="flex gap-3 mt-6">
          <button className="btn-ghost flex-1" onClick={onClose}>Cancel</button>
          <button className="btn-primary flex-[2]" disabled={busy || !(title.trim() || candidate)} onClick={add}>{busy ? 'Shelving…' : 'Add to library'}</button>
        </div>
        {manual && !candidate && <p className="text-xs text-muted mt-3">Tip: you can add a cover later from the book page.</p>}
      </motion.div>
    </motion.div>
  );
}
