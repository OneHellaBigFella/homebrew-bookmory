import type { Book, Format, ReadThrough } from './types';
import { genresOf, hasCanonTag } from './tags';
import { normalize } from './util';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface Row {
  key: string;
  label: string;
  value: number;
  /** extra text shown beside the value, e.g. "3 of 8 dropped" */
  note?: string;
}

export interface PaceRead { book: Book; days: number }

export interface Insights {
  books: number; // distinct books finished in scope
  reads: number; // finished reads (re-reads count)
  droppedBooks: number;
  topAuthors: Row[];
  topGenres: Row[];
  droppedGenres: Row[]; // value = drop rate in %, only genres with 3+ books started
  droppedList: Book[]; // the dropped books themselves, newest first
  droppedUntagged: number;
  ratedGenres: Row[];
  split: { fiction: number; nonfiction: number; mixed: number; untagged: number };
  medianDays?: number;
  fastest?: PaceRead;
  slowest?: PaceRead;
  paceByFormat: Row[]; // median days per format
  pagesAvg?: number;
  longest?: Book;
  shortest?: Book;
  ratingHist: number[]; // index 0..9 → 0.5..5
  rated: number;
  avgRating?: number;
  lovedShare?: number; // share of rated books at 4★ or above
  perYear: [number, number][];
  byMonth: number[];
  heat: { year: number; months: number[] }[];
  decades: Row[];
  oldest?: Book;
  highlights: { icon: string; text: string }[];
}

