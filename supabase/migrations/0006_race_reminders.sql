-- RASS-DC: entries closing date and push-notification reminders.
-- Run once, after 0005_race_distance.sql.
--
--   * races.entries_close_on: the last day to enter the race.
--   * push_subscriptions: one row per phone/browser that turned reminders on.
--   * race_reminders_sent: which riders were already reminded about which race,
--     so the daily job never sends the same reminder twice.

alter table public.races
  add column if not exists entries_close_on date;
alter table public.races
  drop constraint if exists races_entries_close_check,
  add constraint races_entries_close_check check (entries_close_on is null or entries_close_on <= race_on);

create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references public.members (id) on delete cascade,
  endpoint     text not null unique check (endpoint ~ '^https://'),
  p256dh       text not null,
  auth         text not null,
  created_at   timestamptz not null default now()
);
create index if not exists push_subscriptions_member_idx on public.push_subscriptions (member_id);

create table if not exists public.race_reminders_sent (
  race_id   uuid not null references public.races (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  sent_at   timestamptz not null default now(),
  primary key (race_id, member_id)
);

-- ---------------------------------------------------------------------------
-- Save this phone's subscription for the signed-in member. If the phone was
-- used by someone else before, it now belongs to whoever turned reminders on.
-- ---------------------------------------------------------------------------
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.members where id = auth.uid()) then
    raise exception 'Not signed in';
  end if;
  insert into public.push_subscriptions (member_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text) from anon, public;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Members see and remove their own phones. Sending is done by the server with
-- the secret key, which is the only way to read everyone's subscriptions.
alter table public.push_subscriptions enable row level security;
alter table public.race_reminders_sent enable row level security;

drop policy if exists "push: own read" on public.push_subscriptions;
drop policy if exists "push: own delete" on public.push_subscriptions;
create policy "push: own read" on public.push_subscriptions for select to authenticated using (member_id = auth.uid());
create policy "push: own delete" on public.push_subscriptions for delete to authenticated using (member_id = auth.uid());

revoke all on public.push_subscriptions, public.race_reminders_sent from anon;
revoke insert, update on public.push_subscriptions from authenticated;
revoke all on public.race_reminders_sent from authenticated;
grant select, delete on public.push_subscriptions to authenticated;
