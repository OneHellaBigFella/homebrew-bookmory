/**
 * Recognise store identifiers pasted into the search box:
 * Apple Books links / IDs, Audible & Amazon links / ASINs, and ISBNs.
 */
export type Identifier =
  | { kind: 'isbn'; value: string }
  | { kind: 'apple'; value: string }
  | { kind: 'asin'; value: string; titleHint?: string };

export function isValidIsbn10(s: string) {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0;
}
export function isValidIsbn13(s: string) {
  if (!/^97[89]\d{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 ? 3 : 1);
  return sum % 10 === 0;
}

/** Words from an Amazon/Audible URL slug, e.g. "/Project-Hail-Mary-Novel/dp/…" → "Project Hail Mary Novel". */
function slugTitle(path: string) {
  const seg = path.split('/').find((s) => /[A-Za-z]-[A-Za-z]/.test(s) && !/^(dp|gp|pd|product|ebook)$/i.test(s));
  return seg ? decodeURIComponent(seg).replace(/-/g, ' ').replace(/\s+/g, ' ').trim() : undefined;
}

export function parseIdentifier(input: string): Identifier[] {
  const q = input.trim();
  if (!q) return [];

  // Links
  if (/^https?:\/\//i.test(q) || /^(www\.|books\.apple|apps\.apple|audible\.|amazon\.)/i.test(q)) {
    let url: URL;
    try { url = new URL(/^https?:/i.test(q) ? q : `https://${q}`); } catch { return []; }
    const host = url.hostname.toLowerCase();
    if (host.endsWith('apple.com')) {
      const m = url.pathname.match(/id(\d{6,12})/);
      return m ? [{ kind: 'apple', value: m[1] }] : [];
    }
    if (host.includes('audible.') || host.includes('amazon.') || host === 'amzn.to') {
      const m = url.pathname.match(/\/(?:dp|gp\/product|pd(?:\/[^/]+)?|ebook\/dp)\/([A-Z0-9]{10})(?:[/?]|$)/i)
        ?? url.pathname.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
      if (!m) return [];
      const value = m[1].toUpperCase();
      const titleHint = slugTitle(url.pathname);
      return /^\d{9}[\dX]$/.test(value) && isValidIsbn10(value) ? [{ kind: 'isbn', value }] : [{ kind: 'asin', value, titleHint }];
    }
    return [];
  }

  const compact = q.replace(/[\s-]/g, '').toUpperCase();
  if (/^ID\d{6,12}$/.test(compact)) return [{ kind: 'apple', value: compact.slice(2) }];
  if (isValidIsbn13(compact)) return [{ kind: 'isbn', value: compact }];
  if (/^B0[A-Z0-9]{8}$/.test(compact)) return [{ kind: 'asin', value: compact }];
  if (isValidIsbn10(compact)) return [{ kind: 'isbn', value: compact }];
  // Bare numbers that aren't ISBNs are most likely Apple Books IDs.
  if (/^\d{6,12}$/.test(compact)) return [{ kind: 'apple', value: compact }];
  return [];
}
