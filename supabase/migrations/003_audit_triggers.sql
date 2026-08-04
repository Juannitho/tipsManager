-- Migration: 003_audit_triggers.sql
-- Creates the generic audit trigger function and applies it to all audited tables.
-- Satisfies Requirements 11.1, 11.2

-- Generic audit trigger function
create or replace function audit_trigger_fn()
returns trigger language plpgsql security definer as $$
declare
  audit_action text;
begin
  -- Skip audit logging when there is no authenticated user (e.g. service role, migrations)
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  audit_action := case lower(tg_op)
    when 'insert' then 'create'
    else lower(tg_op)
  end;

  insert into audit_logs (actor_id, action, table_name, record_id, payload)
  values (
    auth.uid(),
    audit_action,
    tg_table_name,
    coalesce(new.id, old.id),
    jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
  );
  return coalesce(new, old);
end;
$$;

-- Apply audit trigger to: employees
create trigger employees_audit
  after insert or update or delete on employees
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: areas
create trigger areas_audit
  after insert or update or delete on areas
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: rate_config
create trigger rate_config_audit
  after insert or update or delete on rate_config
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: pay_periods
create trigger pay_periods_audit
  after insert or update or delete on pay_periods
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: shift_logs
create trigger shift_logs_audit
  after insert or update or delete on shift_logs
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: tip_pools
create trigger tip_pools_audit
  after insert or update or delete on tip_pools
  for each row execute function audit_trigger_fn();

-- Apply audit trigger to: distributions
create trigger distributions_audit
  after insert or update or delete on distributions
  for each row execute function audit_trigger_fn();
