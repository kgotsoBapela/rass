-- RASS-DC: races calendar, who rode which race, race photos.
-- Run once, after 0003_admin_tools.sql.
--
--   * Every signed-in member can see races, photos and who rode.
--   * Only admins add, change or delete them. Every change to a race or to who
--     rode it goes to the audit log.

create table public.races (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 120),
  race_on    date not null,
  cost_cents bigint check (cost_cents >= 0),   -- entry fee per rider; null = not known yet
  link       text check (link ~* '^https?://'),
  created_by uuid default auth.uid() references public.members (id),
  created_at timestamptz not null default now()
);

create table public.race_entries (
  id          uuid primary key default gen_random_uuid(),
  race_id     uuid not null references public.races (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete restrict,
  recorded_by uuid default auth.uid() references public.members (id),
  recorded_at timestamptz not null default now(),
  unique (race_id, member_id)
);

create table public.race_photos (
  id         uuid primary key default gen_random_uuid(),
  race_id    uuid not null references public.races (id) on delete cascade,
  path       text not null unique,
  created_at timestamptz not null default now()
);

create index on public.races (race_on);
create index on public.race_entries (member_id);
create index on public.race_photos (race_id);

create trigger races_audit
  after insert or update or delete on public.races
  for each row execute function public.write_audit_log();
create trigger race_entries_audit
  after insert or update or delete on public.race_entries
  for each row execute function public.write_audit_log();

-- ---------------------------------------------------------------------------
-- Rider names for the races ranking. Members can't read each other's rows, so
-- this shares the id and name only: no email, role, status or money.
-- ---------------------------------------------------------------------------
create or replace function public.rider_names()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.full_name
  from public.members m
  where m.status <> 'left'
    and exists (select 1 from public.members me where me.id = auth.uid())
  order by m.full_name;
$$;

revoke execute on function public.rider_names() from anon, public;
grant execute on function public.rider_names() to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.races enable row level security;
alter table public.race_entries enable row level security;
alter table public.race_photos enable row level security;

create policy "races: members read" on public.races for select to authenticated using (true);
create policy "race entries: members read" on public.race_entries for select to authenticated using (true);
create policy "race photos: members read" on public.race_photos for select to authenticated using (true);

create policy "races: admin insert" on public.races for insert to authenticated with check (public.is_admin());
create policy "races: admin update" on public.races for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "races: admin delete" on public.races for delete to authenticated using (public.is_admin());
create policy "race entries: admin insert" on public.race_entries for insert to authenticated with check (public.is_admin());
create policy "race entries: admin delete" on public.race_entries for delete to authenticated using (public.is_admin());
create policy "race photos: admin insert" on public.race_photos for insert to authenticated with check (public.is_admin());
create policy "race photos: admin delete" on public.race_photos for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.races to authenticated;
grant select, insert, delete on public.race_entries, public.race_photos to authenticated;
revoke all on public.races, public.race_entries, public.race_photos from anon;

-- ---------------------------------------------------------------------------
-- Private storage for race photos: <race_id>/<file>. Members view, admins manage.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('race-photos', 'race-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "race photos: read" on storage.objects for select to authenticated
  using (bucket_id = 'race-photos');
create policy "race photos: admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'race-photos' and public.is_admin());
create policy "race photos: admin remove" on storage.objects for delete to authenticated
  using (bucket_id = 'race-photos' and public.is_admin());
