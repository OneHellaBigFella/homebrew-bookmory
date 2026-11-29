# Reading Tracker PWA — Build Plan

Working name: **Stacks** (placeholder — an original app inspired by what Bookmory does, not a copy of its name, branding or art).

## 1. Goal

A website you can install on any phone like an app. It tracks every book you're reading, have read, or want to read, in any format (hardcover, paperback, ebook, audiobook). Anyone can sign up. You can import your Goodreads or Bookmory export. You type a title (or scan a barcode) and the app fills in everything else from public book databases. It looks like a warm library with shelves and spines, with smooth animations.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| App framework | **React + TypeScript + Vite** | Fast, well supported, easy to deploy as static files |
| Installable on phones | **PWA** (`vite-plugin-pwa`: manifest, service worker, icons) | "Add to Home Screen" on Android and iOS, full screen, works offline |
| Styling | **Tailwind CSS** + CSS variables for the theme | Quick to build the custom library look, light and dark ("night library") themes |
| Animation | **Framer Motion** (+ CSS 3D transforms) | Shelf, spine, book-opening and page-turn animations |
| Local / offline data | **IndexedDB via Dexie** | Library loads instantly and works with no signal |
| Accounts + cloud data | **Supabase** (Auth + Postgres + Storage) | Free tier, email/Google/Apple sign-in, row-level security so each user only sees their own books |
| Book data | **Open Library API** (main) + **Google Books API** (fallback) | Free, public, no key needed for Open Library |
| Barcode scanning | `BarcodeDetector` API, with `@zxing/browser` as fallback | Scan an ISBN with the phone camera |
| CSV import | **PapaParse** (+ SheetJS if a Bookmory export is .xlsx) | Robust parsing of exports |
| Hosting | **Vercel / Netlify / Cloudflare Pages** (free) | HTTPS is required for PWAs and the camera |

Optional later: wrap with **Capacitor** to publish to the Play Store / App Store.

## 3. Features

### Library
- Shelves: **Want to Read, Reading, Read, Did Not Finish**, plus custom shelves and tags.
- **Formats per book**: hardcover, paperback, ebook, audiobook. A book can have more than one (e.g. switched from audio to print). Progress is tracked in pages, % (ebook) or hours:minutes (audio).
- Re-reads: each read is its own record with start/finish dates.
- Rating (half stars), review, private notes, favourite quotes, owned/borrowed/library loan.
- Search, sort and filter (author, format, year read, rating, shelf, tag).

### Add a book
1. Type a title (or author or ISBN) and results appear as you type (debounced Open Library search).
2. Choose the right edition and the app fills in the cover, author(s), pages, publisher, year, description, subjects and ISBNs.
3. Or scan a barcode, which looks up the ISBN directly.
4. If nothing is found, you can enter the book by hand.
- Results are cached so the same book isn't fetched twice.

### Reading log
- Update progress with a quick slider.
- Optional reading timer that logs sessions (minutes, pages / audio time).
- Reading streak and calendar heat map.

### Stats
- Books, pages and hours listened per year and month; breakdown by format; average rating; genres; yearly reading goal with a progress ring; "Year in books" recap.

### Import / export
- **Goodreads CSV import**. Known columns: `Title, Author, Additional Authors, ISBN, ISBN13, My Rating, Number of Pages, Year Published, Date Read, Date Added, Bookshelves, Exclusive Shelf, My Review, Private Notes, Read Count, Binding`.
  - Clean up Goodreads' `="978…"` ISBN wrapping.
  - Map `Exclusive Shelf` (`read`, `currently-reading`, `to-read`) to our shelves, other `Bookshelves` to tags, and `Binding` to a format.
  - Fill in missing covers and data from Open Library in the background, with a progress bar.
- **Bookmory import**: needs a sample export from you to confirm its format (CSV, Excel or backup file). Mapping to be written once seen.
- **Duplicate detection** by ISBN, then by title + author. A preview screen shows what will be added, merged or skipped before anything is saved.
- **Export** your whole library to CSV (Goodreads-compatible) and JSON, so your data is never locked in.

### Accounts
- Sign in with **email magic link, Google, and Apple** (Apple matters for iPhone users).
- Each user's data is private (Postgres row-level security).
- Works signed-out in "guest mode" stored on the device, with an offer to sync once you create an account.
- Delete account and all data (required for privacy rules / app stores).

## 4. Look and feel — "The Library"

- **Home = a bookcase.** Wooden shelves (CSS gradients + subtle grain texture), one row per shelf. Books show as **spines** whose colour comes from the cover (colour extraction), with title text running vertically and slightly varied heights and widths so it looks real.
- **Animations**
  - Tap a spine: the book **slides out of the shelf, rotates to face you and opens** (3D transform) into the detail page.
  - Adding a book: it **drops onto the shelf** with a little settle bounce, and the neighbours shift aside.
  - Moving shelves: drag a spine to another shelf.
  - Finishing a book: a gentle confetti of paper or a stamp ("Finished · Nov 2026").
  - Page-turn transition between main tabs; parallax lamp-light glow while scrolling.
  - Currently-reading books sit on a **desk / reading nook** at the top with a bookmark ribbon showing progress.