const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const day = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? Date.parse(d.slice(0, 10) + 'T00:00:00Z') : NaN);
const round1 = (n: number) => Math.round(n * 10) / 10;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function insightsFor(books: Book[], year: number | 'all'): Insights {
  const inScope = (d?: string) => year === 'all' || (!!d && d.startsWith(String(year)));
  type F = { book: Book; read: ReadThrough };
  const finished: F[] = [];
  const dropped: F[] = [];
  for (const book of books) for (const read of book.reads) {
    if (read.status === 'finished' && inScope(read.finishedAt)) finished.push({ book, read });
    else if (read.status === 'dnf' && inScope(read.finishedAt)) dropped.push({ book, read });
  }
  const uniq = (list: F[]) => [...new Map(list.map((f) => [f.book.id, f.book])).values()];
  const fBooks = uniq(finished);
  // A book you later finished wasn't really dropped.
  const dBooks = uniq(dropped).filter((b) => !fBooks.some((x) => x.id === b.id));

  // ----- authors
  const authors = new Map<string, { label: string; n: number; ratings: number[] }>();
  for (const b of fBooks) for (const a of b.authors) {
    const key = normalize(a);
    if (!key) continue;
    const e = authors.get(key) ?? { label: a, n: 0, ratings: [] };
    e.n++; if (b.rating) e.ratings.push(b.rating);
    authors.set(key, e);
  }
  const topAuthors: Row[] = [...authors.entries()]
    .map(([key, e]) => ({ key: e.label, label: e.label, value: e.n, note: e.ratings.length ? `avg ${round1(mean(e.ratings)!)}★` : undefined, avg: mean(e.ratings) ?? 0 }))
    .sort((a, b) => b.value - a.value || b.avg - a.avg || a.label.localeCompare(b.label))
    .slice(0, 8)
    .map(({ avg: _a, ...r }) => r);

  // ----- genres
  const genres = new Map<string, { finished: number; dropped: number; ratings: number[] }>();
  const g = (k: string) => { let e = genres.get(k); if (!e) genres.set(k, (e = { finished: 0, dropped: 0, ratings: [] })); return e; };
  for (const b of fBooks) for (const k of genresOf(b.tags)) { const e = g(k); e.finished++; if (b.rating) e.ratings.push(b.rating); }
  let droppedUntagged = 0;
  for (const b of dBooks) { const ks = genresOf(b.tags); if (!ks.length) droppedUntagged++; for (const k of ks) g(k).dropped++; }

  const topGenres: Row[] = [...genres.entries()].filter(([, e]) => e.finished > 0)
    .map(([k, e]) => ({ key: k, label: k, value: e.finished }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, 8);
  // A drop *rate* is only meaningful with a few books behind it, so require 3+ started.
  const droppedGenres: Row[] = [...genres.entries()].filter(([, e]) => e.dropped > 0 && e.finished + e.dropped >= 3)
    .map(([k, e]) => ({ key: k, label: k, value: Math.round((e.dropped / (e.finished + e.dropped)) * 100), note: `${e.dropped} of ${e.finished + e.dropped} dropped`, dropped: e.dropped }))
    .sort((a, b) => b.value - a.value || b.dropped - a.dropped || a.label.localeCompare(b.label)).slice(0, 6)
    .map(({ dropped: _d, ...r }) => r);
  const droppedList = [...dBooks].sort((a, b) => (b.reads.at(-1)?.finishedAt ?? '').localeCompare(a.reads.at(-1)?.finishedAt ?? '')).slice(0, 8);
  const ratedGenres: Row[] = [...genres.entries()].filter(([, e]) => e.ratings.length >= 3)
    .map(([k, e]) => ({ key: k, label: k, value: round1(mean(e.ratings)!), note: `${e.ratings.length} rated` }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, 6);

  // ----- fiction vs non-fiction
  const split = { fiction: 0, nonfiction: 0, mixed: 0, untagged: 0 };
  for (const b of fBooks) {
    const f = hasCanonTag(b.tags, 'Fiction'), n = hasCanonTag(b.tags, 'Non-Fiction');
    if (f && n) split.mixed++; else if (f) split.fiction++; else if (n) split.nonfiction++; else split.untagged++;
  }

  // ----- pace
  const paced: (PaceRead & { format: Format })[] = [];
  for (const { book, read } of finished) {
    const a = day(read.startedAt), z = day(read.finishedAt);
    if (!Number.isNaN(a) && !Number.isNaN(z) && z >= a) paced.push({ book, days: Math.round((z - a) / 86400000) + 1, format: read.format });
  }
  const medianDays = median(paced.map((p) => p.days));
  const byDays = [...paced].sort((a, b) => a.days - b.days);
  const paceByFormat: Row[] = (['hardcover', 'paperback', 'ebook', 'audiobook'] as Format[])
    .map((f) => ({ f, ds: paced.filter((p) => p.format === f).map((p) => p.days) }))
    .filter((x) => x.ds.length >= 3)
    .map((x) => ({ key: x.f, label: x.f[0].toUpperCase() + x.f.slice(1), value: median(x.ds)!, note: `${x.ds.length} read${x.ds.length === 1 ? '' : 's'}` }));

  // ----- length
  const withPages = fBooks.filter((b) => b.pages);
  const pagesAvg = withPages.length ? Math.round(mean(withPages.map((b) => b.pages!))!) : undefined;
  const byPages = [...withPages].sort((a, b) => a.pages! - b.pages!);

  // ----- ratings
  const ratingHist = Array(10).fill(0) as number[];
  const ratedBooks = fBooks.filter((b) => b.rating && b.rating >= 0.5);
  for (const b of ratedBooks) ratingHist[Math.min(9, Math.max(0, Math.round(b.rating! * 2) - 1))]++;
  const avgRating = ratedBooks.length ? mean(ratedBooks.map((b) => b.rating!)) : undefined;
  const lovedShare = ratedBooks.length ? ratedBooks.filter((b) => b.rating! >= 4).length / ratedBooks.length : undefined;

  // ----- rhythm
  const byMonth = Array(12).fill(0) as number[];
  const years = new Map<number, number[]>();
  for (const { read } of finished) {
    if (!read.finishedAt) continue;
    const y = Number(read.finishedAt.slice(0, 4)), m = Number(read.finishedAt.slice(5, 7)) - 1;
    if (!y || m < 0 || m > 11) continue;
    byMonth[m]++;
    if (!years.has(y)) years.set(y, Array(12).fill(0));
    years.get(y)![m]++;
  }
  const heat = [...years.entries()].sort((a, b) => a[0] - b[0]).map(([y, months]) => ({ year: y, months }));
  const perYear = heat.map((h) => [h.year, h.months.reduce((a, b) => a + b, 0)] as [number, number]);

  // ----- publication decade
  const withYear = fBooks.filter((b) => b.year && b.year > 0);
  const decadeMap = new Map<number, number>();
  for (const b of withYear) decadeMap.set(Math.floor(b.year! / 10) * 10, (decadeMap.get(Math.floor(b.year! / 10) * 10) ?? 0) + 1);
  const decades: Row[] = withYear.length >= 8 ? [...decadeMap.entries()].sort((a, b) => a[0] - b[0]).map(([d, n]) => ({ key: String(d), label: `${d}s`, value: n })) : [];
  const oldest = withYear.length >= 8 ? [...withYear].sort((a, b) => a.year! - b.year!)[0] : undefined;

  // ----- highlights (plain sentences; only what the data supports)
  const highlights: Insights['highlights'] = [];
  const a0 = topAuthors[0];
  if (a0 && a0.value >= 2) highlights.push({ icon: '✍️', text: `Your most-read author is ${a0.label}, with ${plural(a0.value, 'book')}.` });
  const g0 = topGenres[0];
  if (g0) highlights.push({ icon: '📚', text: `${g0.label} is your most-read genre: ${plural(g0.value, 'book')}${fBooks.length ? ` (${Math.round((g0.value / fBooks.length) * 100)}% of what you finish)` : ''}.` });
  const d0 = droppedGenres[0];
  if (d0) highlights.push({ icon: '🚪', text: `You drop ${d0.label} most often: ${d0.note} (${d0.value}%).` });
  const r0 = ratedGenres[0];
  if (r0) highlights.push({ icon: '⭐', text: `Your best-rated genre is ${r0.label}, averaging ${r0.value}★ across ${r0.note}.` });
  const total = split.fiction + split.nonfiction;
  if (total >= 5) {
    const more = split.nonfiction >= split.fiction ? ['non-fiction', split.nonfiction] : ['fiction', split.fiction];
    highlights.push({ icon: '⚖️', text: `You lean ${more[0]}: ${Math.round(((more[1] as number) / total) * 100)}% of your tagged books.` });
  }
  if (medianDays != null && paced.length >= 5) highlights.push({ icon: '⏱️', text: `A typical book takes you ${plural(Math.round(medianDays), 'day')} to finish.` });
  if (byDays[0] && paced.length >= 5) highlights.push({ icon: '⚡', text: `Fastest read: “${byDays[0].book.title}” in ${plural(byDays[0].days, 'day')}.` });
  if (paceByFormat.length >= 2) {
    const s = [...paceByFormat].sort((a, b) => a.value - b.value);
    highlights.push({ icon: '🎧', text: `You finish ${s[0].label.toLowerCase()}s fastest (median ${plural(Math.round(s[0].value), 'day')}) and ${s[s.length - 1].label.toLowerCase()}s slowest (${plural(Math.round(s[s.length - 1].value), 'day')}).` });
  }
  if (year === 'all' && byMonth.some((n) => n >= 3)) {
    const m = byMonth.indexOf(Math.max(...byMonth));
    highlights.push({ icon: '🗓️', text: `${MONTH_NAMES[m]} is your biggest reading month (${plural(byMonth[m], 'book')} across all years).` });
  }
  if (perYear.length >= 2) {
    const best = [...perYear].sort((a, b) => b[1] - a[1])[0];
    if (year === 'all') highlights.push({ icon: '🏆', text: `${best[0]} was your biggest year: ${plural(best[1], 'book')}.` });
  }
  if (byPages.length >= 5) highlights.push({ icon: '📏', text: `Longest book: “${byPages[byPages.length - 1].title}” (${byPages[byPages.length - 1].pages!.toLocaleString()} pages).` });
  if (lovedShare != null && ratedBooks.length >= 5) highlights.push({ icon: '❤️', text: `${Math.round(lovedShare * 100)}% of the books you rate get 4★ or more.` });

  return {
    books: fBooks.length, reads: finished.length, droppedBooks: dBooks.length,
    topAuthors, topGenres, droppedGenres, droppedList, droppedUntagged, ratedGenres, split,
    medianDays, fastest: byDays[0], slowest: byDays[byDays.length - 1], paceByFormat,
    pagesAvg, longest: byPages[byPages.length - 1], shortest: byPages[0],
    ratingHist, rated: ratedBooks.length, avgRating, lovedShare,
    perYear, byMonth, heat, decades, oldest, highlights,
  };
}
