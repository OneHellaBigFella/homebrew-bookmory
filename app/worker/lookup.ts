/**
 * Book lookups that browsers can't make directly (no CORS on Apple / Audible),
 * proxied through the Cloudflare Worker. Inputs are strictly validated so this
 * can't be used as an open proxy.
 */

export interface LookupResult {
  title: string;
  subtitle?: string;
  authors: string[];
  narrators?: string[];
  coverUrl?: string;
  description?: string;
  publisher?: string;
  year?: number;
  subjects?: string[];
  durationSeconds?: number;
  series?: { name: string; number?: string };
  formatHint?: 'audiobook' | 'ebook';
  asin?: string;
  appleId?: string;
  source: 'apple' | 'audible';
}

export const APPLE_ID = /^\d{6,12}$/;
export const ASIN = /^[A-Z0-9]{10}$/;

const AUDIBLE_DOMAINS = ['com', 'co.uk', 'ca', 'com.au', 'de', 'fr', 'it', 'es', 'in', 'co.jp'];
const APPLE_COUNTRIES = ['us', 'gb', 'ca', 'au'];

const stripHtml = (s?: string) => s?.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() || undefined;
const yearOf = (d?: string) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : undefined);
const names = (list?: { name?: string }[]) => (list ?? []).map((x) => x.name?.trim()).filter(Boolean) as string[];

type Fetch = typeof fetch;

export async function lookupApple(id: string, f: Fetch = fetch): Promise<LookupResult | null> {
  for (const country of APPLE_COUNTRIES) {
    const res = await f(`https://itunes.apple.com/lookup?id=${id}&country=${country}`, { headers: { accept: 'application/json' } });
    if (!res.ok) continue;
    const data = (await res.json()) as { resultCount?: number; results?: any[] };
    const r = data.results?.find((x) => x.wrapperType === 'audiobook' || x.kind === 'ebook') ?? data.results?.[0];
    if (!r) continue;
    const audio = r.wrapperType === 'audiobook';
    return {
      title: audio ? r.collectionName : r.trackName ?? r.collectionName,
      authors: r.artistName ? String(r.artistName).split(/\s*(?:,|&| and )\s*/).filter(Boolean) : [],
      coverUrl: (r.artworkUrl100 ?? r.artworkUrl60)?.replace(/\/\d+x\d+bb\./, '/600x600bb.'),
      description: stripHtml(r.description),
      year: yearOf(r.releaseDate),
      subjects: audio ? [r.primaryGenreName].filter(Boolean) : (r.genres ?? []).filter((g: string) => g !== 'Books'),
      formatHint: audio ? 'audiobook' : 'ebook',
      appleId: id,
      source: 'apple',
    };
  }
  return null;
}

const AUDIBLE_GROUPS = 'contributors,media,product_desc,product_attrs,product_extended_attrs,series';

function mapAudible(p: any): LookupResult {
  const series = p.series?.[0];
  return {
    title: p.title,
    subtitle: p.subtitle,
    authors: names(p.authors),
    narrators: names(p.narrators),
    coverUrl: p.product_images?.['1024'] ?? p.product_images?.['500'],
    description: stripHtml(p.publisher_summary ?? p.merchandising_summary),
    publisher: p.publisher_name,
    year: yearOf(p.release_date ?? p.issue_date),
    durationSeconds: p.runtime_length_min ? p.runtime_length_min * 60 : undefined,
    series: series?.title ? { name: series.title, number: series.sequence || undefined } : undefined,
    formatHint: 'audiobook',
    asin: p.asin,
    source: 'audible',
  };
}

