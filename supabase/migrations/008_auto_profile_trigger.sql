-- Auto-create a profile for every new auth user.
-- Prevents the "Unauthorized" lockout that happens when an auth user exists
-- but has no profiles row (admin/manager role lives in profiles).
-- New users default to 'manager'; admin is granted via the SQL editor or
-- scripts/apply-db.mjs (SUPABASE_ADMIN_EMAIL).

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, role, full_name)
  values (
    new.id,
    'manager',
    coalesce(new.raw_user_meta_data->>'full_name', new.email)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
