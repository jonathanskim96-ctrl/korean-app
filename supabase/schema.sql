-- Korean App: database setup for Supabase.
-- Run this once, by hand, in the Supabase SQL editor.
--
-- Each table holds one kind of record, as JSON, one row per record per account.
-- You can only reach your own rows. Nothing can be deleted through the app's key, and
-- reviews and rewards can only be added to.
--
-- Everything is inside one transaction. If any name is already taken (for example, by another
-- app in the same project), the whole script stops and changes nothing.

begin;

-- Every insert or update takes the next number, so a device can ask for "everything after N".
create sequence public.sync_seq;
revoke all on sequence public.sync_seq from anon, authenticated;
grant usage on sequence public.sync_seq to authenticated;

create function public.set_sync_seq() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.seq := nextval('public.sync_seq');
  return new;
end
$$;
-- It only runs as a trigger, so nobody needs to call it.
revoke execute on function public.set_sync_seq() from public, anon, authenticated;

-- items
create table public.items (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index items_seq on public.items (user_id, seq);
create trigger set_seq before insert or update on public.items
  for each row execute function public.set_sync_seq();
alter table public.items enable row level security;
create policy items_select on public.items for select to authenticated
  using (user_id = (select auth.uid()));
create policy items_insert on public.items for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy items_update on public.items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;

-- cards
create table public.cards (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index cards_seq on public.cards (user_id, seq);
create trigger set_seq before insert or update on public.cards
  for each row execute function public.set_sync_seq();
alter table public.cards enable row level security;
create policy cards_select on public.cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy cards_insert on public.cards for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy cards_update on public.cards for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.cards from anon, authenticated;
grant select, insert, update on public.cards to authenticated;

-- reviews (add only: never updated)
create table public.reviews (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index reviews_seq on public.reviews (user_id, seq);
create trigger set_seq before insert or update on public.reviews
  for each row execute function public.set_sync_seq();
alter table public.reviews enable row level security;
create policy reviews_select on public.reviews for select to authenticated
  using (user_id = (select auth.uid()));
create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
revoke all on public.reviews from anon, authenticated;
grant select, insert on public.reviews to authenticated;

-- lessons
create table public.lessons (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index lessons_seq on public.lessons (user_id, seq);
create trigger set_seq before insert or update on public.lessons
  for each row execute function public.set_sync_seq();
alter table public.lessons enable row level security;
create policy lessons_select on public.lessons for select to authenticated
  using (user_id = (select auth.uid()));
create policy lessons_insert on public.lessons for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy lessons_update on public.lessons for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.lessons from anon, authenticated;
grant select, insert, update on public.lessons to authenticated;

-- talks
create table public.talks (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index talks_seq on public.talks (user_id, seq);
create trigger set_seq before insert or update on public.talks
  for each row execute function public.set_sync_seq();
alter table public.talks enable row level security;
create policy talks_select on public.talks for select to authenticated
  using (user_id = (select auth.uid()));
create policy talks_insert on public.talks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy talks_update on public.talks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.talks from anon, authenticated;
grant select, insert, update on public.talks to authenticated;

-- fixes
create table public.fixes (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index fixes_seq on public.fixes (user_id, seq);
create trigger set_seq before insert or update on public.fixes
  for each row execute function public.set_sync_seq();
alter table public.fixes enable row level security;
create policy fixes_select on public.fixes for select to authenticated
  using (user_id = (select auth.uid()));
create policy fixes_insert on public.fixes for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy fixes_update on public.fixes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.fixes from anon, authenticated;
grant select, insert, update on public.fixes to authenticated;

-- asks
create table public.asks (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index asks_seq on public.asks (user_id, seq);
create trigger set_seq before insert or update on public.asks
  for each row execute function public.set_sync_seq();
alter table public.asks enable row level security;
create policy asks_select on public.asks for select to authenticated
  using (user_id = (select auth.uid()));
create policy asks_insert on public.asks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy asks_update on public.asks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.asks from anon, authenticated;
grant select, insert, update on public.asks to authenticated;

-- settings
create table public.settings (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index settings_seq on public.settings (user_id, seq);
create trigger set_seq before insert or update on public.settings
  for each row execute function public.set_sync_seq();
alter table public.settings enable row level security;
create policy settings_select on public.settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy settings_insert on public.settings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy settings_update on public.settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.settings from anon, authenticated;
grant select, insert, update on public.settings to authenticated;

-- check_state
create table public.check_state (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index check_state_seq on public.check_state (user_id, seq);
create trigger set_seq before insert or update on public.check_state
  for each row execute function public.set_sync_seq();
alter table public.check_state enable row level security;
create policy check_state_select on public.check_state for select to authenticated
  using (user_id = (select auth.uid()));
create policy check_state_insert on public.check_state for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy check_state_update on public.check_state for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.check_state from anon, authenticated;
grant select, insert, update on public.check_state to authenticated;

-- progress
create table public.progress (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index progress_seq on public.progress (user_id, seq);
create trigger set_seq before insert or update on public.progress
  for each row execute function public.set_sync_seq();
alter table public.progress enable row level security;
create policy progress_select on public.progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy progress_insert on public.progress for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy progress_update on public.progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

-- rewards (add only: never updated)
create table public.rewards (
  user_id uuid not null default auth.uid(),
  key text not null,
  data jsonb not null,
  seq bigint not null default 0,
  primary key (user_id, key)
);
create index rewards_seq on public.rewards (user_id, seq);
create trigger set_seq before insert or update on public.rewards
  for each row execute function public.set_sync_seq();
alter table public.rewards enable row level security;
create policy rewards_select on public.rewards for select to authenticated
  using (user_id = (select auth.uid()));
create policy rewards_insert on public.rewards for insert to authenticated
  with check (user_id = (select auth.uid()));
revoke all on public.rewards from anon, authenticated;
grant select, insert on public.rewards to authenticated;

commit;
