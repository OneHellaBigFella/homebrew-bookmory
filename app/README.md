# Stacks — reading tracker web app

An installable web app (PWA) for tracking books in any format, with Google sign-in, sync, friends, and Goodreads / Bookmory import.

- **Stack:** React + TypeScript + Vite, Tailwind, Framer Motion, Dexie (offline storage), Supabase (auth, database), hosted on Cloudflare Pages.
- **Book data:** Open Library, with Google Books as a fallback. No API keys needed.

## Run locally

```bash
cd app
npm install
cp .env.example .env.local   # fill in your Supabase URL + anon key (optional — guest mode works without)
npm run dev                  # http://localhost:5173
npm test                     # importer tests
```

## One-time setup

### 1. Supabase
1. Create a project (or reuse an existing one).
2. **SQL Editor** → paste and run `supabase/migrations/0001_init.sql`. Everything it creates is prefixed `stacks_` and it adds no sign-up trigger, so it is safe in a project that already runs another app. It's also safe to run again.
3. **Project Settings → API**: copy the *Project URL* and the *anon public* key.
4. **Authentication → URL Configuration**:
   - *Site URL*: your Cloudflare Pages URL, e.g. `https://stacks.pages.dev`. **If the project also serves another app, leave its Site URL alone.** Stacks always sends its own return address, so adding it to Redirect URLs is enough.
   - *Redirect URLs*: add `https://stacks.pages.dev/**` and `http://localhost:5173/**`

### 2. Google sign-in
1. In Google Cloud Console → **APIs & Services → Credentials** → *Create credentials → OAuth client ID* → **Web application**.
2. *Authorized redirect URI*: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Copy the client ID and secret into Supabase → **Authentication → Providers → Google**, then enable it.
4. On the OAuth consent screen, publish the app (otherwise only test users can sign in).

### 3. Cloudflare Pages
1. **Workers & Pages → Create → Pages → Connect to Git** → pick this repo.
2. Build settings:
   - Framework preset: *None* (or Vite)
   - **Root directory:** `app`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. **Environment variables** (Production and Preview):
   - `VITE_SUPABASE_URL` = your project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon key
   - `NODE_VERSION` = `22` (wrangler needs Node 22+)
4. Deploy. Pages serves `index.html` for every route automatically, so deep links like `/book/…` work.

## Install on a phone
- **Android (Chrome):** open the site → menu → *Install app* (or use the button on the **Me** tab).
- **iPhone (Safari):** Share → *Add to Home Screen*.

## Adding audiobooks and collections by store ID
Paste any of these into the **Add** search box:
- an **Audible** link or ASIN (`B0…`): title, authors, narrators, length, cover and series come from Audible's public catalogue (with Audnexus as a backup). Several regions are tried.
- an **Apple Books** link (`books.apple.com/…/id123…`), or an ID (`id123…` or the bare number).
- an **Amazon** link: Kindle ASINs aren't on Audible, so the title from the link is searched instead. Print-book ASINs are ISBN-10s and are looked up directly.

The Worker (`app/worker/`) makes these lookups at `/api/lookup`, because Apple and Audible don't allow calls straight from a browser. It only accepts well-formed IDs and caches results for a day.

## Insights tab
The dashboard (`src/pages/StatsPage.tsx`, maths in `src/lib/insights.ts`) works for All time or any single year: top authors, most-read / most-dropped / best-rated genres, fiction vs non-fiction, reading pace by format, rating spread, reading rhythm (per year, per month, heatmap), longest / shortest books and decades read, plus plain-English highlights. Genres come from your tags, cleaned up in `src/lib/tags.ts` (so "Nonfiction" and "Non-Fiction" count as one, and tags like "Audiobook" or "paused" are ignored). Tapping an author or genre opens the matching books in the Library.

## Importing
- **Goodreads:** My Books → Import and export → Export Library → upload the `.csv` on the Import screen.
- **Bookmory:** export to Excel (`.xlsx`) and upload it. Read status, read dates (including several reading logs), ratings, comments, tags, collections, read time and purchases all come across.
- Duplicates are detected by ISBN, then by title and author. You see a preview before anything is saved.
- Covers and missing details are filled in from Open Library in the background, about one book per second.

## How data is stored
- Everything is saved on the device first (IndexedDB), so the app works offline.
- When you're signed in, changes sync to the `stacks_books` table. The newest edit wins.
- Friends, and anyone at all if your profile is public, see your shelves through the `stacks_get_shelf` function. Private notes and reading sessions are stripped out.
