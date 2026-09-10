-- Team management: promote the founding account to admin, track email on
-- profiles so the Team page can list teammates, and add an admin-only RPC
-- for changing someone's role (with a safeguard against removing the last
-- admin). Also brings `profiles` in line with the other tables by auditing
-- role changes.

-- ============================================================
-- 1. profiles.email — denormalized from auth.users so admins can list
--    teammates without needing service-role access to auth.users.
-- ============================================================
alter table profiles add column if not exists email text;

update profiles p
set email = u.email
from auth.users u
where p.id = u.id
  and p.email is distinct from u.email;

-- Keep it populated for every future signup.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, role, full_name, email)
  values (
    new.id,
    'manager',
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.email
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

-- ============================================================
-- 2. One-time fix: promote the account that has been locked out of admin
--    access back to admin. Safe to re-run — no-ops once already admin.
-- ============================================================
update profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('creativotutto@gmail.com')
  and p.role <> 'admin';

-- ============================================================
-- 3. Audit role/profile changes like every other table.
-- ============================================================
drop trigger if exists profiles_audit on profiles;
create trigger profiles_audit
  after insert or update or delete on profiles
  for each row execute function audit_trigger_fn();

-- ============================================================
-- 4. set_user_role RPC — the only way a role can change from the client.
--    No RLS update policy is granted on profiles; every role change must
--    go through here so the "last admin" safeguard can't be bypassed.
-- ============================================================
create or replace function set_user_role(target_user_id uuid, new_role text)
returns profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role text;
  v_admin_count int;
  v_profile profiles;
begin
  v_caller_role := current_user_role();
  if v_caller_role is null or v_caller_role <> 'admin' then
    raise exception 'Unauthorized: only admins can change roles';
  end if;

  if new_role not in ('admin', 'manager') then
    raise exception 'Invalid role: %', new_role;
  end if;

  if not exists (select 1 from profiles where id = target_user_id) then
    raise exception 'User not found';
  end if;

  -- Guard: never allow the last remaining admin to be demoted.
  if new_role = 'manager' then
    select count(*) into v_admin_count from profiles where role = 'admin';
    if v_admin_count <= 1 and exists (
      select 1 from profiles where id = target_user_id and role = 'admin'
    ) then
      raise exception 'Cannot demote the last remaining admin';
    end if;
  end if;

  update profiles
  set role = new_role
  where id = target_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function set_user_role(uuid, text) from public;
grant execute on function set_user_role(uuid, text) to authenticated;
