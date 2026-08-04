-- Enable required extensions
create extension if not exists btree_gist;

-- profiles (extends auth.users)
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin', 'manager')),
  full_name   text,
  created_at  timestamptz not null default now()
);

-- areas
create table areas (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  percentage  numeric(5,2) not null check (percentage > 0 and percentage <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- rate_config
create table rate_config (
  id                      uuid primary key default gen_random_uuid(),
  employment_type         text not null unique check (employment_type in ('full_time','part_time','casual')),
  base_multiplier         numeric(4,2) not null check (base_multiplier > 0),
  leader_bonus_multiplier numeric(4,2) not null check (leader_bonus_multiplier >= 0),
  updated_at              timestamptz not null default now()
);

-- employees
create table employees (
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

-- pay_periods (requires btree_gist for the GIST exclusion constraint)
create table pay_periods (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  start_date  date not null,
  end_date    date not null,
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  constraint no_overlap exclude using gist (daterange(start_date, end_date, '[]') with &&)
);

-- shift_logs
create table shift_logs (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid not null references employees(id),
  pay_period_id  uuid not null references pay_periods(id),
  hours_worked   numeric(5,2) not null check (hours_worked > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (employee_id, pay_period_id)
);

-- tip_pools
create table tip_pools (
  id             uuid primary key default gen_random_uuid(),
  pay_period_id  uuid not null unique references pay_periods(id),
  total_amount   numeric(10,2) not null check (total_amount > 0),
  currency       text not null default 'AUD',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- distributions
create table distributions (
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

-- audit_logs
create table audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid not null references profiles(id),
  action      text not null check (action in ('create','update','delete')),
  table_name  text not null,
  record_id   uuid not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);

-- Enable RLS on all tables
alter table profiles      enable row level security;
alter table areas         enable row level security;
alter table rate_config   enable row level security;
alter table employees     enable row level security;
alter table pay_periods   enable row level security;
alter table shift_logs    enable row level security;
alter table tip_pools     enable row level security;
alter table distributions enable row level security;
alter table audit_logs    enable row level security;
