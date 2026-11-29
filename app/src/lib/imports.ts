import Papa from 'papaparse';
import type { Book, Format, ReadThrough, Shelf } from './types';
import { cleanIsbn, coverFromIsbn, isbn10to13, uid, nowIso } from './util';
import { readXlsx } from './xlsx';

export type Draft = Omit<Book, 'id' | 'updatedAt' | 'dateAdded'> & { dateAdded?: string };

const blankDraft = (): Draft => ({
  title: '', authors: [], shelf: 'want', formats: [], tags: [], reads: [], sessions: [], quotes: [],
});

/* ---------- Goodreads ---------- */

export function goodreadsFormat(binding?: string): Format | undefined {
  const b = (binding ?? '').toLowerCase();
  if (!b) return undefined;
  if (b.includes('audio')) return 'audiobook';
  if (b.includes('kindle') || b.includes('ebook') || b.includes('e-book') || b.includes('nook') || b.includes('digital')) return 'ebook';
  if (b.includes('hard')) return 'hardcover';
  if (b.includes('paper') || b.includes('mass market')) return 'paperback';
  return undefined;
}

const grDate = (s?: string) => {
  const m = s?.trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : undefined;
};

export function parseGoodreadsCsv(text: string): Draft[] {
  const { data } = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: true });
  return data.filter((r) => r.Title).map((r) => {
    const d = blankDraft();
    d.source = 'goodreads';
    d.title = r.Title.replace(/\s*\(([^)]*#[\d.]+[^)]*)\)\s*$/, (_, series: string) => {
      d.tags.push(`series: ${series}`);
      const m = series.match(/^(.*?),?\s*#([\d.]+)/);
      d.series = m ? { name: m[1].trim(), number: m[2] } : { name: series };
      return '';
    }).trim();
    d.authors = [r.Author, ...(r['Additional Authors'] ?? '').split(',')].map((a) => a?.trim()).filter(Boolean) as string[];
    d.isbn10 = cleanIsbn(r.ISBN);
    d.isbn13 = cleanIsbn(r.ISBN13) ?? (d.isbn10 ? isbn10to13(d.isbn10) : undefined);
    d.coverUrl = coverFromIsbn(d.isbn13 ?? d.isbn10);
    d.pages = Number(r['Number of Pages']) || undefined;
    d.publisher = r.Publisher || undefined;
    d.year = Number(r['Original Publication Year'] || r['Year Published']) || undefined;
    const rating = Number(r['My Rating']);
    d.rating = rating > 0 ? rating : undefined;
    d.review = r['My Review']?.replace(/<br\s*\/?>/gi, '\n').trim() || undefined;
    d.notes = r['Private Notes']?.trim() || undefined;
    d.owned = Number(r['Owned Copies']) > 0 || undefined;
    d.dateAdded = grDate(r['Date Added']) ? new Date(grDate(r['Date Added'])!).toISOString() : undefined;

    const fmt = goodreadsFormat(r.Binding);
    if (fmt) d.formats = [fmt];
    const exclusive = (r['Exclusive Shelf'] ?? '').trim();
    d.shelf = exclusive === 'read' ? 'read' : exclusive === 'currently-reading' ? 'reading' : exclusive === 'did-not-finish' || exclusive === 'dnf' ? 'dnf' : 'want';
    const builtIn = new Set(['read', 'currently-reading', 'to-read', exclusive]);
    d.tags.push(...(r.Bookshelves ?? '').split(',').map((s) => s.trim()).filter((s) => s && !builtIn.has(s)));

    const f: Format = fmt ?? 'paperback';
    const readCount = Math.max(Number(r['Read Count']) || 0, d.shelf === 'read' ? 1 : 0);
    for (let i = 0; i < readCount; i++) {
      d.reads.push({ id: uid(), format: f, status: 'finished', finishedAt: i === readCount - 1 ? grDate(r['Date Read']) : undefined });
    }
    if (d.shelf === 'reading') d.reads.push({ id: uid(), format: f, status: 'reading' });
    if (d.shelf === 'dnf') d.reads.push({ id: uid(), format: f, status: 'dnf' });
    return d;
  });
}

/* ---------- Bookmory (.xlsx) ---------- */

