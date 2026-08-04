-- Confirm distribution via RPC (no Edge Function required).
-- Atomically inserts distribution rows and closes the pay period.

create or replace function confirm_distribution(
  p_pay_period_id uuid,
  p_rows jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_status text;
  v_tip_total numeric;
  v_rows_sum numeric;
  v_now timestamptz := now();
begin
  v_role := current_user_role();
  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'Unauthorized: only admins and managers can confirm distributions';
  end if;

  select status into v_status
  from pay_periods
  where id = p_pay_period_id;

  if v_status is null then
    raise exception 'Pay period not found';
  end if;

  if v_status <> 'open' then
    raise exception 'Pay period is not open';
  end if;

  if exists (select 1 from distributions where pay_period_id = p_pay_period_id) then
    raise exception 'Distribution already confirmed for this pay period';
  end if;

  select total_amount into v_tip_total
  from tip_pools
  where pay_period_id = p_pay_period_id;

  if v_tip_total is null then
    raise exception 'Tip pool not found for this pay period';
  end if;

  if p_rows is null or jsonb_array_length(p_rows) = 0 then
    raise exception 'Distribution rows are required';
  end if;

  select coalesce(sum((elem->>'final_amount')::numeric), 0)
  into v_rows_sum
  from jsonb_array_elements(p_rows) as elem;

  if abs(v_rows_sum - v_tip_total) > 0.01 then
    raise exception
      'Distribution total (%) does not match tip pool total (%)',
      v_rows_sum,
      v_tip_total;
  end if;

  insert into distributions (
    pay_period_id,
    employee_id,
    area_share,
    hours_share,
    rate_multiplier,
    gross_amount,
    final_amount,
    confirmed_at
  )
  select
    p_pay_period_id,
    (elem->>'employee_id')::uuid,
    (elem->>'area_share')::numeric,
    (elem->>'hours_share')::numeric,
    (elem->>'rate_multiplier')::numeric,
    (elem->>'gross_amount')::numeric,
    (elem->>'final_amount')::numeric,
    v_now
  from jsonb_array_elements(p_rows) as elem;

  update pay_periods
  set status = 'closed'
  where id = p_pay_period_id;
end;
$$;

revoke all on function confirm_distribution(uuid, jsonb) from public;
grant execute on function confirm_distribution(uuid, jsonb) to authenticated;
