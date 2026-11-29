import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useBook } from '../lib/hooks';
import { deleteBook, updateBook, shelfTransition } from '../lib/db';
import { FORMATS, SHELVES, type Book, type Format, type ReadThrough } from '../lib/types';
import { activeRead, progressOf } from '../lib/progress';
import { Cover } from '../components/Cover';
import { StarRating } from '../components/StarRating';
import { Stamp } from '../components/Stamp';
import { closeBook } from '../lib/bookTransition';
import { formatDuration, uid, nowIso } from '../lib/util';

const audioLength = (b: Book) => b.durationSeconds ?? b.reads.find((r) => r.totalSeconds)?.totalSeconds;

const SHORT: Record<Book['shelf'], string> = { reading: 'Reading', want: 'To Read', read: 'Read', dnf: 'DNF' };

export default function BookPage() {
  const { id } = useParams();
  const book = useBook(id);
  const nav = useNavigate();
  const [stamp, setStamp] = useState(false);

  if (book === undefined) return null;
  if (!book || book.deleted) return <p className="pt-10 text-center text-muted">This book isn't in your library.</p>;

  const set = (patch: Partial<Book> | ((b: Book) => Partial<Book>)) => updateBook(book.id, patch);
  const changeShelf = (s: Book['shelf']) => {
    set((b) => shelfTransition(b, s));
    if (s === 'read') { setStamp(true); setTimeout(() => setStamp(false), 1700); }
  };

  return (
    <div className="pb-6" style={{ perspective: 1200 }}>
      <Stamp show={stamp} text={new Date().toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} />
      <button onClick={() => { if (!closeBook(book)) nav(-1); }} className="text-sm text-muted py-2 flex items-center gap-1" aria-label="Back">‹ Back</button>

      {/* The opening transition happens in BookOpenOverlay; the page itself just settles in. */}
      <motion.div className="flex gap-5 items-end" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}>
        <Cover book={book} large className="w-32 h-48 shrink-0" />
        <div className="min-w-0 pb-1">
          <h1 className="font-serif text-2xl leading-tight">{book.title}</h1>
          {book.subtitle && <p className="text-muted text-sm">{book.subtitle}</p>}
          <p className="mt-1">{book.authors.join(', ')}</p>
          {book.narrators?.length ? <p className="text-xs text-muted">Narrated by {book.narrators.join(', ')}</p> : null}
          {book.series ? <p className="text-xs text-accent mt-0.5">{book.series.name}{book.series.number ? ` · #${book.series.number}` : ''}</p> : null}
          <p className="text-xs text-muted mt-1">{[book.year, book.pages && `${book.pages} pages`, audioLength(book) && formatDuration(audioLength(book)), book.publisher].filter(Boolean).join(' · ')}</p>
          <div className="mt-2"><StarRating value={book.rating} onChange={(v) => set({ rating: v })} size={24} /></div>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="space-y-5 mt-6">
        <section className="paper-card p-4">
          <div className="grid grid-cols-4 gap-1 bg-ink/5 rounded-xl p-1">
            {SHELVES.map((s) => (
              <button key={s.id} onClick={() => changeShelf(s.id)} className={`relative text-xs py-2 rounded-lg ${book.shelf === s.id ? 'text-white' : 'text-muted'}`}>
                {book.shelf === s.id && <motion.span layoutId="shelf-pill" className="absolute inset-0 bg-accent rounded-lg" />}
                <span className="relative">{SHORT[s.id]}</span>
              </button>
            ))}
          </div>
          <p className="text-sm font-medium mt-4 mb-2">Formats you have</p>
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((f) => {
              const on = book.formats.includes(f.id);
              return <button key={f.id} onClick={() => set((b) => ({ formats: on ? b.formats.filter((x) => x !== f.id) : [...b.formats, f.id] }))} className={`chip ${on ? 'chip-on' : ''}`}>{f.icon} {f.label}</button>;
            })}
          </div>
          <label className="flex items-center gap-2 mt-4 text-sm"><input type="checkbox" checked={!!book.owned} onChange={(e) => set({ owned: e.target.checked })} /> I own a copy</label>
          <label className="flex items-center gap-2 mt-2 text-sm"><input type="checkbox" checked={!!book.favourite} onChange={(e) => set({ favourite: e.target.checked })} /> Favourite</label>
        </section>

        {book.shelf === 'reading' && <ProgressCard book={book} onFinish={() => changeShelf('read')} />}

        <ReadsCard book={book} />

        <section className="paper-card p-4 space-y-3">
          <h2 className="font-serif text-lg">Your thoughts</h2>
          <BlurTextarea label="Review (visible to friends)" value={book.review} onSave={(v) => set({ review: v })} />
          <BlurTextarea label="Private notes (only you)" value={book.notes} onSave={(v) => set({ notes: v })} />
          <BlurInput label="Tags (comma separated)" value={book.tags.join(', ')} onSave={(v) => set({ tags: v.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean) })} />
        </section>

        <QuotesCard book={book} />

        {book.description && (
          <section className="paper-card p-4">
            <h2 className="font-serif text-lg mb-2">About this book</h2>
            <p className="text-sm leading-relaxed whitespace-pre-line text-ink/85">{book.description}</p>
            {book.subjects?.length ? <p className="text-xs text-muted mt-3">{book.subjects.slice(0, 6).join(' · ')}</p> : null}
          </section>
        )}

        <details className="paper-card p-4">
          <summary className="font-medium cursor-pointer">Edit details</summary>
          <div className="space-y-2 mt-3">
            <BlurInput label="Title" value={book.title} onSave={(v) => v && set({ title: v })} />
            <BlurInput label="Authors" value={book.authors.join(', ')} onSave={(v) => set({ authors: v.split(',').map((a) => a.trim()).filter(Boolean) })} />
            <BlurInput label="Pages" value={book.pages?.toString() ?? ''} onSave={(v) => set({ pages: Number(v) || undefined })} />
            <BlurInput label="Cover image URL" value={book.coverUrl ?? ''} onSave={(v) => set({ coverUrl: v || undefined, spineColor: undefined })} />
            <BlurInput label="ISBN-13" value={book.isbn13 ?? ''} onSave={(v) => set({ isbn13: v || undefined })} />
            <BlurInput label="Audiobook length (e.g. 22h 2m)" value={book.durationSeconds ? formatDuration(book.durationSeconds) : ''} onSave={(v) => { const m = v.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/i); set({ durationSeconds: m && (m[1] || m[2]) ? (Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 : undefined }); }} />
            <BlurInput label="Narrators" value={book.narrators?.join(', ') ?? ''} onSave={(v) => set({ narrators: v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined })} />
            <div className="grid grid-cols-[1fr_5rem] gap-2">
              <BlurInput label="Series" value={book.series?.name ?? ''} onSave={(v) => set({ series: v ? { name: v, number: book.series?.number } : undefined })} />
              <BlurInput label="#" value={book.series?.number ?? ''} onSave={(v) => book.series && set({ series: { ...book.series, number: v || undefined } })} />
            </div>
          </div>
        </details>

        <button className="btn w-full text-accent bg-accent/10" onClick={async () => { if (confirm(`Remove "${book.title}" from your library?`)) { await deleteBook(book.id); nav('/'); } }}>Remove from library</button>
      </motion.div>
    </div>
  );
}

