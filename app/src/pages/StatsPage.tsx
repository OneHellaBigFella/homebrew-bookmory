import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useBooks } from '../lib/hooks';
import { statsFor, yearsWithReads } from '../lib/stats';
import { insightsFor, MONTHS } from '../lib/insights';
import { FORMATS, type Book } from '../lib/types';
import { formatDuration } from '../lib/util';
import { genresOf } from '../lib/tags';
import { Cover } from '../components/Cover';
import { BookLink } from '../components/BookLink';
import { Card, Columns, Empty, Heatmap, RankedBars, SplitBar, Tile } from '../components/charts';

const HALF_STARS = ['½', '1', '1½', '2', '2½', '3', '3½', '4', '4½', '5'];
const getGoal = () => { try { return Number(localStorage.getItem('goal')) || 24; } catch { return 24; } };
const days = (n: number) => `${Math.round(n)} day${Math.round(n) === 1 ? '' : 's'}`;

export default function StatsPage() {
  const books = useBooks() ?? [];
  const nav = useNavigate();
  const years = useMemo(() => yearsWithReads(books), [books]);
  const [year, setYear] = useState<number | 'all'>('all');
  const s = useMemo(() => statsFor(books, year), [books, year]);
  const i = useMemo(() => insightsFor(books, year), [books, year]);
  const [goal, setGoal] = useState(getGoal);
  const thisYear = new Date().getFullYear();
  const pct = Math.min(1, s.finished.length / goal);
  const scopeLabel = year === 'all' ? 'ever' : `in ${year}`;
  const hasData = i.reads > 0 || i.droppedBooks > 0;

  return (
    <div>
      <header className="pt-2 mb-3">
        <h1 className="font-serif text-3xl">Insights</h1>
        <p className="text-sm text-muted">What your reading says about you</p>
      </header>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 mb-5" role="tablist" aria-label="Time range">
        {(['all', ...years] as const).map((y) => (
          <button key={y} role="tab" aria-selected={year === y} onClick={() => setYear(y)} className={`chip shrink-0 ${year === y ? 'chip-on' : ''}`}>{y === 'all' ? 'All time' : y}</button>
        ))}
      </div>

      {year === thisYear && (
        <section className="paper-card p-5 flex items-center gap-5 mb-4">
          <svg viewBox="0 0 100 100" className="w-28 h-28 -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="10" />
            <motion.circle cx="50" cy="50" r="42" fill="none" stroke="rgb(var(--accent))" strokeWidth="10" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 42} initial={{ strokeDashoffset: 2 * Math.PI * 42 }} animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - pct) }} transition={{ duration: 1.2, ease: 'easeOut' }} />
          </svg>
          <div>
            <p className="text-sm text-muted">{year} reading goal</p>
            <p className="font-serif text-3xl">{s.finished.length}<span className="text-muted text-xl"> / {goal}</span></p>
            <label className="text-xs text-muted flex items-center gap-2 mt-1">Goal
              <input type="number" min={1} className="input !w-20 !py-1" value={goal} onChange={(e) => { const g = Math.max(1, Number(e.target.value) || 1); setGoal(g); try { localStorage.setItem('goal', String(g)); } catch { /* ignore */ } }} />
            </label>
          </div>
        </section>
      )}

      {!hasData ? (
        <section className="paper-card p-6 text-center"><p className="text-4xl mb-2">📊</p><p className="font-serif text-xl">Nothing to show yet</p><p className="text-sm text-muted mt-1">Finish a book {year === 'all' ? '' : `in ${year} `}and your insights will appear here.</p></section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <Tile label="Books finished" value={s.finished.length} sub={i.reads > s.finished.length ? `${i.reads} reads including re-reads` : undefined} />
            <Tile label="Pages read" value={s.pages.toLocaleString()} />
            <Tile label="Hours listened" value={formatDuration(s.audioSeconds)} sub={s.audioMissing > 0 ? `${s.audioMissing} audiobook${s.audioMissing > 1 ? 's' : ''} without a length yet` : undefined} />
            <Tile label="Average rating" value={i.avgRating ? `${i.avgRating.toFixed(1)} ★` : '—'} sub={i.rated ? `${i.rated} of ${i.books} books rated` : 'Rate books to see this'} />
            <Tile label="Typical book takes" value={i.medianDays != null ? days(i.medianDays) : '—'} sub="median, start to finish" />
            <Tile label="Average length" value={i.pagesAvg ? `${i.pagesAvg} pages` : '—'} />
          </div>

          {i.highlights.length > 0 && (
            <Card title="Highlights">
              <ul className="space-y-2.5">
                {i.highlights.map((h, k) => (
                  <motion.li key={h.text} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.05 }} className="flex gap-3 text-sm leading-snug">
                    <span className="text-lg leading-none" aria-hidden>{h.icon}</span><span>{h.text}</span>
                  </motion.li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Most-read authors" hint={`By books finished ${scopeLabel}. Tap one to see their books.`}>
            {i.topAuthors.length ? <RankedBars rows={i.topAuthors} onSelect={(r) => nav(`/?q=${encodeURIComponent(r.label)}`)} /> : <Empty>No authors yet.</Empty>}
          </Card>

          <Card title="Genres you read most" hint="From your tags. Tap one to see those books.">
            {i.topGenres.length ? <RankedBars rows={i.topGenres} onSelect={(r) => nav(`/?tag=${encodeURIComponent(r.label)}`)} /> : <Empty>Add tags to your books to see genres here.</Empty>}
          </Card>

          {i.split.fiction + i.split.nonfiction > 0 && (
            <Card title="Fiction vs non-fiction">
              <SplitBar parts={[
                { label: 'Fiction', value: i.split.fiction, cls: 'bg-accent' },
                { label: 'Non-fiction', value: i.split.nonfiction, cls: 'bg-muted' },
                { label: 'Both', value: i.split.mixed, cls: 'bg-gold' },
                { label: 'Untagged', value: i.split.untagged, cls: 'bg-ink/25' },
              ]} />
            </Card>
          )}

          <Card title="What you drop" hint="Genres where you've dropped books, as a share of the books you started (3+ started).">
            {i.droppedGenres.length ? <RankedBars rows={i.droppedGenres} tone="muted" suffix="%" max={100} onSelect={(r) => nav(`/?tag=${encodeURIComponent(r.label)}`)} />
              : <Empty>{i.droppedBooks ? 'Not enough dropped books in any one genre to see a pattern.' : 'You haven’t dropped any books. Impressive.'}</Empty>}
            {i.droppedList.length > 0 && (
              <div className="mt-4">
                <p className="text-xs text-muted mb-2">{i.droppedBooks} book{i.droppedBooks === 1 ? '' : 's'} set aside{i.droppedBooks > i.droppedList.length ? ` (latest ${i.droppedList.length})` : ''}</p>
                <ul className="divide-y divide-ink/10">
                  {i.droppedList.map((b: Book) => (
                    <li key={b.id}>
                      <BookLink book={b} className="flex items-center gap-3 py-2">
                        <Cover book={b} className="w-8 h-12 shrink-0" />
                        <span className="min-w-0 flex-1"><span className="block text-sm font-medium truncate">{b.title}</span><span className="block text-xs text-muted truncate">{[b.authors[0], genresOf(b.tags).slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</span></span>
                      </BookLink>
                    </li>
                  ))}
                </ul>
                {i.droppedUntagged > 0 && <p className="text-[11px] text-muted mt-2">{i.droppedUntagged} of these have no genre tags, so they don't count towards the percentages above.</p>}
              </div>
            )}
          </Card>

          {i.ratedGenres.length > 0 && (
            <Card title="Best-rated genres" hint="Average star rating, for genres with 3+ rated books.">
              <RankedBars rows={i.ratedGenres} max={5} suffix="★" format={(v) => v.toFixed(1)} onSelect={(r) => nav(`/?tag=${encodeURIComponent(r.label)}`)} />
            </Card>
          )}

          {i.rated > 0 && (
            <Card title="How you rate" hint={`${i.rated} of ${i.books} books rated${i.lovedShare != null ? ` · ${Math.round(i.lovedShare * 100)}% got 4★ or more` : ''}`}>
              <Columns values={i.ratingHist} labels={HALF_STARS} unit="book" ariaLabel="Number of books at each star rating" />
            </Card>
          )}

          {i.medianDays != null && (
            <Card title="How fast you read" hint="Days from the day you started to the day you finished.">
              <div className="grid grid-cols-2 gap-3 mb-4">
                {i.fastest && <PaceTile label="Fastest" read={i.fastest} />}
                {i.slowest && <PaceTile label="Slowest" read={i.slowest} />}
              </div>
              {i.paceByFormat.length > 0 && <>
                <p className="text-xs text-muted mb-2">Median days by format</p>
                <RankedBars rows={i.paceByFormat} tone="gold" suffix=" days" format={(v) => String(Math.round(v))} />
              </>}
            </Card>
          )}

          {(i.perYear.length > 1 || i.byMonth.some(Boolean)) && (
            <Card title="Reading rhythm">
              {year === 'all' && i.perYear.length > 1 && <>
                <p className="text-xs text-muted mb-1">Books finished per year</p>
                <Columns values={i.perYear.map((p) => p[1])} labels={i.perYear.map((p) => String(p[0]))} unit="book" ariaLabel="Books finished per year" />
                <div className="h-5" />
              </>}
              <p className="text-xs text-muted mb-1">{year === 'all' ? 'Which months you finish the most' : `Books finished each month of ${year}`}</p>
              <Columns values={i.byMonth} labels={MONTHS} unit="book" ariaLabel="Books finished by month" highlight="peak" />
              {year === 'all' && i.heat.length > 1 && <>
                <div className="h-5" />
                <p className="text-xs text-muted mb-1">Every month, year by year</p>
                <Heatmap rows={i.heat} />
              </>}
            </Card>
          )}

          {(i.longest || i.decades.length > 0) && (
            <Card title="Size and age of what you read">
              {i.longest && i.shortest && i.longest.id !== i.shortest.id && (
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <BookTile label="Longest" book={i.longest} sub={`${i.longest.pages!.toLocaleString()} pages`} />
                  <BookTile label="Shortest" book={i.shortest} sub={`${i.shortest.pages!.toLocaleString()} pages`} />
                </div>
              )}
              {i.decades.length > 0 && <>
                <p className="text-xs text-muted mb-1">By decade first published{i.oldest ? ` · oldest: “${i.oldest.title}” (${i.oldest.year})` : ''}</p>
                <Columns values={i.decades.map((d) => d.value)} labels={i.decades.map((d) => d.label.replace(/^\d\d/, "'"))} unit="book" ariaLabel="Books by decade published" highlight="peak" />
              </>}
            </Card>
          )}

          <Card title="By format" hint="Reads finished in each format.">
            <RankedBars rows={FORMATS.map((f) => ({ key: f.id, label: `${f.icon} ${f.label}`, value: s.byFormat[f.id] }))} />
          </Card>

          {s.finished.length > 0 && (
            <section className="mb-4">
              <h2 className="font-serif text-lg mb-3">Finished {scopeLabel}</h2>
              <div className="grid grid-cols-4 gap-2">
                {s.finished.slice(0, 40).map((b) => <BookLink key={b.id} book={b}><Cover book={b} className="w-full aspect-[2/3]" /></BookLink>)}
              </div>
              {s.finished.length > 40 && <p className="text-xs text-muted text-center mt-2">Showing 40 of {s.finished.length}</p>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function PaceTile({ label, read }: { label: string; read: { book: Book; days: number } }) {
  return <BookTile label={label} book={read.book} sub={days(read.days)} />;
}

function BookTile({ label, book, sub }: { label: string; book: Book; sub: string }) {
  return (
    <BookLink book={book} className="block rounded-xl bg-ink/5 p-3">
      <span className="flex gap-3 items-center">
        <Cover book={book} className="w-9 h-[54px] shrink-0" />
        <span className="min-w-0">
          <span className="block text-[11px] text-muted">{label}</span>
          <span className="block font-serif text-lg leading-tight">{sub}</span>
          <span className="block text-xs text-muted truncate">{book.title}</span>
        </span>
      </span>
    </BookLink>
  );
}
