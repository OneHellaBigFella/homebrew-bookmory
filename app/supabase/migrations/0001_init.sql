-- Stacks: initial schema. Run in Supabase → SQL Editor (or `supabase db push`).

-- ───────────── Profiles ─────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  avatar_url   text,
  bio          text,
  is_public    boolean not null default false,
  yearly_goal  int check (yearly_goal between 0 and 1000),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Signed-in users can find each other by username (needed for friend search).
create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Create a profile automatically on first Google sign-in.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(split_part(new.email, '@', 1), 'reader'), '[^a-zA-Z0-9_]', '', 'g'));
  candidate text;
begin
  base := left(case when length(base) < 3 then 'reader' else base end, 18);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    candidate := base || '_' || substr(md5(random()::text), 1, 4);
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, candidate,
          coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
          new.raw_user_meta_data ->> 'avatar_url');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Friendships ─────────────
create table if not exists public.friendships (
  requester  uuid not null references public.profiles (id) on delete cascade,
  addressee  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

alter table public.friendships enable row level security;

create policy "see own friendships" on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));
create policy "send requests" on public.friendships
  for insert to authenticated with check (requester = auth.uid() and status = 'pending');
create policy "accept requests sent to me" on public.friendships
  for update to authenticated using (addressee = auth.uid()) with check (addressee = auth.uid());
create policy "remove friendships" on public.friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

-- ───────────── Library ─────────────
create table if not exists public.user_books (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null,
  authors    text[] not null default '{}',
  cover_url  text,
  shelf      text not null check (shelf in ('want', 'reading', 'read', 'dnf')),
  rating     numeric(2, 1),
  data       jsonb not null,               -- full book record from the app
  updated_at timestamptz not null,         -- client edit time (conflict resolution)
  synced_at  timestamptz not null default now(), -- server time (pull cursor)
  deleted    boolean not null default false
);

create index if not exists user_books_user_synced on public.user_books (user_id, synced_at);

alter table public.user_books enable row level security;

-- Only the owner reads/writes raw rows (they include private notes).
create policy "owner full access" on public.user_books
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$ begin new.synced_at := now(); return new; end $$;

drop trigger if exists user_books_synced on public.user_books;
create trigger user_books_synced before insert or update on public.user_books
  for each row execute function public.touch_synced_at();

-- Friends / public visitors get a shelf without private notes.
create or replace function public.get_shelf(p_username text)
returns table (id uuid, title text, authors text[], cover_url text, shelf text, rating numeric, data jsonb)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.authors, b.cover_url, b.shelf, b.rating, b.data - 'notes' - 'sessions'
  from public.user_books b
  join public.profiles p on p.id = b.user_id
  where p.username = lower(p_username)
    and not b.deleted
    and (p.id = auth.uid() or p.is_public or public.are_friends(auth.uid(), p.id));
$$;

-- Let a user wipe their account and everything in it.
create or replace function public.delete_me() returns void
language sql security definer set search_path = public, auth as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
grant execute on function public.get_shelf(text) to authenticated;