function ProgressCard({ book, onFinish }: { book: Book; onFinish: () => void }) {
  const r = activeRead(book);
  if (!r) return null;
  const setRead = (patch: Partial<ReadThrough>) => updateBook(book.id, (b) => ({ reads: b.reads.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) }));
  const p = progressOf(book);
  return (
    <section className="paper-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg">Progress</h2>
        <select className="input !w-auto !py-1 text-sm" value={r.format} onChange={(e) => setRead({ format: e.target.value as Format })} aria-label="Format for this read">
          {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.icon} {f.label}</option>)}
        </select>
      </div>
      <div className="h-2 rounded-full bg-ink/10 overflow-hidden my-3"><motion.div className="h-full bg-accent" animate={{ width: `${p * 100}%` }} /></div>

      {r.format === 'audiobook' ? (
        <div className="grid grid-cols-2 gap-3">
          <DurationInput label="Listened" seconds={r.progressSeconds} onChange={(s) => setRead({ progressSeconds: s })} />
          <DurationInput label="Total length" seconds={r.totalSeconds ?? book.durationSeconds} onChange={(s) => { setRead({ totalSeconds: s }); updateBook(book.id, { durationSeconds: s }); }} />
        </div>
      ) : r.format === 'ebook' && !book.pages ? (
        <label className="block text-sm">Percent read
          <input type="range" min={0} max={100} value={r.progressPercent ?? 0} onChange={(e) => setRead({ progressPercent: Number(e.target.value) })} className="w-full accent-[rgb(var(--accent))]" />
        </label>
      ) : (
        <label className="block text-sm">Page {r.progressPages ?? 0}{book.pages ? ` of ${book.pages}` : ''}
          <input type="range" min={0} max={book.pages ?? 1000} value={r.progressPages ?? 0} onChange={(e) => setRead({ progressPages: Number(e.target.value) })} className="w-full accent-[rgb(var(--accent))]" />
        </label>
      )}
      <ReadingTimer book={book} />
      <button className="btn-primary w-full mt-3" onClick={onFinish}>I finished it! 🎉</button>
    </section>
  );
}

