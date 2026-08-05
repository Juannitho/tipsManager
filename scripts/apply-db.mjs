import { createClient } from '@supabase/supabase-js'

const env = process.env

// Demo seed data (hosted-safe: no auth.users inserts, idempotent upserts).
// Every insert keys on the primary key (or the composite unique for
// rate_config), so existing rows are preserved, never duplicated.
const SEED = [
  {
    table: 'restaurants',
    onConflict: 'id',
    rows: [{ id: '00000000-0000-0000-0000-0000000000aa', name: 'Restaurant 1' }],
  },
  {
    table: 'areas',
    onConflict: 'id',
    rows: [
      { id: '10000000-0000-0000-0000-000000000001', restaurant_id: '00000000-0000-0000-0000-0000000000aa', name: 'Floor', percentage: 60.0 },
      { id: '10000000-0000-0000-0000-000000000002', restaurant_id: '00000000-0000-0000-0000-0000000000aa', name: 'Bar', percentage: 40.0 },
    ],
  },
  {
    table: 'rate_config',
    onConflict: 'restaurant_id,employment_type',
    rows: [
      { id: '20000000-0000-0000-0000-000000000001', restaurant_id: '00000000-0000-0000-0000-0000000000aa', employment_type: 'full_time', base_multiplier: 1.0, leader_bonus_multiplier: 0.25 },
      { id: '20000000-0000-0000-0000-000000000002', restaurant_id: '00000000-0000-0000-0000-0000000000aa', employment_type: 'part_time', base_multiplier: 0.85, leader_bonus_multiplier: 0.2 },
      { id: '20000000-0000-0000-0000-000000000003', restaurant_id: '00000000-0000-0000-0000-0000000000aa', employment_type: 'casual', base_multiplier: 0.75, leader_bonus_multiplier: 0.15 },
    ],
  },
  {
    table: 'employees',
    onConflict: 'id',
    rows: [
      { id: '30000000-0000-0000-0000-000000000001', restaurant_id: '00000000-0000-0000-0000-0000000000aa', full_name: 'Chloe Andersen', email: 'chloe.andersen@venue.com.au', phone: '0412 345 678', employment_type: 'full_time', area_id: '10000000-0000-0000-0000-000000000001', is_leader: true, is_active: true },
      { id: '30000000-0000-0000-0000-000000000002', restaurant_id: '00000000-0000-0000-0000-0000000000aa', full_name: 'Liam Patel', email: 'liam.patel@venue.com.au', phone: '0423 456 789', employment_type: 'part_time', area_id: '10000000-0000-0000-0000-000000000001', is_leader: false, is_active: true },
      { id: '30000000-0000-0000-0000-000000000003', restaurant_id: '00000000-0000-0000-0000-0000000000aa', full_name: 'Mia Kowalski', email: 'mia.kowalski@venue.com.au', phone: '0434 567 890', employment_type: 'casual', area_id: '10000000-0000-0000-0000-000000000002', is_leader: false, is_active: true },
      { id: '30000000-0000-0000-0000-000000000004', restaurant_id: '00000000-0000-0000-0000-0000000000aa', full_name: 'Noah Thompson', email: 'noah.thompson@venue.com.au', phone: '0445 678 901', employment_type: 'full_time', area_id: '10000000-0000-0000-0000-000000000002', is_leader: false, is_active: true },
    ],
  },
  {
    table: 'pay_periods',
    onConflict: 'id',
    rows: [
      { id: '40000000-0000-0000-0000-000000000001', restaurant_id: '00000000-0000-0000-0000-0000000000aa', label: 'Fortnight 1 — July 2025', start_date: '2025-07-01', end_date: '2025-07-14', status: 'open' },
    ],
  },
  {
    table: 'shift_logs',
    onConflict: 'id',
    rows: [
      { id: '50000000-0000-0000-0000-000000000001', employee_id: '30000000-0000-0000-0000-000000000001', pay_period_id: '40000000-0000-0000-0000-000000000001', hours_worked: 38.0 },
      { id: '50000000-0000-0000-0000-000000000002', employee_id: '30000000-0000-0000-0000-000000000002', pay_period_id: '40000000-0000-0000-0000-000000000001', hours_worked: 24.5 },
      { id: '50000000-0000-0000-0000-000000000003', employee_id: '30000000-0000-0000-0000-000000000003', pay_period_id: '40000000-0000-0000-0000-000000000001', hours_worked: 18.0 },
      { id: '50000000-0000-0000-0000-000000000004', employee_id: '30000000-0000-0000-0000-000000000004', pay_period_id: '40000000-0000-0000-0000-000000000001', hours_worked: 38.0 },
    ],
  },
  {
    table: 'tip_pools',
    onConflict: 'id',
    rows: [
      { id: '60000000-0000-0000-0000-000000000001', pay_period_id: '40000000-0000-0000-0000-000000000001', total_amount: 1250.0, currency: 'AUD', notes: 'Cash and card tips collected for Fortnight 1 July 2025' },
    ],
  },
  {
    table: 'distributions',
    onConflict: 'id',
    rows: [
      { id: '70000000-0000-0000-0000-000000000001', pay_period_id: '40000000-0000-0000-0000-000000000001', employee_id: '30000000-0000-0000-0000-000000000001', area_share: 60.0, hours_share: 38.0, rate_multiplier: 1.25, gross_amount: 578.44, final_amount: 578.44, confirmed_at: null },
      { id: '70000000-0000-0000-0000-000000000002', pay_period_id: '40000000-0000-0000-0000-000000000001', employee_id: '30000000-0000-0000-0000-000000000002', area_share: 60.0, hours_share: 24.5, rate_multiplier: 0.85, gross_amount: 253.55, final_amount: 253.55, confirmed_at: null },
      { id: '70000000-0000-0000-0000-000000000003', pay_period_id: '40000000-0000-0000-0000-000000000001', employee_id: '30000000-0000-0000-0000-000000000003', area_share: 40.0, hours_share: 18.0, rate_multiplier: 0.75, gross_amount: 109.6, final_amount: 109.6, confirmed_at: null },
      { id: '70000000-0000-0000-0000-000000000004', pay_period_id: '40000000-0000-0000-0000-000000000001', employee_id: '30000000-0000-0000-0000-000000000004', area_share: 40.0, hours_share: 38.0, rate_multiplier: 1.0, gross_amount: 308.41, final_amount: 308.41, confirmed_at: null },
    ],
  },
]