export const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)|\[.*?\]/g, '').split(':')[0].replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Is this Audible product the same book? Titles must match (ignoring subtitles); the author's surname must appear. */
export function isSameBook(p: { title?: string; authors?: { name?: string }[] }, title: string, author?: string) {
  const a = norm(p.title ?? ''), b = norm(title);
  // Exact main-title match only: "Dune Messiah" must never count as "Dune".
  // Trailing edition noise is ignored ("…: Third Edition", "(Unabridged)" are already stripped).
  const clean = (t: string) => t.replace(/\s+(a novel|unabridged|abridged)$/, '');
  if (!a || !b || clean(a) !== clean(b)) return false;
  if (!author) return true;
  const surname = norm(author).split(' ').pop()!;
  return names(p.authors).some((n) => norm(n).includes(surname));
}

/** Find an audiobook by title/author (used to fill in lengths for imported audiobooks). */
export async function searchAudible(title: string, author: string | undefined, f: Fetch = fetch): Promise<LookupResult | null> {
  const params = new URLSearchParams({ title, num_results: '10', products_sort_by: 'Relevance', response_groups: AUDIBLE_GROUPS, image_sizes: '500,1024' });
  if (author) params.set('author', author);
  for (const tld of AUDIBLE_DOMAINS.slice(0, 4)) {
    const res = await f(`https://api.audible.${tld}/1.0/catalog/products?${params}`, { headers: { accept: 'application/json' } });
    if (!res.ok) continue;
    const products = ((await res.json()) as { products?: any[] }).products ?? [];
    const match = products.find((p) => p.runtime_length_min && isSameBook(p, title, author));
    if (match) return mapAudible(match);
  }
  return null;
}

export async function lookupAudible(asin: string, f: Fetch = fetch): Promise<LookupResult | null> {
  for (const tld of AUDIBLE_DOMAINS) {
    const res = await f(`https://api.audible.${tld}/1.0/catalog/products/${asin}?response_groups=${AUDIBLE_GROUPS}&image_sizes=500,1024`, { headers: { accept: 'application/json' } });
    if (!res.ok) continue;
    const p = ((await res.json()) as { product?: any }).product;
    if (!p?.title) continue;
    return { ...mapAudible(p), asin };
  }
  // Fallback: Audnexus, a community mirror of Audible metadata.
  try {
    const res = await f(`https://api.audnex.us/books/${asin}`, { headers: { accept: 'application/json' } });
    if (res.ok) {
      const b = (await res.json()) as any;
      if (b?.title) {
        return {
          title: b.title, subtitle: b.subtitle, authors: names(b.authors), narrators: names(b.narrators),
          coverUrl: b.image, description: stripHtml(b.summary ?? b.description), publisher: b.publisherName,
          year: yearOf(b.releaseDate), durationSeconds: b.runtimeLengthMin ? b.runtimeLengthMin * 60 : undefined,
          series: b.seriesPrimary?.name ? { name: b.seriesPrimary.name, number: b.seriesPrimary.position || undefined } : undefined,
          formatHint: 'audiobook', asin, source: 'audible',
        };
      }
    }
  } catch { /* ignore */ }
  return null;
}

export async function handleLookup(url: URL, f: Fetch = fetch): Promise<Response> {
  const apple = url.searchParams.get('apple');
  const asin = url.searchParams.get('asin')?.toUpperCase();
  const title = url.searchParams.get('title')?.trim();
  const author = url.searchParams.get('author')?.trim() || undefined;
  let result: LookupResult | null = null;
  try {
    if (apple && APPLE_ID.test(apple)) result = await lookupApple(apple, f);
    else if (asin && ASIN.test(asin)) result = await lookupAudible(asin, f);
    else if (title && title.length <= 200 && (author?.length ?? 0) <= 120) result = await searchAudible(title, author, f);
    else return Response.json({ error: 'Pass ?apple=<id>, ?asin=<ASIN> or ?title=…&author=…' }, { status: 400 });
  } catch {
    return Response.json({ error: 'Lookup failed' }, { status: 502 });
  }
  return Response.json({ result }, {
    status: result ? 200 : 404,
    headers: { 'cache-control': result ? 'public, max-age=86400' : 'public, max-age=3600' },
  });
}
