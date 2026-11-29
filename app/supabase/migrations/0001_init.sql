-- Stacks: database schema. Run in Supabase → SQL Editor.
--
-- Safe to run in a Supabase project that already hosts another app:
--   * every table and function is prefixed `stacks_`;
--   * nothing is attached to auth.users (no sign-up trigger). The app
--     creates a Stacks profile the first time someone signs in to Stacks;
--   * "delete my data" removes only Stacks rows, never the login itself.
-- Safe to re-run: every statement is idempotent.

-- ───────────── Profiles ─────────────
create table if not exists public.stacks_profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  avatar_url   text,
  bio          text,
  is_public    boolean not null default false,
  yearly_goal  int check (yearly_goal between 0 and 1000),
  created_at   timestamptz not null default now()
);

alter table public.stacks_profiles enable row level security;

-- Signed-in users can find each other by username (needed for friend search).
drop policy if exists "stacks profiles readable by signed-in users" on public.stacks_profiles;
create policy "stacks profiles readable by signed-in users" on public.stacks_profiles
  for select to authenticated using (true);
drop policy if exists "stacks update own profile" on public.stacks_profiles;
create policy "stacks update own profile" on public.stacks_profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Called by the app after Google sign-in: returns the user's Stacks profile,
-- creating it from their Google name/photo the first time.
create or replace function public.stacks_ensure_profile() returns public.stacks_profiles
language plpgsql security definer set search_path = public as $$
declare
  me        uuid := auth.uid();
  u         record;
  base      text;
  candidate text;
  result    public.stacks_profiles;
begin
  if me is null then raise exception 'Not signed in'; end if;

  select * into result from public.stacks_profiles p where p.id = me;
  if found then return result; end if;

  select au.email, au.raw_user_meta_data as meta into u from auth.users au where au.id = me;
  base := lower(regexp_replace(coalesce(split_part(u.email, '@', 1), ''), '[^a-zA-Z0-9_]', '', 'g'));
  base := left(case when length(base) < 3 then 'reader' else base end, 18);
  candidate := base;
  while exists (select 1 from public.stacks_profiles p where p.username = candidate) loop
    candidate := base || '_' || substr(md5(random()::text), 1, 4);
  end loop;

  insert into public.stacks_profiles (id, username, display_name, avatar_url)
  values (me, candidate,
          coalesce(u.meta ->> 'full_name', u.meta ->> 'name'),
          u.meta ->> 'avatar_url')
  on conflict on constraint stacks_profiles_pkey do nothing;

  select * into result from public.stacks_profiles p where p.id = me;
  return result;
end $$;

-- ───────────── Friendships ─────────────
create table if not exists public.stacks_friendships (
  requester  uuid not null references public.stacks_profiles (id) on delete cascade,
  addressee  uuid not null references public.stacks_profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

alter table public.stacks_friendships enable row level security;

drop policy if exists "stacks see own friendships" on public.stacks_friendships;
create policy "stacks see own friendships" on public.stacks_friendships
  for select to authenticated using (auth.uid() in (requester, addressee));
drop policy if exists "stacks send requests" on public.stacks_friendships;
create policy "stacks send requests" on public.stacks_friendships
  for insert to authenticated with check (requester = auth.uid() and status = 'pending');
drop policy if exists "stacks accept requests sent to me" on public.stacks_friendships;
create policy "stacks accept requests sent to me" on public.stacks_friendships
  for update to authenticated using (addressee = auth.uid()) with check (addressee = auth.uid());
drop policy if exists "stacks remove friendships" on public.stacks_friendships;
create policy "stacks remove friendships" on public.stacks_friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));

create or replace function public.stacks_are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.stacks_friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

-- ───────────── Library ─────────────
create table if not exists public.stacks_books (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null,
  authors    text[] not null default '{}',
  cover_url  text,
  shelf      text not null check (shelf in ('want', 'reading', 'read', 'dnf')),
  rating     numeric(2, 1),
  data       jsonb not null,                      -- full book record from the app
  updated_at timestamptz not null,                -- client edit time (conflict resolution)
  synced_at  timestamptz not null default now(),  -- server time (pull cursor)
  deleted    boolean not null default false
);

create index if not exists stacks_books_user_synced on public.stacks_books (user_id, synced_at);

alter table public.stacks_books enable row level security;

-- Only the owner reads/writes raw rows (they include private notes).
drop policy if exists "stacks owner full access" on public.stacks_books;
create policy "stacks owner full access" on public.stacks_books
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.stacks_touch_synced_at() returns trigger
language plpgsql as $$ begin new.synced_at := now(); return new; end $$;

drop trigger if exists stacks_books_synced on public.stacks_books;
create trigger stacks_books_synced before insert or update on public.stacks_books
  for each row execute function public.stacks_touch_synced_at();

-- Friends / public visitors get a shelf without private notes or sessions.
create or replace function public.stacks_get_shelf(p_username text)
returns table (book_id uuid, title text, authors text[], cover_url text, shelf text, rating numeric, data jsonb)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.authors, b.cover_url, b.shelf, b.rating, b.data - 'notes' - 'sessions'
  from public.stacks_books b
  join public.stacks_profiles p on p.id = b.user_id
  where p.username = lower(p_username)
    and not b.deleted
    and (p.id = auth.uid() or p.is_public or public.stacks_are_friends(auth.uid(), p.id));
$$;

-- Wipe this user's Stacks data. Their login (shared with any other app in this project) is kept.
create or replace function public.stacks_delete_my_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from public.stacks_books b where b.user_id = auth.uid();
  delete from public.stacks_profiles p where p.id = auth.uid(); -- cascades to friendships
end $$;

-- ───────────── Permissions ─────────────
revoke all on function public.stacks_ensure_profile() from public, anon;
revoke all on function public.stacks_delete_my_data() from public, anon;
revoke all on function public.stacks_get_shelf(text) from public, anon;
revoke all on function public.stacks_are_friends(uuid, uuid) from public, anon;
grant execute on function public.stacks_ensure_profile() to authenticated;
grant execute on function public.stacks_delete_my_data() to authenticated;
grant execute on function public.stacks_get_shelf(text) to authenticated;
grant execute on function public.stacks_are_friends(uuid, uuid) to authenticated;