function isProductionDeploy() {
  return env.VERCEL === '1' && env.VERCEL_ENV === 'production'
}

function adminEmail() {
  return (env.SUPABASE_ADMIN_EMAIL || 'admin@venue.com.au').toLowerCase()
}

async function findUserByEmail(admin, email) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`listUsers failed: ${error.message}`)
    const found = data?.users.find((u) => u.email && u.email.toLowerCase() === email)
    if (found) return found
    if (!data || data.users.length < 200) return null
  }
  return null
}

async function ensureAdminUser(admin) {
  const email = adminEmail()
  const existing = await findUserByEmail(admin, email)
  if (existing) return existing

  const password = env.SUPABASE_ADMIN_PASSWORD
  if (!password) {
    console.warn(
      `[db-setup] No auth user exists for "${email}" and no SUPABASE_ADMIN_PASSWORD set to create one. ` +
        'Create it in Supabase → Authentication → Users, or add that env var.',
    )
    return null
  }

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`Failed to create admin user ${email}: ${error.message}`)
  console.log(`[db-setup] Created auth user ${email}`)
  return data.user
}

async function ensureAdminProfile(admin) {
  const email = adminEmail()
  const user = await ensureAdminUser(admin)
  if (!user) return

  const { error } = await admin
    .from('profiles')
    .upsert({ id: user.id, role: 'admin', full_name: user.email }, { onConflict: 'id' })
  if (error) throw new Error(`Failed to grant admin profile: ${error.message}`)
  console.log(`[db-setup] Admin role ensured for ${email} (${user.id})`)
}

async function seedDemoDataIfEmpty(admin) {
  const { data, error } = await admin.from('employees').select('id').limit(1)
  if (error) throw new Error(`Failed to check employees table: ${error.message}`)
  if (data && data.length > 0) {
    console.log('[db-setup] employees table already has data — skipping demo seed.')
    return
  }

  for (const { table, rows, onConflict } of SEED) {
    const { error: upsertError } = await admin.from(table).upsert(rows, { onConflict })
    if (upsertError) throw new Error(`Seeding ${table} failed: ${upsertError.message}`)
  }
  console.log('[db-setup] Demo seed applied.')
}

async function main() {
  const force = env.FORCE_DB_SETUP === '1'
  if (!isProductionDeploy() && !force) {
    console.log('[db-setup] Skipping (not a production Vercel deploy; set FORCE_DB_SETUP=1 to run anyway).')
    return
  }

  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRole) {
    const message =
      '[db-setup] SKIPPED: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not both set. ' +
      'The Vercel + Supabase integration provides these automatically; ' +
      'or add them in Vercel → Project → Settings → Environment Variables.'
    if (force) {
      console.error(message)
      process.exit(1)
    }
    console.warn(message)
    return
  }

  const admin = createClient(url, serviceRole, { auth: { persistSession: false } })
  console.log('[db-setup] Connected to Supabase via service role.')

  try {
    if (env.GRANT_ADMIN_ONLY === '1') {
      await ensureAdminProfile(admin)
      console.log('[db-setup] Admin grant complete.')
      return
    }
    await ensureAdminProfile(admin)
    await seedDemoDataIfEmpty(admin)
    console.log('[db-setup] Done.')
  } catch (err) {
    // Never break a deployment: the app builds fine even if DB setup fails.
    if (force) {
      console.error('[db-setup] FAILED:', err.message || err)
      process.exit(1)
    }
    console.warn('[db-setup] WARN:', err.message || err)
    console.warn(
      '[db-setup] Build continues. If tables are missing, apply migrations once: supabase db push --linked',
    )
  }
}

main().catch((err) => {
  console.error('[db-setup] FAILED:', err.message || err)
  process.exit(1)
})
