-- Multi-restaurant support.
-- Scopes employees, areas, pay_periods, and rate_config by restaurant so two
-- venues can manage tip splits independently.

-- ---------------------------------------------------------------------------
-- restaurants table
-- ---------------------------------------------------------------------------
create table if not exists restaurants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

alter table restaurants enable row level security;

drop policy if exists "restaurants_select" on restaurants;
create policy "restaurants_select" on restaurants
  for select
  using (auth.uid() is not null);

drop policy if exists "restaurants_write" on restaurants;
create policy "restaurants_write" on restaurants
  for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

drop trigger if exists restaurants_audit on restaurants;
create trigger restaurants_audit
  after insert or update or delete on restaurants
  for each row execute function audit_trigger_fn();

-- ---------------------------------------------------------------------------
-- Default restaurant to hold all pre-existing data
-- ---------------------------------------------------------------------------
insert into restaurants (id, name)
values ('00000000-0000-0000-0000-0000000000aa', 'Restaurant 1')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Add restaurant_id (nullable first, backfill, then enforce NOT NULL)
-- ---------------------------------------------------------------------------
alter table employees   add column if not exists restaurant_id uuid references restaurants(id);
alter table areas       add column if not exists restaurant_id uuid references restaurants(id);
alter table pay_periods add column if not exists restaurant_id uuid references restaurants(id);
alter table rate_config add column if not exists restaurant_id uuid references restaurants(id);

update employees   set restaurant_id = '00000000-0000-0000-0000-0000000000aa' where restaurant_id is null;
update areas       set restaurant_id = '00000000-0000-0000-0000-0000000000aa' where restaurant_id is null;
update pay_periods set restaurant_id = '00000000-0000-0000-0000-0000000000aa' where restaurant_id is null;
update rate_config set restaurant_id = '00000000-0000-0000-0000-0000000000aa' where restaurant_id is null;

alter table employees   alter column restaurant_id set not null;
alter table areas       alter column restaurant_id set not null;
alter table pay_periods alter column restaurant_id set not null;
alter table rate_config alter column restaurant_id set not null;

create index if not exists idx_employees_restaurant   on employees(restaurant_id);
create index if not exists idx_areas_restaurant        on areas(restaurant_id);
create index if not exists idx_pay_periods_restaurant  on pay_periods(restaurant_id);
create index if not exists idx_rate_config_restaurant  on rate_config(restaurant_id);

-- ---------------------------------------------------------------------------
-- Pay period overlap is now per-restaurant
-- ---------------------------------------------------------------------------
alter table pay_periods drop constraint if exists no_overlap;
alter table pay_periods add constraint no_overlap
  exclude using gist (
    restaurant_id with =,
    daterange(start_date, end_date, '[]') with &&
  );

-- ---------------------------------------------------------------------------
-- Rate config is unique per (restaurant, employment_type)
-- ---------------------------------------------------------------------------
alter table rate_config drop constraint if exists rate_config_employment_type_key;
alter table rate_config drop constraint if exists rate_config_restaurant_type_key;
alter table rate_config add constraint rate_config_restaurant_type_key
  unique (restaurant_id, employment_type);

-- ---------------------------------------------------------------------------
-- create_restaurant RPC: creates a restaurant and seeds default rate config.
-- Admin-only. Areas are left for the admin to define per restaurant.
-- ---------------------------------------------------------------------------
create or replace function create_restaurant(p_name text)
returns restaurants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_restaurant restaurants;
begin
  v_role := current_user_role();
  if v_role is null or v_role <> 'admin' then
    raise exception 'Unauthorized: only admins can create restaurants';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'Restaurant name is required';
  end if;

  insert into restaurants (name)
  values (trim(p_name))
  returning * into v_restaurant;

  insert into rate_config (restaurant_id, employment_type, base_multiplier, leader_bonus_multiplier)
  values
    (v_restaurant.id, 'full_time', 1.00, 0.25),
    (v_restaurant.id, 'part_time', 0.85, 0.20),
    (v_restaurant.id, 'casual',    0.75, 0.15);

  return v_restaurant;
end;
$$;

revoke all on function create_restaurant(text) from public;
grant execute on function create_restaurant(text) to authenticated;
