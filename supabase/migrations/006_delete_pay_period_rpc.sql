-- Delete a pay period and all of its dependent records via RPC.
-- distributions is RLS select-only, so deletion must run with security definer.
-- Admin-only. Removes distributions -> tip_pools -> shift_logs -> pay_period atomically.

create or replace function delete_pay_period(
  p_pay_period_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_exists boolean;
begin
  v_role := current_user_role();
  if v_role is null or v_role <> 'admin' then
    raise exception 'Unauthorized: only admins can delete pay periods';
  end if;

  select exists (select 1 from pay_periods where id = p_pay_period_id)
  into v_exists;

  if not v_exists then
    raise exception 'Pay period not found';
  end if;

  delete from distributions where pay_period_id = p_pay_period_id;
  delete from tip_pools where pay_period_id = p_pay_period_id;
  delete from shift_logs where pay_period_id = p_pay_period_id;
  delete from pay_periods where id = p_pay_period_id;
end;
$$;

revoke all on function delete_pay_period(uuid) from public;
grant execute on function delete_pay_period(uuid) to authenticated;
