-- ============================================================
-- COMBINED SETUP SCRIPT
-- Run this once in Supabase SQL Editor to set up everything
-- ============================================================

-- Extensions
create extension if not exists btree_gist;

-- ============================================================
-- TABLES
-- ============================================================

create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin', 'manager')),
  full_name   text,
  created_at  timestamptz not null default now()
);

create table if not exists areas (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  percentage  numeric(5,2) not null check (percentage > 0 and percentage <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists rate_config (
  id                      uuid primary key default gen_random_uuid(),
  employment_type         text not null unique check (employment_type in ('full_time','part_time','casual')),
  base_multiplier         numeric(4,2) not null check (base_multiplier > 0),
  leader_bonus_multiplier numeric(4,2) not null check (leader_bonus_multiplier >= 0),
  updated_at              timestamptz not null default now()
);

create table if not exists employees (
  id               uuid primary key default gen_random_uuid(),
  full_name        text not null,
  email            text,
  phone            text,
  employment_type  text not null check (employment_type in ('full_time','part_time','casual')),
  area_id          uuid not null references areas(id),
  is_leader        boolean not null default false,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists pay_periods (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  start_date  date not null,
  end_date    date not null,
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  constraint no_overlap exclude using gist (daterange(start_date, end_date, '[]') with &&)
);

create table if not exists shift_logs (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid not null references employees(id),
  pay_period_id  uuid not null references pay_periods(id),
  hours_worked   numeric(5,2) not null check (hours_worked > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (employee_id, pay_period_id)
);

create table if not exists tip_pools (
  id             uuid primary key default gen_random_uuid(),
  pay_period_id  uuid not null unique references pay_periods(id),
  total_amount   numeric(10,2) not null check (total_amount > 0),
  currency       text not null default 'AUD',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists distributions (
  id               uuid primary key default gen_random_uuid(),
  pay_period_id    uuid not null references pay_periods(id),
  employee_id      uuid not null references employees(id),
  area_share       numeric(10,4) not null,
  hours_share      numeric(10,4) not null,
  rate_multiplier  numeric(4,2) not null,
  gross_amount     numeric(10,2) not null,
  final_amount     numeric(10,2) not null,
  confirmed_at     timestamptz,
  created_at       timestamptz not null default now(),
  unique (pay_period_id, employee_id)
);

create table if not exists audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid not null references profiles(id),
  action      text not null check (action in ('create','update','delete')),
  table_name  text not null,
  record_id   uuid not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- ENABLE RLS
-- ============================================================

alter table profiles      enable row level security;
alter table areas         enable row level security;
alter table rate_config   enable row level security;
alter table employees     enable row level security;
alter table pay_periods   enable row level security;
alter table shift_logs    enable row level security;
alter table tip_pools     enable row level security;
alter table distributions enable row level security;
alter table audit_logs    enable row level security;

-- ============================================================
-- HELPER FUNCTION
-- ============================================================

create or replace function current_user_role()
returns text language sql stable security definer as $$
  select role from profiles where id = auth.uid()
$$;

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- Drop existing policies to avoid conflicts
drop policy if exists "profiles_select"       on profiles;
drop policy if exists "profiles_select_admin" on profiles;
drop policy if exists "areas_select"          on areas;
drop policy if exists "areas_write"           on areas;
drop policy if exists "rate_config_select"    on rate_config;
drop policy if exists "rate_config_write"     on rate_config;
drop policy if exists "employees_select"      on employees;
drop policy if exists "employees_write"       on employees;
drop policy if exists "pay_periods_select"    on pay_periods;
drop policy if exists "pay_periods_write"     on pay_periods;
drop policy if exists "shift_logs_select"     on shift_logs;
drop policy if exists "shift_logs_write"      on shift_logs;
drop policy if exists "tip_pools_select"      on tip_pools;
drop policy if exists "tip_pools_write"       on tip_pools;
drop policy if exists "distributions_select"  on distributions;
drop policy if exists "audit_logs_select"     on audit_logs;
drop policy if exists "audit_logs_insert"     on audit_logs;

-- profiles: own row only (no circular dependency)
create policy "profiles_select" on profiles
  for select using (id = auth.uid());

-- areas
create policy "areas_select" on areas
  for select using (auth.uid() is not null);
create policy "areas_write" on areas
  for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- rate_config
create policy "rate_config_select" on rate_config
  for select using (auth.uid() is not null);
create policy "rate_config_write" on rate_config
  for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- employees
create policy "employees_select" on employees
  for select using (auth.uid() is not null);
create policy "employees_write" on employees
  for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- pay_periods
create policy "pay_periods_select" on pay_periods
  for select using (auth.uid() is not null);
create policy "pay_periods_write" on pay_periods
  for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- shift_logs
create policy "shift_logs_select" on shift_logs
  for select using (auth.uid() is not null);
create policy "shift_logs_write" on shift_logs
  for all using (current_user_role() in ('admin','manager'))
  with check (current_user_role() in ('admin','manager'));

-- tip_pools
create policy "tip_pools_select" on tip_pools
  for select using (auth.uid() is not null);
create policy "tip_pools_write" on tip_pools
  for all using (current_user_role() in ('admin','manager'))
  with check (current_user_role() in ('admin','manager'));

-- distributions: read only, no direct writes
create policy "distributions_select" on distributions
  for select using (auth.uid() is not null);

-- audit_logs
create policy "audit_logs_select" on audit_logs
  for select using (current_user_role() = 'admin');
create policy "audit_logs_insert" on audit_logs
  for insert with check (auth.uid() is not null);

-- ============================================================
-- AUDIT TRIGGER
-- ============================================================

drop trigger if exists employees_audit    on employees;
drop trigger if exists areas_audit        on areas;
drop trigger if exists rate_config_audit  on rate_config;
drop trigger if exists pay_periods_audit  on pay_periods;
drop trigger if exists shift_logs_audit   on shift_logs;
drop trigger if exists tip_pools_audit    on tip_pools;
drop trigger if exists distributions_audit on distributions;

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

create trigger employees_audit
  after insert or update or delete on employees
  for each row execute function audit_trigger_fn();

create trigger areas_audit
  after insert or update or delete on areas
  for each row execute function audit_trigger_fn();

create trigger rate_config_audit
  after insert or update or delete on rate_config
  for each row execute function audit_trigger_fn();

create trigger pay_periods_audit
  after insert or update or delete on pay_periods
  for each row execute function audit_trigger_fn();

create trigger shift_logs_audit
  after insert or update or delete on shift_logs
  for each row execute function audit_trigger_fn();

create trigger tip_pools_audit
  after insert or update or delete on tip_pools
  for each row execute function audit_trigger_fn();

create trigger distributions_audit
  after insert or update or delete on distributions
  for each row execute function audit_trigger_fn();

-- ============================================================
-- SEED: rate_config defaults
-- ============================================================

insert into rate_config (employment_type, base_multiplier, leader_bonus_multiplier)
select e.employment_type, e.base_multiplier, e.leader_bonus_multiplier
from (values
  ('full_time', 1.0, 0.2),
  ('part_time', 0.8, 0.2),
  ('casual',    0.6, 0.1)
) as e(employment_type, base_multiplier, leader_bonus_multiplier)
where not exists (
  select 1 from rate_config rc where rc.employment_type = e.employment_type
);
