-- =============================================================================
-- Seed Data for Tips Management System
-- =============================================================================
-- NOTE: profiles references auth.users via FK. Before running this seed,
-- the corresponding auth.users rows must exist. In a local Supabase dev
-- environment you can create them via the Supabase dashboard or the auth
-- admin API. The UUIDs below must match the auth.users IDs exactly.
--
-- Quick local setup (run in Supabase SQL editor or via supabase db reset):
--   The auth.users inserts below use the internal auth schema directly and
--   are suitable for `supabase db seed` / `supabase db reset` workflows.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Auth users (local dev only — do NOT run against production)
-- -----------------------------------------------------------------------------
insert into auth.users (
  id,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at,
  raw_app_meta_data,
  raw_user_meta_data,
  aud,
  role
) values
  (
    '00000000-0000-0000-0000-000000000001',
    'admin@venue.com.au',
    crypt('Password123!', gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    'authenticated',
    'authenticated'
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    'manager@venue.com.au',
    crypt('Password123!', gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    'authenticated',
    'authenticated'
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 1. Profiles
-- -----------------------------------------------------------------------------
insert into profiles (id, role, full_name) values
  ('00000000-0000-0000-0000-000000000001', 'admin',   'Sarah Mitchell'),
  ('00000000-0000-0000-0000-000000000002', 'manager', 'James Nguyen')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 1b. Restaurant (default venue that owns all seeded data)
-- -----------------------------------------------------------------------------
insert into restaurants (id, name) values
  ('00000000-0000-0000-0000-0000000000aa', 'Restaurant 1')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Areas  (must sum to 100%)
-- -----------------------------------------------------------------------------
insert into areas (id, restaurant_id, name, percentage) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', 'Floor', 60.00),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', 'Bar',   40.00)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Rate Config
-- -----------------------------------------------------------------------------
insert into rate_config (id, restaurant_id, employment_type, base_multiplier, leader_bonus_multiplier) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', 'full_time',  1.00, 0.25),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', 'part_time',  0.85, 0.20),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000aa', 'casual',     0.75, 0.15)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 4. Employees  (mix of types, areas, one leader)
-- -----------------------------------------------------------------------------
insert into employees (id, restaurant_id, full_name, email, phone, employment_type, area_id, is_leader, is_active) values
  (
    '30000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-0000000000aa',
    'Chloe Andersen',
    'chloe.andersen@venue.com.au',
    '0412 345 678',
    'full_time',
    '10000000-0000-0000-0000-000000000001',  -- Floor
    true,   -- team leader
    true
  ),
  (
    '30000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-0000000000aa',
    'Liam Patel',
    'liam.patel@venue.com.au',
    '0423 456 789',
    'part_time',
    '10000000-0000-0000-0000-000000000001',  -- Floor
    false,
    true
  ),
  (
    '30000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-0000000000aa',
    'Mia Kowalski',
    'mia.kowalski@venue.com.au',
    '0434 567 890',
    'casual',
    '10000000-0000-0000-0000-000000000002',  -- Bar
    false,
    true
  ),
  (
    '30000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-0000000000aa',
    'Noah Thompson',
    'noah.thompson@venue.com.au',
    '0445 678 901',
    'full_time',
    '10000000-0000-0000-0000-000000000002',  -- Bar
    false,
    true
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 5. Pay Period  (open, current fortnight)
-- -----------------------------------------------------------------------------
insert into pay_periods (id, restaurant_id, label, start_date, end_date, status) values
  (
    '40000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-0000000000aa',
    'Fortnight 1 — July 2025',
    '2025-07-01',
    '2025-07-14',
    'open'
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 6. Shift Logs  (one entry per employee for the pay period)
-- -----------------------------------------------------------------------------
insert into shift_logs (id, employee_id, pay_period_id, hours_worked) values
  (
    '50000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001',  -- Chloe (Floor, full_time, leader)
    '40000000-0000-0000-0000-000000000001',
    38.00
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    '30000000-0000-0000-0000-000000000002',  -- Liam (Floor, part_time)
    '40000000-0000-0000-0000-000000000001',
    24.50
  ),
  (
    '50000000-0000-0000-0000-000000000003',
    '30000000-0000-0000-0000-000000000003',  -- Mia (Bar, casual)
    '40000000-0000-0000-0000-000000000001',
    18.00
  ),
  (
    '50000000-0000-0000-0000-000000000004',
    '30000000-0000-0000-0000-000000000004',  -- Noah (Bar, full_time)
    '40000000-0000-0000-0000-000000000001',
    38.00
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 7. Tip Pool
-- -----------------------------------------------------------------------------
insert into tip_pools (id, pay_period_id, total_amount, currency, notes) values
  (
    '60000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000001',
    1250.00,
    'AUD',
    'Cash and card tips collected for Fortnight 1 July 2025'
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 8. Sample Distributions
-- Calculated using the two-stage formula (see src/lib/distributionEngine.ts).
-- Area percentage allocates the pool BETWEEN areas; it is not a per-employee
-- weight. Folding it into weighted_score makes it cancel out whenever two
-- areas share the same percentage.
--
--   Stage 1 — allocate the $1250 pool between areas (60 / 40):
--     Floor (60%) = 1250 × 60/100 = 750.00
--     Bar   (40%) = 1250 × 40/100 = 500.00
--
--   Stage 2 — within each area, weighted_score = hours_worked × rate_multiplier
--     rate_multiplier = base_multiplier + (is_leader ? leader_bonus_multiplier : 0)
--
--   Floor, weight total = 47.5000 + 20.8250 = 68.3250
--     Chloe : 38.00 × 1.25 = 47.5000 → (47.5000 / 68.3250) × 750 = 521.41
--     Liam  : 24.50 × 0.85 = 20.8250 → (20.8250 / 68.3250) × 750 = 228.59
--                                                           area sum = 750.00  ✓
--
--   Bar, weight total = 13.5000 + 38.0000 = 51.5000
--     Mia   : 18.00 × 0.75 = 13.5000 → (13.5000 / 51.5000) × 500 = 131.07
--     Noah  : 38.00 × 1.00 = 38.0000 → (38.0000 / 51.5000) × 500 = 368.93
--                                                           area sum = 500.00  ✓
--
--   Pool sum = 1250.00  ✓
-- -----------------------------------------------------------------------------
insert into distributions (
  id,
  pay_period_id,
  employee_id,
  area_share,
  hours_share,
  rate_multiplier,
  gross_amount,
  final_amount,
  confirmed_at
) values
  (
    '70000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001',  -- Chloe
    60.0000,
    38.0000,
    1.25,
    521.41,
    521.41,
    null  -- not yet confirmed (pay period still open)
  ),
  (
    '70000000-0000-0000-0000-000000000002',
    '40000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000002',  -- Liam
    60.0000,
    24.5000,
    0.85,
    228.59,
    228.59,
    null
  ),
  (
    '70000000-0000-0000-0000-000000000003',
    '40000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000003',  -- Mia
    40.0000,
    18.0000,
    0.75,
    131.07,
    131.07,
    null
  ),
  (
    '70000000-0000-0000-0000-000000000004',
    '40000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000004',  -- Noah
    40.0000,
    38.0000,
    1.00,
    368.93,
    368.93,
    null
  )
on conflict (id) do nothing;
