-- Fix audit trigger: map INSERT → 'create' to satisfy audit_logs.action check constraint
-- The constraint allows ('create','update','delete') but lower(tg_op) on INSERT yields 'insert',
-- which caused all audited INSERT operations (including pay_periods) to fail.

create or replace function audit_trigger_fn()
returns trigger language plpgsql security definer as $$
declare
  audit_action text;
begin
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
