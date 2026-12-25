-- WAKE AI cloud copy. The phone stays the source of truth for ringing; this is sync and backup.
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.alarms (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  label text check (length(label) <= 200), enabled smallint, sound_id text, gentle smallint, vibrate smallint, snooze_minutes integer, snooze_max integer, created_at bigint,
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.alarm_schedules (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  hour smallint check (hour between 0 and 23), minute smallint check (minute between 0 and 59), days text check (length(days) <= 40), once_date text check (length(once_date) <= 10),
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.challenges (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  kind text, difficulty text, count integer, phrase text check (length(phrase) <= 200), spec text check (length(spec) <= 20000),
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.wake_history (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 160),
  alarm_id text, label text check (length(label) <= 200), scheduled_at bigint, rang_at bigint, dismissed_at bigint, snoozes integer, outcome text check (outcome in ('completed', 'missed', 'skipped')), challenge_kind text, challenge_ms bigint,
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.challenge_attempts (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  wake_id text, kind text, started_at bigint, finished_at bigint, success smallint, mistakes integer,
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.user_statistics (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  xp integer, level integer, streak integer, best_streak integer,
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.achievements (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100),
  unlocked_at bigint,
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
create table public.user_preferences (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100 and id not like 'device.%'),
  value text check (length(value) <= 30000),
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);
-- The user's own audio stays on the phone. This table is reserved for its metadata.
create table public.alarm_sounds (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null check (length(id) <= 100), name text check (length(name) <= 200),
  updated_at bigint not null, deleted_at bigint, synced_at timestamptz not null default clock_timestamp(), primary key (user_id, id)
);

-- Newest edit wins, decided here so a phone that was offline for a week cannot undo later changes.
create function public.keep_newest() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then return null; end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['alarms','alarm_schedules','challenges','wake_history','challenge_attempts','user_statistics','achievements','user_preferences','alarm_sounds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create trigger newest before insert or update on public.%I for each row execute function public.keep_newest()', t);
    execute format('create index on public.%I (user_id, synced_at)', t);
  end loop;
end $$;

alter table public.users enable row level security;
revoke all on public.users from anon, authenticated;
grant select on public.users to authenticated;
create policy own_row on public.users for select to authenticated using (id = (select auth.uid()));
create function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.on_signup() from public, anon, authenticated;
create trigger wake_on_signup after insert on auth.users for each row execute function public.on_signup();

-- Daily limit on AI calls. Only the server can touch it.
create table public.ai_usage (user_id uuid not null references auth.users (id) on delete cascade, day date not null default current_date, calls integer not null default 0, primary key (user_id, day));
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
create function public.take_ai_call(who uuid, daily_limit integer) returns boolean language sql security definer set search_path = '' as $$
  insert into public.ai_usage as u (user_id, calls) values (who, 1)
  on conflict (user_id, day) do update set calls = u.calls + 1 where u.calls < daily_limit
  returning true;
$$;
revoke all on function public.take_ai_call(uuid, integer) from public, anon, authenticated;
grant execute on function public.take_ai_call(uuid, integer) to service_role;
