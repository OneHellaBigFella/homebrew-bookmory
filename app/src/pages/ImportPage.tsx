import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { parseImportFile, draftToBook, type Draft } from '../lib/imports';
import { db, dedupeKey } from '../lib/db';
import { enrichLibrary, fillAudioLengths } from '../lib/enrich';
import { scheduleSync } from '../lib/sync';
import { SHELVES } from '../lib/types';
import { Cover } from '../components/Cover';

interface Preview { source: string; fresh: Draft[]; dupes: { draft: Draft; existingId: string }[] }

export default function ImportPage() {
  const nav = useNavigate();
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState<string>();
  const [mode, setMode] = useState<'skip' | 'update'>('skip');
  const [busy, setBusy] = useState(false);

  const onFile = async (file?: File) => {
    if (!file) return;
    setError(undefined);
    try {
      const { source, drafts } = await parseImportFile(file);
      if (!drafts.length) throw new Error('No books found in that file.');
      const existing = new Map((await db.books.filter((b) => !b.deleted).toArray()).map((b) => [dedupeKey(b), b.id]));
      const fresh: Draft[] = [], dupes: Preview['dupes'] = [];
      const seen = new Set<string>();
      for (const d of drafts) {
        const k = dedupeKey(d);
        if (existing.has(k)) dupes.push({ draft: d, existingId: existing.get(k)! });
        else if (!seen.has(k)) { seen.add(k); fresh.push(d); }
      }
      setPreview({ source, fresh, dupes });
    } catch (e) { setError((e as Error).message); }
  };

  const run = async () => {
    if (!preview) return;
    setBusy(true);
    await db.books.bulkPut(preview.fresh.map(draftToBook));
    if (mode === 'update') {
      for (const { draft, existingId } of preview.dupes) {
        const cur = await db.books.get(existingId);
        if (!cur) continue;
        await db.books.put({
          ...cur, shelf: draft.shelf, reads: draft.reads.length ? draft.reads : cur.reads, rating: draft.rating ?? cur.rating,
          review: draft.review ?? cur.review, notes: draft.notes ?? cur.notes, tags: [...new Set([...cur.tags, ...draft.tags])],
          formats: [...new Set([...cur.formats, ...draft.formats])], sessions: [...cur.sessions, ...draft.sessions],
          updatedAt: new Date().toISOString(), dirty: 1,
        });
      }
    }
    scheduleSync(100);
    void fillAudioLengths().then(() => enrichLibrary());
    nav('/');
  };

  const counts = preview && SHELVES.map((s) => [s.label, preview.fresh.filter((d) => d.shelf === s.id).length] as const);

  return (
    <div>
      <h1 className="font-serif text-3xl pt-2">Import your library</h1>
      <p className="text-muted mt-1 mb-5 text-sm">Bring everything over from another app. Nothing is saved until you confirm.</p>

      {!preview && (
        <div className="space-y-4">
          <label className="paper-card p-6 flex flex-col items-center text-center cursor-pointer border-2 border-dashed border-ink/15 hover:border-accent/50 transition">
            <span className="text-4xl mb-2">📦</span>
            <span className="font-medium">Choose an export file</span>
            <span className="text-xs text-muted mt-1">Goodreads .csv or Bookmory .xlsx</span>
            <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {error && <p className="text-accent text-sm">{error}</p>}
          <details className="paper-card p-4 text-sm">
            <summary className="font-medium cursor-pointer">How do I get my export?</summary>
            <p className="mt-3"><b>Goodreads:</b> on the website go to My Books → Import and export → Export Library, then download the .csv file.</p>
            <p className="mt-2"><b>Bookmory:</b> use the app's export option to save your library as an Excel (.xlsx) file, then pick that file here.</p>
          </details>
        </div>
      )}

      {preview && counts && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <section className="paper-card p-4">
            <p className="font-serif text-xl">{preview.fresh.length} new books from {preview.source === 'goodreads' ? 'Goodreads' : 'Bookmory'}</p>
            <ul className="text-sm text-muted mt-2 grid grid-cols-2 gap-1">{counts.map(([l, n]) => <li key={l}>{l}: <b className="text-ink">{n}</b></li>)}</ul>
            {preview.dupes.length > 0 && (
              <div className="mt-4 text-sm">
                <p>{preview.dupes.length} already in your library:</p>
                <label className="flex items-center gap-2 mt-2"><input type="radio" checked={mode === 'skip'} onChange={() => setMode('skip')} /> Skip them</label>
                <label className="flex items-center gap-2 mt-1"><input type="radio" checked={mode === 'update'} onChange={() => setMode('update')} /> Update shelf, dates and ratings from the file</label>
              </div>
            )}
          </section>
          <div className="grid grid-cols-5 gap-2">
            {preview.fresh.slice(0, 20).map((d, i) => <Cover key={i} book={d} className="w-full aspect-[2/3]" />)}
          </div>
          {preview.fresh.length > 20 && <p className="text-xs text-muted text-center">…and {preview.fresh.length - 20} more</p>}
          <p className="text-xs text-muted">After importing, covers and missing details are filled in from Open Library in the background.</p>
          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => setPreview(undefined)}>Back</button>
            <button className="btn-primary flex-[2]" disabled={busy} onClick={run}>{busy ? 'Importing…' : `Import ${preview.fresh.length}${mode === 'update' && preview.dupes.length ? ` + update ${preview.dupes.length}` : ''}`}</button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
