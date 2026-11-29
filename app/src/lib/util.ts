export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Rich, bookish cloth colours for spines without a cover colour.
export const SPINE_PALETTE = ['#7a2e2e', '#2f4a3a', '#253a5e', '#5b3a29', '#6b5b2e', '#4a2f4f', '#1f4d4d', '#8a4b2a', '#3d3d3d', '#704214', '#2e3f6e', '#5e2b3c'];
export const fallbackSpine = (key: string) => SPINE_PALETTE[hashString(key) % SPINE_PALETTE.length];

export function formatDuration(seconds?: number) {
  if (!seconds) return '0h';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function cleanIsbn(raw?: string | null) {
  if (!raw) return undefined;
  const s = String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
  return s.length === 10 || s.length === 13 ? s : undefined;
}

export function isbn10to13(isbn10: string) {
  const core = '978' + isbn10.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
  return core + ((10 - (sum % 10)) % 10);
}

export function coverFromIsbn(isbn?: string, size: 'S' | 'M' | 'L' = 'M') {
  return isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-${size}.jpg?default=false` : undefined;
}
