import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useBooks } from '../lib/hooks';
import { statsFor, yearsWithReads } from '../lib/stats';
import { FORMATS } from '../lib/types';
import { formatDuration } from '../lib/util';
import { Cover } from '../components/Cover';
import { BookLink } from '../components/BookLink';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function getGoal() { try { return Number(localStorage.getItem('goal')) || 24; } catch { return 24; } }

export default function StatsPage() {
  const books = useBooks() ?? [];
  const years = useMemo(() => yearsWithReads(books), [books]);
  const [year, setYear] = useState<number | 'all'>(new Date().getFullYear());
  const s = useMemo(() => statsFor(books, year), [books, year]);
  const [goal, setGoal] = useState(getGoal);
  const max = Math.max(1, ...s.byMonth);
  const isThisYear = year === new Date().getFullYear();
  const pct = Math.min(1, s.finished.length / goal);

  return (
    <div>
      <header className="flex items-end justify-between pt-2 mb-5">
        <h1 className="font-serif text-3xl">Reading stats</h1>
        <select className="input !w-auto" value={year} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Year">
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
          <option value="all">All time</option>
        </select>
      </header>

      {isThisYear && (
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

      <div className="grid grid-cols-2 gap-3 mb-4">
        {[
          ['Books finished', s.finished.length],
          ['Pages read', s.pages.toLocaleString()],
          ['Hours listened', formatDuration(s.audioSeconds)],
          ['Average rating', s.avgRating ? `${s.avgRating.toFixed(1)} ★` : '—'],
        ].map(([label, v], i) => (
          <motion.div key={label as string} className="paper-card p-4" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <p className="text-xs text-muted">{label}</p>
            <p className="font-serif text-2xl mt-1">{v}</p>
            {label === 'Hours listened' && s.audioMissing > 0 && <p className="text-[11px] text-muted mt-1">{s.audioMissing} audiobook{s.audioMissing > 1 ? 's' : ''} without a length yet</p>}
          </motion.div>
        ))}
      </div>

      {year !== 'all' && (
        <section className="paper-card p-4 mb-4">
          <h2 className="font-serif text-lg mb-3">Books per month</h2>
          <div className="flex items-end gap-1.5 h-32">
            {s.byMonth.map((n, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted">{n || ''}</span>
                <motion.div className="w-full bg-accent/80 rounded-t" initial={{ height: 0 }} animate={{ height: `${(n / max) * 96}px` }} transition={{ delay: i * 0.03, type: 'spring', damping: 18 }} />
                <span className="text-[10px] text-muted">{MONTHS[i]}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="paper-card p-4 mb-4">
        <h2 className="font-serif text-lg mb-3">By format</h2>
        {FORMATS.map((f) => {
          const n = s.byFormat[f.id];
          const total = Math.max(1, Object.values(s.byFormat).reduce((a, b) => a + b, 0));
          return (
            <div key={f.id} className="flex items-center gap-3 mb-2 text-sm">
              <span className="w-28">{f.icon} {f.label}</span>
              <div className="flex-1 h-2.5 bg-ink/10 rounded-full overflow-hidden"><motion.div className="h-full bg-gold" initial={{ width: 0 }} animate={{ width: `${(n / total) * 100}%` }} /></div>
              <span className="w-6 text-right text-muted">{n}</span>
            </div>
          );
        })}
      </section>

      {s.topTags.length > 0 && (
        <section className="paper-card p-4 mb-4">
          <h2 className="font-serif text-lg mb-3">Top genres & tags</h2>
          <div className="flex flex-wrap gap-2">{s.topTags.map(([t, n]) => <span key={t} className="chip">#{t} <span className="text-muted">{n}</span></span>)}</div>
        </section>
      )}

      {s.finished.length > 0 && (
        <section className="mb-4">
          <h2 className="font-serif text-lg mb-3">Finished {year === 'all' ? 'ever' : `in ${year}`}</h2>
          <div className="grid grid-cols-4 gap-2">
            {s.finished.slice(0, 40).map((b) => <BookLink key={b.id} book={b}><Cover book={b} className="w-full aspect-[2/3]" /></BookLink>)}
          </div>
        </section>
      )}
    </div>
  );
}
