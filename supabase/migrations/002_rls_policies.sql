-- RLS Policies for Tips Management System
-- Note: RLS was enabled on all tables in 001_initial_schema.sql
-- This migration adds all row-level security policies.

-- Helper function: returns the role of the currently authenticated user
create or replace function current_user_role()
returns text language sql stable security definer as $$
  select role from profiles where id = auth.uid()
$$;

-- ============================================================
-- profiles
-- Users can read their own profile; admins can read all
-- Uses auth.uid() directly to avoid circular dependency with current_user_role()
-- ============================================================
create policy "profiles_select" on profiles
  for select
  using (id = auth.uid());

-- Admins can also read all profiles (separate policy, evaluated after own-row check)
create policy "profiles_select_admin" on profiles
  for select
  using (
    exists (
      select 1 from profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- ============================================================
-- areas
-- All authenticated users can read; only admins can write
-- ============================================================
create policy "areas_select" on areas
  for select
  using (auth.uid() is not null);

create policy "areas_write" on areas
  for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- ============================================================
-- rate_config
-- All authenticated users can read; only admins can write
-- ============================================================
create policy "rate_config_select" on rate_config
  for select
  using (auth.uid() is not null);

create policy "rate_config_write" on rate_config
  for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- ============================================================
-- employees
-- All authenticated users can read; only admins can write
-- ============================================================
create policy "employees_select" on employees
  for select
  using (auth.uid() is not null);

create policy "employees_write" on employees
  for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- ============================================================
-- pay_periods
-- All authenticated users can read; only admins can write
-- ============================================================
create policy "pay_periods_select" on pay_periods
  for select
  using (auth.uid() is not null);

create policy "pay_periods_write" on pay_periods
  for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- ============================================================
-- shift_logs
-- All authenticated users can read; admins and managers can write
-- ============================================================
create policy "shift_logs_select" on shift_logs
  for select
  using (auth.uid() is not null);

create policy "shift_logs_write" on shift_logs
  for all
  using (current_user_role() in ('admin', 'manager'))
  with check (current_user_role() in ('admin', 'manager'));

-- ============================================================
-- tip_pools
-- All authenticated users can read; admins and managers can write
-- ============================================================
create policy "tip_pools_select" on tip_pools
  for select
  using (auth.uid() is not null);

create policy "tip_pools_write" on tip_pools
  for all
  using (current_user_role() in ('admin', 'manager'))
  with check (current_user_role() in ('admin', 'manager'));

-- ============================================================
-- distributions
-- All authenticated users can read; no direct client writes
-- (writes are performed exclusively via the Edge Function)
-- ============================================================
create policy "distributions_select" on distributions
  for select
  using (auth.uid() is not null);

-- ============================================================
-- audit_logs
-- Admins can read; all authenticated users can insert (trigger-driven)
-- No updates or deletes permitted
-- ============================================================
create policy "audit_logs_select" on audit_logs
  for select
  using (current_user_role() = 'admin');

create policy "audit_logs_insert" on audit_logs
  for insert
  with check (auth.uid() is not null);
