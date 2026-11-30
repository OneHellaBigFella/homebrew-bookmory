/**
 * Tag clean-up. Imported tags are messy ("Nonfiction" / "Non-Fiction", "SelfHelp" / "Self-Help",
 * "20thCentury", "Audiobook"), so insights and filters work on a canonical form.
 */
export const tagKey = (t: string) => t.toLowerCase().replace(/^#/, '').replace(/[^a-z0-9]/g, '');

const ALIAS: Record<string, string> = {
  nonfiction: 'Non-Fiction',
  selfhelp: 'Self-Help',
  personaldevelopment: 'Self-Help',
  personalgrowth: 'Self-Help',
  relationship: 'Relationships',
  relationships: 'Relationships',
  mentalhealth: 'Mental Health',
  sciencefiction: 'Sci-Fi',
  scifi: 'Sci-Fi',
  philosophical: 'Philosophy',
  classicliterature: 'Classics',
  dystopia: 'Dystopian',
  historicalfiction: 'Historical Fiction',
  politics: 'Politics',
  political: 'Politics',
};

/** Tags that describe the copy, status or era rather than what the book is about. */
const NOT_GENRES = new Set(['audiobook', 'ebook', 'paused', 'wishlist', 'reread', 'school', 'readforschool', 'bookclub', 'adult', 'college', 'textbooks', 'textbook', 'fiction', 'nonfiction']);

export function canonTag(raw: string): string {
  const k = tagKey(raw);
  if (ALIAS[k]) return ALIAS[k];
  if (k === 'fiction') return 'Fiction';
  const pretty = raw.replace(/^#/, '').trim().replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/[_]+/g, ' ');
  return pretty.replace(/(^|[\s-])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

export const isSeriesTag = (raw: string) => /^series:/i.test(raw.trim());

export function isGenre(raw: string): boolean {
  if (isSeriesTag(raw)) return false;
  const k = tagKey(raw);
  return !!k && !NOT_GENRES.has(k) && !/^\d+(st|nd|rd|th)century$/.test(k);
}

/** A book's genre tags, canonicalised and de-duplicated. */
export const genresOf = (tags: string[]): string[] => [...new Set(tags.filter(isGenre).map(canonTag))];

/** Does a book carry this canonical tag (so filters match "Nonfiction" when you pick "Non-Fiction")? */
export const hasCanonTag = (tags: string[], canon: string) => tags.some((t) => !isSeriesTag(t) && canonTag(t) === canon);
