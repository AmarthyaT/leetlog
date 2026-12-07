-- Supabase schema for LeetLog
create schema if not exists public;

-- User profiles (extends Supabase auth.users)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  leetcode_username text,
  email text,
  email_notifications boolean default false,
  whatsapp_notifications boolean default false,
  whatsapp_number text,
  whatsapp_api_key text,
  notification_day text default 'sunday',
  groq_api_key text,
  last_sync_at timestamptz,
  last_submission_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Add newer columns when the table already exists.
alter table profiles add column if not exists email text;
alter table profiles add column if not exists whatsapp_api_key text;

-- A LeetCode username may be linked from more than one account.
alter table profiles drop constraint if exists profiles_leetcode_username_key;

-- Cards table
create table if not exists cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  problem_id integer not null,
  problem_title text not null,
  problem_slug text not null,
  difficulty text check (difficulty in ('Easy','Medium','Hard')),
  lc_topic_tags text[],
  submission_id text,
  submitted_code text,
  language text,
  card_status text default 'pending' check (card_status in ('pending','generating','ready','failed')),
  pattern_tags text[],
  core_intuition text,
  approach_summary text,
  optimal_approach text,
  time_complexity text,
  space_complexity text,
  gotchas text[],
  struggle_assessment text,
  fsrs_stability float default 1.0,
  fsrs_difficulty float default 5.0,
  fsrs_reps integer default 0,
  fsrs_lapses integer default 0,
  fsrs_state text default 'new',
  due_date timestamptz default now(),
  last_reviewed_at timestamptz,
  solve_date timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, problem_id)
);

-- Review logs
create table if not exists review_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid references cards(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  rating integer check (rating in (1,2,3,4)),
  time_spent_seconds integer,
  reviewed_at timestamptz default now()
);

-- Notification logs
create table if not exists notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  type text check (type in ('weekly_digest','due_reminder')),
  channel text check (channel in ('email','whatsapp')),
  status text check (status in ('sent','failed')),
  sent_at timestamptz default now()
);

-- Row level security
alter table profiles enable row level security;
alter table cards enable row level security;
alter table review_logs enable row level security;
alter table notification_logs enable row level security;

drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles
  for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "own cards" on cards;
create policy "own cards" on cards
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own reviews" on review_logs;
create policy "own reviews" on review_logs
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      card_id is null
      or exists (
        select 1 from cards c
        where c.id = card_id and c.user_id = auth.uid()
      )
    )
  );

drop policy if exists "own notifications" on notification_logs;
create policy "own notifications" on notification_logs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Indexes
create index if not exists idx_cards_user_due on cards(user_id, due_date);
create index if not exists idx_cards_user_status on cards(user_id, card_status);
create index if not exists idx_cards_user_pattern on cards using gin(pattern_tags);
create index if not exists idx_review_logs_card on review_logs(card_id);

-- Trigger to auto-update updated_at
create or replace function update_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists cards_updated_at on cards;
create trigger cards_updated_at before update on cards
for each row execute function update_updated_at();

drop trigger if exists profiles_updated_at on profiles;
create trigger profiles_updated_at before update on profiles
for each row execute function update_updated_at();

-- Create a profile row whenever a user signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill emails for users created before the email column existed.
update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and p.email is null;
