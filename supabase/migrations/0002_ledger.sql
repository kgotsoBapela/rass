-- RASS-DC Phase 2: cycles, targets, milestones, and the ledger
-- (contributions, expenses, refunds), receipts storage, summary functions.
-- Run after 0001_members_and_roles.sql.
--
-- Ledger rules
--   * Money is stored in whole cents (bigint).
--   * Ledger rows are append-only: no UPDATE or DELETE for anyone.
--   * A mistake is fixed by inserting a reversal row: reverses_id points at
--     the original, amount is exactly minus the original. One reversal per
--     entry; a reversal can't itself be reversed.

-- ---------------------------------------------------------------------------
-- Cycles and milestones
-- ---------------------------------------------------------------------------
create table public.cycles (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  starts_on  date not null,
  ends_on    date not null,
  created_by uuid references public.members (id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);

create table public.milestones (
  id             uuid primary key default gen_random_uuid(),
  cycle_id       uuid not null references public.cycles (id) on delete cascade,
  seq            smallint not null check (seq between 1 and 3),
  due_on         date not null,
  cumulative_pct numeric(5, 2) not null check (cumulative_pct > 0 and cumulative_pct <= 100),
  unique (cycle_id, seq)
);

-- One target per member per cycle. Changes are kept in audit_log.
create table public.member_targets (
  id           uuid primary key default gen_random_uuid(),
  cycle_id     uuid not null references public.cycles (id) on delete restrict,
  member_id    uuid not null references public.members (id) on delete restrict,
  target_cents bigint not null check (target_cents >= 0),
  updated_by   uuid references public.members (id) default auth.uid(),
  updated_at   timestamptz not null default now(),
  unique (cycle_id, member_id)
);

create table public.categories (
  id     uuid primary key default gen_random_uuid(),
  name   text not null unique check (length(trim(name)) > 0),
  active boolean not null default true
);
insert into public.categories (name) values ('Events & gatherings');

create type public.payment_method as enum ('eft', 'cash', 'card', 'other');

-- ---------------------------------------------------------------------------
-- Ledger tables
-- ---------------------------------------------------------------------------
create table public.contributions (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references public.members (id) on delete restrict,
  cycle_id     uuid not null references public.cycles (id) on delete restrict,
  amount_cents bigint not null check (amount_cents <> 0),
  paid_on      date not null,
  method       public.payment_method not null default 'eft',
  reference    text not null default '',
  note         text not null default '',
  proof_path   text,
  reverses_id  uuid unique references public.contributions (id),
  recorded_by  uuid references public.members (id),
  recorded_at  timestamptz not null default now(),
  check ((reverses_id is null) = (amount_cents > 0))
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.categories (id),
  amount_cents bigint not null check (amount_cents <> 0),
  spent_on     date not null,
  description  text not null check (length(trim(description)) > 0),
  paid_to      text not null default '',
  method       public.payment_method not null default 'eft',
  reference    text not null default '',
  receipt_path text,
  reverses_id  uuid unique references public.expenses (id),
  recorded_by  uuid references public.members (id),
  recorded_at  timestamptz not null default now(),
  check ((reverses_id is null) = (amount_cents > 0))
);

create table public.refunds (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members (id) on delete restrict,
  amount_cents     bigint not null check (amount_cents <> 0),
  calculated_cents bigint,
  paid_on          date not null,
  method           public.payment_method not null default 'eft',
  reference        text not null default '',
  note             text not null default '',
  reverses_id      uuid unique references public.refunds (id),
  recorded_by      uuid references public.members (id),
  recorded_at      timestamptz not null default now(),
  check ((reverses_id is null) = (amount_cents > 0))
);

create index on public.contributions (member_id);
create index on public.contributions (cycle_id);
create index on public.expenses (spent_on);
create index on public.refunds (member_id);
create index on public.member_targets (member_id);

-- ---------------------------------------------------------------------------
-- Ledger guard: stamp the author, validate reversals.
-- ---------------------------------------------------------------------------
create or replace function public.ledger_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  orig record;
begin
  new.recorded_by := auth.uid();
  new.recorded_at := now();

  if new.reverses_id is not null then
    execute format(
      'select amount_cents, reverses_id from public.%I where id = $1', tg_table_name
    ) into orig using new.reverses_id;

    if orig is null then
      raise exception 'Entry to reverse was not found';
    end if;
    if orig.reverses_id is not null then
      raise exception 'A reversal cannot itself be reversed';
    end if;
    if new.amount_cents <> -orig.amount_cents then
      raise exception 'A reversal must be exactly minus the original amount';
    end if;
  end if;
  return new;
end;
$$;

create trigger contributions_guard before insert on public.contributions
  for each row execute function public.ledger_before_insert();
create trigger expenses_guard before insert on public.expenses
  for each row execute function public.ledger_before_insert();
create trigger refunds_guard before insert on public.refunds
  for each row execute function public.ledger_before_insert();

-- Reversals must copy the original's member / cycle so per-member totals net out.
create or replace function public.contribution_reversal_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reverses_id is not null and not exists (
    select 1 from public.contributions o
    where o.id = new.reverses_id and o.member_id = new.member_id and o.cycle_id = new.cycle_id
  ) then
    raise exception 'Reversal must be for the same member and cycle as the original';
  end if;
  return new;
end;
$$;
create trigger contributions_reversal_match before insert on public.contributions
  for each row execute function public.contribution_reversal_matches();

create or replace function public.refund_reversal_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reverses_id is not null and not exists (
    select 1 from public.refunds o where o.id = new.reverses_id and o.member_id = new.member_id
  ) then
    raise exception 'Reversal must be for the same member as the original';
  end if;
  return new;
end;
$$;
create trigger refunds_reversal_match before insert on public.refunds
  for each row execute function public.refund_reversal_matches();

-- Milestones: within the cycle, dates and percentages strictly increasing,
-- and the last milestone is 100%. Checked at commit so all 3 can be saved.
create or replace function public.check_cycle_milestones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_start date;
  c_end date;
  prev_due date;
  prev_pct numeric;
  m record;
  n int := 0;
  cid uuid;
begin
  if tg_op = 'DELETE' then cid := old.cycle_id; else cid := new.cycle_id; end if;
  select starts_on, ends_on into c_start, c_end from public.cycles where id = cid;
  if not found then return null; end if; -- cycle deleted

  for m in select seq, due_on, cumulative_pct from public.milestones
           where cycle_id = cid order by seq loop
    n := n + 1;
    if m.due_on < c_start or m.due_on > c_end then
      raise exception 'Milestone % must fall inside the cycle dates', m.seq;
    end if;
    if prev_due is not null and (m.due_on <= prev_due or m.cumulative_pct <= prev_pct) then
      raise exception 'Milestone dates and percentages must increase';
    end if;
    prev_due := m.due_on;
    prev_pct := m.cumulative_pct;
  end loop;

  if n <> 3 then raise exception 'A cycle needs exactly 3 milestones'; end if;
  if prev_pct <> 100 then raise exception 'The last milestone must be 100%%'; end if;
  return null;
end;
$$;

create constraint trigger milestones_valid
  after insert or update or delete on public.milestones
  deferrable initially deferred
  for each row execute function public.check_cycle_milestones();

-- Keep targets' author/time current.
create or replace function public.member_targets_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
create trigger member_targets_stamp before insert or update on public.member_targets
  for each row execute function public.member_targets_stamp();

-- Audit everything.
create trigger cycles_audit after insert or update or delete on public.cycles
  for each row execute function public.write_audit_log();
create trigger milestones_audit after insert or update or delete on public.milestones
  for each row execute function public.write_audit_log();
create trigger member_targets_audit after insert or update or delete on public.member_targets
  for each row execute function public.write_audit_log();
create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function public.write_audit_log();
create trigger contributions_audit after insert on public.contributions
  for each row execute function public.write_audit_log();
create trigger expenses_audit after insert on public.expenses
  for each row execute function public.write_audit_log();
create trigger refunds_audit after insert on public.refunds
  for each row execute function public.write_audit_log();

-- ---------------------------------------------------------------------------
-- Cycle creation in one transaction (cycle + its 3 milestones).
-- ---------------------------------------------------------------------------
create or replace function public.create_cycle(
  p_name text, p_starts_on date, p_ends_on date,
  p_due_on date[], p_pct numeric[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cid uuid;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if coalesce(array_length(p_due_on, 1), 0) <> 3 or coalesce(array_length(p_pct, 1), 0) <> 3 then
    raise exception 'A cycle needs exactly 3 milestones';
  end if;

  insert into public.cycles (name, starts_on, ends_on)
  values (trim(p_name), p_starts_on, p_ends_on)
  returning id into cid;

  for i in 1..3 loop
    insert into public.milestones (cycle_id, seq, due_on, cumulative_pct)
    values (cid, i, p_due_on[i], p_pct[i]);
  end loop;
  return cid;
end;
$$;

-- Edit a cycle's dates and milestones in one transaction, so the
-- milestone checks see the finished state rather than half an edit.
create or replace function public.update_cycle(
  p_cycle_id uuid, p_name text, p_starts_on date, p_ends_on date,
  p_due_on date[], p_pct numeric[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if coalesce(array_length(p_due_on, 1), 0) <> 3 or coalesce(array_length(p_pct, 1), 0) <> 3 then
    raise exception 'A cycle needs exactly 3 milestones';
  end if;

  update public.cycles
     set name = trim(p_name), starts_on = p_starts_on, ends_on = p_ends_on
   where id = p_cycle_id;
  if not found then raise exception 'Cycle not found'; end if;

  for i in 1..3 loop
    update public.milestones
       set due_on = p_due_on[i], cumulative_pct = p_pct[i]
     where cycle_id = p_cycle_id and seq = i;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pool balance (all time) = contributions - expenses - refunds
-- ---------------------------------------------------------------------------
create or replace function public.pool_balance_cents()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(amount_cents) from public.contributions), 0)
       - coalesce((select sum(amount_cents) from public.expenses), 0)
       - coalesce((select sum(amount_cents) from public.refunds), 0);
$$;

-- Group totals for a cycle. Any signed-in member may call this: it returns
-- only totals, never other members' individual figures.
-- Members who have left are excluded from both the group target and paid.
create or replace function public.cycle_summary(p_cycle_id uuid)
returns table (
  group_target_cents bigint,
  group_paid_cents   bigint,
  member_count       int,
  pool_balance_cents bigint,
  spent_cents        bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with counted as (
    select m.id from public.members m where m.status <> 'left'
  )
  select
    coalesce((select sum(t.target_cents) from public.member_targets t
              where t.cycle_id = p_cycle_id and t.member_id in (select id from counted)), 0)::bigint,
    coalesce((select sum(c.amount_cents) from public.contributions c
              where c.cycle_id = p_cycle_id and c.member_id in (select id from counted)), 0)::bigint,
    (select count(*) from public.member_targets t
      where t.cycle_id = p_cycle_id and t.member_id in (select id from counted))::int,
    public.pool_balance_cents(),
    coalesce((select sum(e.amount_cents) from public.expenses e, public.cycles cy
              where cy.id = p_cycle_id and e.spent_on between cy.starts_on and cy.ends_on), 0)::bigint
  where auth.uid() is not null;
$$;

-- Refund for a leaving member, by share of contributions:
--   leaver's net contributions / net contributions of all members not yet
--   left (the leaver included) * pool balance. Rounded down to the cent.
-- Admins only.
create or replace function public.calculate_refund(p_member_id uuid)
returns table (
  member_contributed_cents bigint,
  group_contributed_cents  bigint,
  pool_balance_cents       bigint,
  refund_cents             bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  mine bigint;
  total bigint;
  pool bigint;
  already bigint;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;

  select coalesce(sum(amount_cents), 0) into mine
    from public.contributions where member_id = p_member_id;
  select coalesce(sum(c.amount_cents), 0) into total
    from public.contributions c join public.members m on m.id = c.member_id
    where m.status <> 'left' or m.id = p_member_id;
  select coalesce(sum(amount_cents), 0) into already
    from public.refunds where member_id = p_member_id;
  pool := public.pool_balance_cents();

  member_contributed_cents := mine;
  group_contributed_cents := total;
  pool_balance_cents := pool;
  if total <= 0 or mine <= 0 or pool <= 0 or already > 0 then
    refund_cents := 0;
  else
    refund_cents := floor((mine::numeric / total::numeric) * pool)::bigint;
  end if;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.cycles enable row level security;
alter table public.milestones enable row level security;
alter table public.member_targets enable row level security;
alter table public.categories enable row level security;
alter table public.contributions enable row level security;
alter table public.expenses enable row level security;
alter table public.refunds enable row level security;

-- Everyone signed in can read cycles, milestones, categories, expenses.
create policy "cycles: members read" on public.cycles for select to authenticated using (true);
create policy "milestones: members read" on public.milestones for select to authenticated using (true);
create policy "categories: members read" on public.categories for select to authenticated using (true);
create policy "expenses: members read" on public.expenses for select to authenticated using (true);

-- Own rows or admin.
create policy "targets: own or admin" on public.member_targets for select to authenticated
  using (member_id = auth.uid() or public.is_admin());
create policy "contributions: own or admin" on public.contributions for select to authenticated
  using (member_id = auth.uid() or public.is_admin());
create policy "refunds: own or admin" on public.refunds for select to authenticated
  using (member_id = auth.uid() or public.is_admin());

-- Admin writes.
create policy "cycles: admin insert" on public.cycles for insert to authenticated with check (public.is_admin());
create policy "cycles: admin update" on public.cycles for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "milestones: admin insert" on public.milestones for insert to authenticated with check (public.is_admin());
create policy "milestones: admin update" on public.milestones for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "targets: admin insert" on public.member_targets for insert to authenticated with check (public.is_admin());
create policy "targets: admin update" on public.member_targets for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "categories: admin insert" on public.categories for insert to authenticated with check (public.is_admin());
create policy "categories: admin update" on public.categories for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "contributions: admin insert" on public.contributions for insert to authenticated with check (public.is_admin());
create policy "expenses: admin insert" on public.expenses for insert to authenticated with check (public.is_admin());
create policy "refunds: admin insert" on public.refunds for insert to authenticated with check (public.is_admin());

-- Append-only ledger; nothing is deleted.
revoke update, delete, truncate on public.contributions, public.expenses, public.refunds from anon, authenticated;
revoke delete, truncate on public.cycles, public.milestones, public.member_targets, public.categories from anon, authenticated;
revoke all on public.cycles, public.milestones, public.member_targets, public.categories,
  public.contributions, public.expenses, public.refunds from anon;

revoke execute on function public.calculate_refund(uuid) from anon, public;
revoke execute on function public.cycle_summary(uuid) from anon, public;
revoke execute on function public.pool_balance_cents() from anon, public;
revoke execute on function public.create_cycle(text, date, date, date[], numeric[]) from anon, public;
revoke execute on function public.update_cycle(uuid, text, date, date, date[], numeric[]) from anon, public;
grant execute on function public.update_cycle(uuid, text, date, date, date[], numeric[]) to authenticated;
grant execute on function public.calculate_refund(uuid) to authenticated;
grant execute on function public.cycle_summary(uuid) to authenticated;
grant execute on function public.pool_balance_cents() to authenticated;
grant execute on function public.create_cycle(text, date, date, date[], numeric[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Private storage for proof of payment and receipts.
--   contributions/<member_id>/<file>  readable by that member and admins
--   expenses/<file>                   readable by all members
-- Only admins upload. Files are never deleted through the API.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy "receipts: admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_admin());

create policy "receipts: read" on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts' and (
      public.is_admin()
      or (storage.foldername(name))[1] = 'expenses'
      or ((storage.foldername(name))[1] = 'contributions'
          and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );
