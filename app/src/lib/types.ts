export type Shelf = 'want' | 'reading' | 'read' | 'dnf';
export type Format = 'hardcover' | 'paperback' | 'ebook' | 'audiobook';

export const SHELVES: { id: Shelf; label: string }[] = [
  { id: 'reading', label: 'Currently Reading' },
  { id: 'want', label: 'Want to Read' },
  { id: 'read', label: 'Read' },
  { id: 'dnf', label: 'Did Not Finish' },
];

export const FORMATS: { id: Format; label: string; icon: string }[] = [
  { id: 'hardcover', label: 'Hardcover', icon: '📕' },
  { id: 'paperback', label: 'Paperback', icon: '📖' },
  { id: 'ebook', label: 'Ebook', icon: '📱' },
  { id: 'audiobook', label: 'Audiobook', icon: '🎧' },
];

export interface ReadThrough {
  id: string;
  format: Format;
  status: 'reading' | 'finished' | 'dnf';
  startedAt?: string; // YYYY-MM-DD
  finishedAt?: string;
  progressPages?: number;
  progressPercent?: number;
  progressSeconds?: number;
  totalSeconds?: number;
}

export interface Session {
  id: string;
  date: string; // ISO
  minutes: number;
  pages?: number;
}

export interface Quote {
  id: string;
  text: string;
  page?: number;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  subtitle?: string;
  authors: string[];
  coverUrl?: string;
  isbn13?: string;
  isbn10?: string;
  pages?: number;
  publisher?: string;
  year?: number;
  description?: string;
  subjects?: string[];
  olWorkKey?: string;
  googleId?: string;
  asin?: string;
  appleId?: string;
  narrators?: string[];
  series?: { name: string; number?: string };
  durationSeconds?: number; // audiobook length
  audioCheckedAt?: string; // when we last looked for an audiobook length

  shelf: Shelf;
  formats: Format[];
  rating?: number; // 0.5 – 5
  review?: string;
  notes?: string; // private, never shown to friends
  tags: string[];
  favourite?: boolean;
  owned?: boolean;
  reads: ReadThrough[];
  sessions: Session[];
  quotes: Quote[];

  spineColor?: string;
  dateAdded: string; // ISO
  updatedAt: string; // ISO
  deleted?: boolean;
  dirty?: 0 | 1; // needs pushing to cloud
  source?: 'manual' | 'goodreads' | 'bookmory';
  enrichedAt?: string; // when catalogue metadata was last filled in
}

/** A search result from a public catalogue, before it's in the library. */
export interface BookCandidate {
  title: string;
  subtitle?: string;
  authors: string[];
  coverUrl?: string;
  isbn13?: string;
  isbn10?: string;
  pages?: number;
  publisher?: string;
  year?: number;
  description?: string;
  subjects?: string[];
  olWorkKey?: string;
  googleId?: string;
  asin?: string;
  appleId?: string;
  narrators?: string[];
  series?: { name: string; number?: string };
  durationSeconds?: number;
  formatHint?: 'audiobook' | 'ebook';
  source: 'openlibrary' | 'google' | 'apple' | 'audible';
}
