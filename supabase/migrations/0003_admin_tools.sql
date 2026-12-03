-- RASS-DC: admin tools. Run after 0002_ledger.sql.
--   * delete_cycle: remove a cycle that has no payments.
--   * log_password_set: audit entry when an admin sets a member's password.

-- ---------------------------------------------------------------------------
-- Delete a cycle with its milestones and targets. Refused once any payment
-- (or reversal) has been recorded against it, so the ledger is never
-- rewritten. The audit triggers record every deleted row.
-- ---------------------------------------------------------------------------
create or replace function public.delete_cycle(p_cycle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from public.cycles where id = p_cycle_id) then
    raise exception 'Cycle not found';
  end if;
  if exists (select 1 from public.contributions where cycle_id = p_cycle_id) then
    raise exception 'This cycle has payments recorded, so it cannot be deleted';
  end if;

  delete from public.member_targets where cycle_id = p_cycle_id;
  delete from public.cycles where id = p_cycle_id; -- milestones go with it
end;
$$;

revoke execute on function public.delete_cycle(uuid) from anon, public;
grant execute on function public.delete_cycle(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Record that an admin set a member's password. The password itself is never
-- stored here. Called by the app just before it changes the password.
-- ---------------------------------------------------------------------------
create or replace function public.log_password_set(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from public.members where id = p_member_id) then
    raise exception 'Member not found';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (auth.uid(), 'PASSWORD_SET', 'members', p_member_id::text, null, null);
end;
$$;

revoke execute on function public.log_password_set(uuid) from anon, public;
grant execute on function public.log_password_set(uuid) to authenticated;