- Toggle between **Shelf view, Cover grid and List view**.
- **Themes**: Day (warm oak, cream paper) and Night (dark walnut, lamplight amber). Follows the phone's setting.
- Typography: a serif for titles (e.g. Fraunces / Libre Baskerville) and a clean sans for UI.
- Accessibility: respects "reduce motion", has proper contrast, and works with screen readers. Spines have full labels.
- Mobile first: bottom tab bar (Library · Search/Add · Stats · Profile), thumb-reachable add button, safe-area insets for notched phones.

## 5. Data model (Supabase / Postgres)

```
profiles      id (=auth user), display_name, avatar_url, yearly_goal, theme
works         id, title, subtitle, authors[], description, subjects[], first_publish_year,
              openlibrary_work_id, google_books_id                 -- shared metadata cache
editions      id, work_id, isbn10, isbn13, publisher, pages, format_hint, cover_url, language
user_books    id, user_id, work_id, edition_id, shelf, rating, review, notes, owned,
              tags[], date_added, favourite
reads         id, user_book_id, format (hardcover|paperback|ebook|audiobook),
              started_at, finished_at, status, progress_pages, progress_percent,
              progress_seconds, total_seconds
sessions      id, read_id, started_at, minutes, pages_delta, seconds_delta
quotes        id, user_book_id, text, page, created_at
shelves       id, user_id, name, sort_order, colour        -- custom shelves
imports       id, user_id, source (goodreads|bookmory), created_at, summary json
```
Row-level security: every user-owned table checks `user_id = auth.uid()`. `works` and `editions` can be read by everyone and are written only through a server function.

## 6. Offline and sync

- All reads and writes go to IndexedDB first, so the UI feels instant.
- A background sync queue pushes changes to Supabase when online and pulls remote changes, last write wins per field, using `updated_at`.
- The service worker caches the app shell and covers.

## 7. Milestones

| # | Milestone | Done when |
|---|---|---|
| 1 | **Skeleton**: Vite + React + TS + Tailwind, PWA manifest and service worker, deploy to a free host | Installs on Android and iPhone home screens |
| 2 | **Book lookup**: Open Library search, edition picker, Google Books fallback, barcode scan | Typing a title fills in a full book |
| 3 | **Local library**: shelves, formats, progress, ratings, notes, Dexie storage, list and grid views | Full tracking works offline as a guest |
| 4 | **Library UI**: bookcase shelves, coloured spines, book-open animation, themes | Feels like the target design |
| 5 | **Accounts + sync**: Supabase auth (email, Google, Apple), tables + RLS, sync engine | Same library on phone and laptop |
| 6 | **Import / export**: Goodreads CSV, Bookmory import, dedupe preview, background enrichment, CSV/JSON export | Your full library imported correctly |
| 7 | **Stats + log**: reading timer, streaks, charts, yearly goal, year recap | Stats screen complete |
| 8 | **Polish**: accessibility pass, performance (virtualised shelves for 1,000+ books), Lighthouse PWA score, error states | Ready to share publicly |
| 9 | *(Optional)* Capacitor build for app stores; social features (follow friends, shared shelves) | — |

## 8. Things to note

- **Open Library rate limits**: be polite, use a descriptive User-Agent, cache, and add a small server-side proxy if traffic grows.
- **Google Books**: free key with a daily quota. It's a fallback only.
- **iOS PWAs**: installed from Safari → Share → "Add to Home Screen". Camera and IndexedDB work; push notifications need iOS 16.4+.
- **Originality**: our own name, logo, artwork and layout. We don't use Bookmory's or Goodreads' branding.
- **Privacy**: a short privacy policy, since anyone can sign up and we store emails.

## 9. Decisions (Nov 2026)

- Installable website (PWA) only, with no app-store build for now.
- **Google sign-in only**, via Supabase Auth.
- **Supabase** (existing account) for auth + Postgres, **Cloudflare Pages** for hosting. The app lives in `app/` in this repo.
- Friends and public profiles: **yes**. Friends see shelves through a `get_shelf` function that hides private notes.
- Bookmory export format confirmed: `.xlsx`, one sheet with a two-row header (group row: "Book information", "Reading log N", "Purchase records #N").
- Sync is simplified to one JSON record per book with newest-edit-wins, instead of the normalised tables above.

## 10. Status

Done: milestones 1–7 (skeleton, lookup, local library, library UI, accounts + sync, import/export, stats).
Remaining: deploy (needs Supabase + Cloudflare settings), real-device testing, a polish pass (milestone 8), custom shelves.

## 11. Open questions (original)

1. App name?
2. Which sign-in options: email + Google + Apple, or fewer to start?
3. Can you share a sample Bookmory export (and your Goodreads CSV) so the importers are built against real files?
4. Hosting: OK with free Supabase + Vercel/Netlify, or do you have a preferred host or domain?
5. Social features (public profiles, friends) — wanted now, later, or never?
6. Which repo should the app live in? This one is currently set up as an APK analysis workspace, so a new repo might be cleaner.