export function bookmoryFormat(type?: string): Format | undefined {
  const t = (type ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (t.startsWith('audio')) return 'audiobook';
  if (t === 'ebook') return 'ebook';
  if (t === 'hardcover') return 'hardcover';
  if (t === 'paperback') return 'paperback';
  return undefined;
}

const BM_STATUS: Record<string, { shelf: Shelf; read: ReadThrough['status']; tag?: string }> = {
  "i've read it all!": { shelf: 'read', read: 'finished' },
  reading: { shelf: 'reading', read: 'reading' },
  pause: { shelf: 'reading', read: 'reading', tag: 'paused' },
  'gave up': { shelf: 'dnf', read: 'dnf' },
  'to read': { shelf: 'want', read: 'reading' },
};

/** M/D/YYYY → YYYY-MM-DD */
const usDate = (s?: string) => {
  const m = s?.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : undefined;
};

/** "14h 25m" / "1h" / "11m" → seconds */
export function parseDuration(s?: string) {
  const m = s?.trim().match(/^(?:(\d+)h)?\s*(?:(\d+)m)?$/);
  if (!m || (!m[1] && !m[2])) return undefined;
  return (Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60;
}

/** Read the grid that Bookmory writes: row 1 = section groups, row 2 = column names. */
export function parseBookmoryGrid(grid: string[][]): Draft[] {
  const groupRow = grid[0] ?? [];
  const header = grid[1] ?? [];
  if (!header.includes('Title')) throw new Error("This doesn't look like a Bookmory export (no Title column).");
  // Carry merged group names to the right.
  const groups: string[] = [];
  let current = '';
  header.forEach((_, i) => { if (groupRow[i]) current = groupRow[i]; groups[i] = current; });

  const drafts: Draft[] = [];
  for (const row of grid.slice(2)) {
    const info: Record<string, string> = {};
    const logs = new Map<string, Record<string, string>>();
    const buys = new Map<string, Record<string, string>>();
    header.forEach((h, i) => {
      const v = (row[i] ?? '').trim();
      const g = groups[i];
      if (/^reading log/i.test(g)) { if (!logs.has(g)) logs.set(g, {}); logs.get(g)![h] = v; }
      else if (/^purchase/i.test(g)) { if (!buys.has(g)) buys.set(g, {}); buys.get(g)![h] = v; }
      else info[h] = v;
    });
    if (!info.Title) continue;
    // Bookmory puts the overall "Read status" in Book information and the
    // per-read details under "Reading log N". The status describes the latest read.
    const logList = [...logs.values()];
    if (info['Read status']) {
      if (!logList.length) logList.push({});
      logList[logList.length - 1]['Read status'] ||= info['Read status'];
    }

    const d = blankDraft();
    d.source = 'bookmory';
    d.title = info.Title;
    d.authors = (info.Authors ?? '').split(/,|;|&/).map((a) => a.trim()).filter(Boolean);
    d.publisher = info.Publisher || undefined;
    d.year = Number(info['Publication date']?.slice(0, 4)) || undefined;
    const isbn = cleanIsbn(info.ISBN);
    if (isbn?.length === 13) d.isbn13 = isbn; else if (isbn) { d.isbn10 = isbn; d.isbn13 = isbn10to13(isbn); }
    d.coverUrl = coverFromIsbn(d.isbn13);

    const fmt = bookmoryFormat(info['Book type']);
    if (fmt) d.formats = [fmt];
    const total = info['Total pages'] ?? '';
    const pages = total.match(/^p\.\s*([\d,]+)/);
    if (pages) d.pages = Number(pages[1].replace(/,/g, ''));
    const totalAudio = parseDuration(total);

    d.tags = [...new Set([
      ...(info['Tags in use'] ?? '').split('#').map((t) => t.trim()).filter(Boolean),
      ...(info.Collections ?? '').split(/,|#/).map((t) => t.trim()).filter(Boolean),
    ])];
    if (info.Wishlist?.toLowerCase() === 'yes') d.tags.push('wishlist');
    if (info['Plan to read again']?.toLowerCase() === 'yes') d.tags.push('re-read');

    const f: Format = fmt ?? 'paperback';
    let shelf: Shelf = 'want';
    const reviews: string[] = [];
    let ratingSum = 0, ratingN = 0;
    for (const log of logList) {
      const st = BM_STATUS[(log['Read status'] ?? '').toLowerCase()];
      if (!st && !log['Read period']) continue;
      shelf = st?.shelf ?? shelf;
      if (st?.tag && !d.tags.includes(st.tag)) d.tags.push(st.tag);
      const [start, end] = (log['Read period'] ?? '').split('~').map((x) => usDate(x));
      if (st?.shelf !== 'want') {
        const read: ReadThrough = { id: uid(), format: f, status: st?.read ?? (end ? 'finished' : 'reading'), startedAt: start, finishedAt: st?.read === 'reading' ? undefined : end };
        if (f === 'audiobook' && totalAudio) read.totalSeconds = totalAudio;
        if (read.status === 'finished') { read.progressPages = d.pages; read.progressPercent = 100; }
        d.reads.push(read);
      }
      const r = Number(log['Star ratings']);
      if (r > 0) { ratingSum += r; ratingN++; }
      if (log.Comment) reviews.push(log.Comment);
      const secs = parseDuration(log['Read time']);
      if (secs) d.sessions.push({ id: uid(), date: new Date(end ?? start ?? Date.now()).toISOString(), minutes: Math.round(secs / 60) });
    }
    d.shelf = shelf;
    if (ratingN) d.rating = Math.round((ratingSum / ratingN) * 2) / 2;
    if (reviews.length) d.review = reviews.join('\n\n');
    const memos: string[] = [];
    for (const b of buys.values()) {
      if (b['Purchased day'] || b.Price || b['Purchased from']) {
        d.owned = true;
        memos.push(['Bought', usDate(b['Purchased day']) ?? b['Purchased day'], b['Purchased from'] && `from ${b['Purchased from']}`, b.Price && `for ${b.Price}`].filter(Boolean).join(' '));
      }
      if (b.Memo) memos.push(b.Memo);
    }
    if (memos.length) d.notes = memos.join('\n');
    drafts.push(d);
  }
  return drafts;
}

export function parseBookmoryXlsx(buf: ArrayBuffer | Uint8Array) { return parseBookmoryGrid(readXlsx(buf)); }

/** Sniff the file and pick the right parser. */
export async function parseImportFile(file: File): Promise<{ source: 'goodreads' | 'bookmory'; drafts: Draft[] }> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) return { source: 'bookmory', drafts: parseBookmoryXlsx(await file.arrayBuffer()) };
  const text = await file.text();
  if (/^﻿?Book Id,Title,Author/.test(text) || text.includes('Exclusive Shelf')) return { source: 'goodreads', drafts: parseGoodreadsCsv(text) };
  // Bookmory CSV (if ever exported that way) uses the same two-row layout.
  const { data } = Papa.parse<string[]>(text, { skipEmptyLines: true });
  return { source: 'bookmory', drafts: parseBookmoryGrid(data as string[][]) };
}

export function draftToBook(d: Draft): Book {
  const t = nowIso();
  return { ...d, id: uid(), dateAdded: d.dateAdded ?? t, updatedAt: t, dirty: 1 };
}
