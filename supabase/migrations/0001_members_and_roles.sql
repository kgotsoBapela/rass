-- RASS-DC Phase 1: members, roles, status history, audit log, row-level security.
-- Run once in the Supabase SQL editor (or with `supabase db push`).

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('admin', 'member');
create type public.member_status as enum ('active', 'paused', 'left');

-- ---------------------------------------------------------------------------
-- Members: one row per login. Created automatically when an auth user is
-- created (invite), see handle_new_user() below.
-- ---------------------------------------------------------------------------
create table public.members (
  id                  uuid primary key references auth.users (id) on delete restrict,
  full_name           text not null default '',
  email               text not null unique,
  role                public.member_role not null default 'member',
  status              public.member_status not null default 'active',
  status_effective_on date not null default current_date,
  joined_on           date not null default current_date,
  left_on             date,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.member_status_changes (
  id           bigint generated always as identity primary key,
  member_id    uuid not null references public.members (id) on delete restrict,
  status       public.member_status not null,
  effective_on date not null,
  recorded_by  uuid references public.members (id),
  recorded_at  timestamptz not null default now()
);

create table public.audit_log (
  id        bigint generated always as identity primary key,
  actor_id  uuid,
  action    text not null,          -- INSERT | UPDATE | DELETE
  entity    text not null,          -- table name
  entity_id text not null,
  before    jsonb,
  after     jsonb,
  at        timestamptz not null default now()
);

create index on public.member_status_changes (member_id);
create index on public.audit_log (entity, entity_id);

-- ---------------------------------------------------------------------------
-- Helper: is the current user an admin? SECURITY DEFINER so it can read
-- members without recursing through RLS.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> member row
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.members (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Member update rules
--  * keep updated_at / left_on in step with status
--  * log every status change with its effective date
--  * never leave the group without an active admin
-- ---------------------------------------------------------------------------
create or replace function public.members_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  -- id, email and joined_on are fixed once created
  new.id := old.id;
  new.email := old.email;

  if new.status is distinct from old.status then
    if new.status = 'left' then
      new.left_on := new.status_effective_on;
    else
      new.left_on := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger members_before_update
  before update on public.members
  for each row execute function public.members_before_update();

create or replace function public.members_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.status_effective_on is distinct from old.status_effective_on then
    insert into public.member_status_changes (member_id, status, effective_on, recorded_by)
    values (new.id, new.status, new.status_effective_on, auth.uid());
  end if;

  if not exists (
    select 1 from public.members where role = 'admin' and status = 'active'
  ) then
    raise exception 'RASS-DC must always have at least one active admin';
  end if;
  return null;
end;
$$;

create trigger members_after_update
  after update on public.members
  for each row execute function public.members_after_update();

-- ---------------------------------------------------------------------------
-- Generic audit trigger (reused by ledger tables in Phase 2)
-- ---------------------------------------------------------------------------
create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    coalesce(new.id, old.id)::text,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger members_audit
  after insert or update or delete on public.members
  for each row execute function public.write_audit_log();

-- ---------------------------------------------------------------------------
-- Row-level security
--   members:  see own row; admins see and update everyone. Nobody inserts or
--             deletes through the API (rows come from the auth trigger;
--             people leave by status, never by deletion).
--   history / audit: admins read; own status history readable by the member.
-- ---------------------------------------------------------------------------
alter table public.members enable row level security;
alter table public.member_status_changes enable row level security;
alter table public.audit_log enable row level security;

create policy "members: read own row or admin reads all"
  on public.members for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "members: admins update"
  on public.members for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "status changes: own or admin"
  on public.member_status_changes for select to authenticated
  using (member_id = auth.uid() or public.is_admin());

create policy "audit log: admins read"
  on public.audit_log for select to authenticated
  using (public.is_admin());

-- Lock down defaults: no direct writes except the update policy above.
revoke insert, delete on public.members from anon, authenticated;
revoke insert, update, delete on public.member_status_changes from anon, authenticated;
revoke insert, update, delete on public.audit_log from anon, authenticated;
revoke all on public.members, public.member_status_changes, public.audit_log from anon;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
