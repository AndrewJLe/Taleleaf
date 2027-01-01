-- TaleLeaf's database. Paste all of this into the Supabase SQL editor and run it once.
-- Running it again is safe, and keeps everyone's data.
--
-- One table holds everything that syncs: a book's details and place, a note, a bookmark, a
-- word that was looked up, a highlight theme, a folder, a headline, a profile, a tag for notes, a guess, or a part of a story guide. Book files and
-- AI keys are never stored here.

create table if not exists public.items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  id text not null check (char_length(id) between 1 and 200),
  -- Null once deleted, so that other devices find out.
  data jsonb check (octet_length(data::text) <= 200000),
  -- When it was changed, in milliseconds, by the clock of the device that changed it.
  changed_at bigint not null,
  -- Goes up with every change, so a device can ask for everything since last time.
  seq bigint not null,
  primary key (user_id, kind, id)
);

-- Kept apart from the table, so that running this again brings an older one up to date.
alter table public.items drop constraint if exists items_kind_check;
alter table public.items add constraint items_kind_check
  check (kind in (
    'book', 'note', 'guide', 'bookmark', 'word', 'tag', 'theme', 'folder', 'headline', 'profile',
    'label', 'guess'
  ));

create index if not exists items_by_seq on public.items (user_id, seq);
create sequence if not exists public.items_seq;

-- People can only ever see and change their own rows.
alter table public.items enable row level security;

drop policy if exists "Read your own" on public.items;
create policy "Read your own" on public.items for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Add your own" on public.items;
create policy "Add your own" on public.items for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Change your own" on public.items;
create policy "Change your own" on public.items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;
grant usage on sequence public.items_seq to authenticated;

-- Keeps the latest change when two devices changed the same thing, and numbers each change.
create or replace function public.stamp_item() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  -- One change at a time per person, so numbers appear in order and none is skipped.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  -- A device whose clock runs ahead shouldn't win every time.
  new.changed_at := least(new.changed_at, (extract(epoch from pg_catalog.clock_timestamp()) * 1000)::bigint);
  if tg_op = 'UPDATE' and new.changed_at <= old.changed_at then
    return null;
  end if;
  new.seq := pg_catalog.nextval('public.items_seq');
  return new;
end;
$$;

drop trigger if exists stamp_item on public.items;
create trigger stamp_item before insert or update on public.items
  for each row execute function public.stamp_item();

-- Stops one account from filling the database.
create or replace function public.limit_items() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if (select count(*) from public.items where user_id = (select auth.uid())) > 20000 then
    raise exception 'This account has reached its limit';
  end if;
  return null;
end;
$$;

drop trigger if exists limit_items on public.items;
create trigger limit_items after insert on public.items
  for each statement execute function public.limit_items();

-- Lets people delete their account, and everything in it, themselves.
create or replace function public.delete_account() returns void
  language sql security definer set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- Public profiles. Each row is a copy of only what its reader has chosen to show, and it's deleted when they make
-- their profile private again.
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- The end of its address, part of which is random.
  handle text not null unique check (handle ~ '^[a-z0-9-]{8,60}$'),
  data jsonb not null check (octet_length(data::text) <= 200000)
);

alter table public.profiles enable row level security;

drop policy if exists "See your own profile" on public.profiles;
create policy "See your own profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Add your own profile" on public.profiles;
create policy "Add your own profile" on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Change your own profile" on public.profiles;
create policy "Change your own profile" on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Delete your own profile" on public.profiles;
create policy "Delete your own profile" on public.profiles for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;

-- The only way for anyone else to see a profile. It takes the whole address, so nobody can list them, and it gives
-- away nothing about whose account it is.
create or replace function public.public_profile(wanted text) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select data from public.profiles where handle = wanted;
$$;

revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;
