import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { MONTHS, type Row } from '../lib/insights';

/** One hue per chart (never ranked colours). Tones map to theme tokens so day and night both work. */
const TONE = { accent: 'bg-accent', muted: 'bg-muted', gold: 'bg-gold' } as const;
export type Tone = keyof typeof TONE;

export function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="paper-card p-4 mb-4">
      <h2 className="font-serif text-lg leading-tight">{title}</h2>
      {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted py-2">{children}</p>;
}

/** Horizontal ranked bars: label and figure on one line, a thin bar below. Rows can be tapped. */
export function RankedBars({ rows, max, suffix = '', tone = 'accent', onSelect, format }: {
  rows: Row[]; max?: number; suffix?: string; tone?: Tone; onSelect?: (r: Row) => void; format?: (v: number) => string;
}) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => {
        const figure = `${format ? format(r.value) : r.value}${suffix}`;
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm">{r.label}</span>
              <span className="shrink-0 text-sm tabular-nums"><b>{figure}</b>{r.note && <span className="text-xs text-muted ml-1.5">{r.note}</span>}</span>
            </span>
            <span className="block mt-1 h-2 rounded-full bg-ink/10 overflow-hidden">
              <motion.span className={`block h-full rounded-r-full ${TONE[tone]}`} initial={{ width: 0 }} animate={{ width: `${Math.max(2, (r.value / m) * 100)}%` }}
                transition={{ delay: i * 0.04, duration: 0.6, ease: 'easeOut' }} />
            </span>
          </>
        );
        const tip = `${r.label}: ${figure}${r.note ? ` (${r.note})` : ''}`;
        return (
          <li key={r.key}>
            {onSelect
              ? <button type="button" onClick={() => onSelect(r)} className="block w-full text-left rounded-lg -mx-1 px-1 py-0.5 hover:bg-ink/5 active:bg-ink/10" title={tip}>{body}</button>
              : <div title={tip}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** Column chart. The peak is emphasised, the rest recede. Tap any column to read its value. */
export function Columns({ values, labels, unit, ariaLabel, height = 112, highlight = 'peak' }: {
  values: number[]; labels: string[]; unit: string; ariaLabel: string; height?: number; highlight?: 'peak' | 'none';
}) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(...values));
  const active = sel ?? (highlight === 'peak' ? peak : null);
  // With no column selected, every column tied for the peak is emphasised (not just the first).
  const lit = (i: number) => (sel != null ? i === sel : highlight === 'peak' && values[i] === max && max > 0);
  const plural = (n: number) => `${n} ${n === 1 ? unit : unit + 's'}`;
  return (
    <div>
      <p className="text-sm h-5 mb-1" aria-live="polite">
        {active != null && <><b>{labels[active]}</b> <span className="text-muted">· {plural(values[active])}{sel == null && highlight === 'peak' ? (values.filter((x) => x === max).length > 1 ? ' (tied peak)' : ' (peak)') : ''}</span></>}
      </p>
      <div role="img" aria-label={ariaLabel} className="flex items-end gap-1.5" style={{ height }}>
        {values.map((v, i) => (
          <button key={i} type="button" onClick={() => setSel(sel === i ? null : i)} title={`${labels[i]}: ${plural(v)}`} aria-label={`${labels[i]}: ${plural(v)}`}
            className="flex-1 h-full flex items-end justify-center rounded-t-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
            <motion.span className={`block w-full max-w-[28px] rounded-t-[4px] ${lit(i) ? 'bg-accent' : 'bg-accent/40'}`} initial={{ height: 0 }}
              animate={{ height: v ? Math.max(3, (v / max) * (height - 4)) : 2 }} transition={{ delay: i * 0.025, type: 'spring', damping: 20 }}
              style={v ? undefined : { opacity: 0.35 }} />
          </button>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1 border-t border-ink/10 pt-1" aria-hidden>
        {labels.map((l, i) => <span key={i} className={`flex-1 text-center text-[10px] ${lit(i) ? 'text-ink font-medium' : 'text-muted'}`}>{l}</span>)}
      </div>
      <TableView labels={labels} values={values} unit={unit} />
    </div>
  );
}

function TableView({ labels, values, unit }: { labels: string[]; values: number[]; unit: string }) {
  return (
    <details className="mt-2 text-xs text-muted">
      <summary className="cursor-pointer select-none">Show as table</summary>
      <table className="mt-1 w-full"><tbody>{labels.map((l, i) => <tr key={i}><td className="py-0.5">{l}</td><td className="text-right tabular-nums text-ink">{values[i]} {values[i] === 1 ? unit : unit + 's'}</td></tr>)}</tbody></table>
    </details>
  );
}

/** Year × month grid: one hue, darker means more books. */
export function Heatmap({ rows }: { rows: { year: number; months: number[] }[] }) {
  const [sel, setSel] = useState<{ y: number; m: number } | null>(null);
  const max = Math.max(1, ...rows.flatMap((r) => r.months));
  const level = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const OP = [0, 0.22, 0.42, 0.68, 1];
  const readout = sel ? `${MONTHS[sel.m]} ${sel.y} · ${rows.find((r) => r.year === sel.y)!.months[sel.m]} books` : 'Tap a square';
  return (
    <div>
      <p className="text-sm h-5 mb-1 text-muted" aria-live="polite">{readout}</p>
      <div role="img" aria-label="Books finished by month and year" className="grid gap-[3px]" style={{ gridTemplateColumns: '34px repeat(12, minmax(0, 1fr))' }}>
        <span />
        {MONTHS.map((m, i) => <span key={i} className="text-[9px] text-center text-muted">{m[0]}</span>)}
        {rows.map((r) => (
          <FragmentRow key={r.year} year={r.year}>
            {r.months.map((v, m) => (
              <button key={m} type="button" onClick={() => setSel({ y: r.year, m })} title={`${MONTHS[m]} ${r.year}: ${v}`} aria-label={`${MONTHS[m]} ${r.year}: ${v} books`}
                className={`aspect-square rounded-[3px] ${v === 0 ? 'bg-ink/[.07]' : 'bg-accent'} ${sel?.y === r.year && sel.m === m ? 'ring-2 ring-ink/70' : ''}`}
                style={v ? { opacity: OP[level(v)] } : undefined} />
            ))}
          </FragmentRow>
        ))}
      </div>
      <div className="flex items-center justify-end gap-1 mt-2 text-[10px] text-muted" aria-hidden>
        less {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`w-3 h-3 rounded-[3px] ${l === 0 ? 'bg-ink/[.07]' : 'bg-accent'}`} style={l ? { opacity: OP[l] } : undefined} />)} more
      </div>
    </div>
  );
}
const FragmentRow = ({ year, children }: { year: number; children: ReactNode }) => (<><span className="text-[10px] text-muted self-center">{year}</span>{children}</>);

/** One whole split into a few parts, read at a glance. Names live in the legend. */
export function SplitBar({ parts }: { parts: { label: string; value: number; cls: string }[] }) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div>
      <div className="flex gap-[2px] h-10 rounded-lg overflow-hidden" role="img" aria-label={shown.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}>
        {shown.map((p) => {
          const pct = (p.value / total) * 100;
          return (
            <motion.div key={p.label} className={`${p.cls} text-paper text-xs font-semibold grid place-items-center overflow-hidden`} initial={{ flexGrow: 0 }} animate={{ flexGrow: p.value }} style={{ flexBasis: 0 }} title={`${p.label}: ${p.value}`}>
              {pct >= 14 ? `${Math.round(pct)}%` : ''}
            </motion.div>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm">
        {shown.map((p) => <li key={p.label} className="flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${p.cls}`} />{p.label} <span className="text-muted">{p.value} · {Math.round((p.value / total) * 100)}%</span></li>)}
      </ul>
    </div>
  );
}

export function Tile({ label, value, sub, to }: { label: string; value: ReactNode; sub?: ReactNode; to?: ReactNode }) {
  return (
    <div className="paper-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-serif text-2xl mt-1 leading-tight">{value}</p>
      {sub && <p className="text-[11px] text-muted mt-1 line-clamp-2">{sub}</p>}
      {to}
    </div>
  );
}