function ReadingTimer({ book }: { book: Book }) {
  const key = `timer:${book.id}`;
  const [start, setStart] = useState<number | null>(() => { try { return Number(localStorage.getItem(key)) || null; } catch { return null; } });
  const [, tick] = useState(0);
  useEffect(() => { if (!start) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [start]);
  const elapsed = start ? Math.floor((Date.now() - start) / 1000) : 0;
  const toggle = async () => {
    if (!start) { const s = Date.now(); setStart(s); try { localStorage.setItem(key, String(s)); } catch { /* ignore */ } return; }
    const minutes = Math.max(1, Math.round(elapsed / 60));
    await updateBook(book.id, (b) => ({ sessions: [...b.sessions, { id: uid(), date: nowIso(), minutes }] }));
    setStart(null); try { localStorage.removeItem(key); } catch { /* ignore */ }
  };
  const total = book.sessions.reduce((a, s) => a + s.minutes, 0);
  return (
    <div className="flex items-center justify-between mt-4 text-sm">
      <span className="text-muted">Time logged: {formatDuration(total * 60)}</span>
      <button onClick={toggle} className={`btn ${start ? 'bg-accent text-white' : 'btn-ghost'} !py-1.5`}>
        {start ? `⏹ ${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}` : '⏱ Start reading'}
      </button>
    </div>
  );
}

function ReadsCard({ book }: { book: Book }) {
  if (!book.reads.length) return null;
  const setRead = (id: string, patch: Partial<ReadThrough>) => updateBook(book.id, (b) => ({ reads: b.reads.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <section className="paper-card p-4">
      <h2 className="font-serif text-lg mb-2">Reading history</h2>
      <ul className="space-y-3">
        {book.reads.map((r, i) => (
          <li key={r.id} className="text-sm">
            <p className="font-medium">{FORMATS.find((f) => f.id === r.format)?.icon} Read #{i + 1} · <span className="capitalize text-muted">{r.status === 'dnf' ? 'did not finish' : r.status}</span></p>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <label className="text-xs text-muted">Started<input type="date" className="input !py-1" value={r.startedAt ?? ''} onChange={(e) => setRead(r.id, { startedAt: e.target.value || undefined })} /></label>
              <label className="text-xs text-muted">Finished<input type="date" className="input !py-1" value={r.finishedAt ?? ''} onChange={(e) => setRead(r.id, { finishedAt: e.target.value || undefined })} /></label>
            </div>
          </li>
        ))}
      </ul>
      {book.shelf === 'read' && (
        <button className="btn-ghost w-full mt-3 text-sm" onClick={() => updateBook(book.id, (b) => shelfTransition({ ...b, shelf: 'want' }, 'reading'))}>Start a re-read</button>
      )}
    </section>
  );
}

function QuotesCard({ book }: { book: Book }) {
  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const add = () => {
    if (!text.trim()) return;
    updateBook(book.id, (b) => ({ quotes: [...b.quotes, { id: uid(), text: text.trim(), page: Number(page) || undefined, createdAt: nowIso() }] }));
    setText(''); setPage('');
  };
  return (
    <section className="paper-card p-4">
      <h2 className="font-serif text-lg mb-2">Quotes</h2>
      {book.quotes.map((q) => (
        <blockquote key={q.id} className="border-l-2 border-gold pl-3 my-3 font-serif italic text-sm relative group">
          “{q.text}”{q.page ? <span className="not-italic text-muted text-xs"> — p. {q.page}</span> : null}
          <button className="ml-2 text-xs text-muted not-italic" aria-label="Delete quote" onClick={() => updateBook(book.id, (b) => ({ quotes: b.quotes.filter((x) => x.id !== q.id) }))}>✕</button>
        </blockquote>
      ))}
      <textarea className="input text-sm" rows={2} placeholder="Add a favourite line…" value={text} onChange={(e) => setText(e.target.value)} aria-label="New quote" />
      <div className="flex gap-2 mt-2">
        <input className="input !w-24 text-sm" placeholder="Page" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))} aria-label="Page" />
        <button className="btn-ghost flex-1 text-sm" onClick={add}>Save quote</button>
      </div>
    </section>
  );
}

function BlurTextarea({ label, value, onSave }: { label: string; value?: string; onSave: (v: string | undefined) => void }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  return <label className="block text-sm"><span className="text-muted">{label}</span><textarea className="input mt-1" rows={3} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value ?? '') && onSave(v.trim() || undefined)} /></label>;
}
function BlurInput({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <label className="block text-sm"><span className="text-muted">{label}</span><input className="input mt-1" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v.trim())} /></label>;
}
function DurationInput({ label, seconds = 0, onChange }: { label: string; seconds?: number; onChange: (s: number) => void }) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
  return (
    <label className="text-sm block"><span className="text-muted">{label}</span>
      <div className="flex gap-1 mt-1 items-center">
        <input className="input !px-2 text-center" inputMode="numeric" value={h} onChange={(e) => onChange((Number(e.target.value) || 0) * 3600 + m * 60)} aria-label={`${label} hours`} />h
        <input className="input !px-2 text-center" inputMode="numeric" value={m} onChange={(e) => onChange(h * 3600 + Math.min(59, Number(e.target.value) || 0) * 60)} aria-label={`${label} minutes`} />m
      </div>
    </label>
  );
}
