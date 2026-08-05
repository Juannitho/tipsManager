import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Client } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const env = process.env

// Migrations are applied in order. 001/002 are intentionally excluded: their
// `create table` / `create policy` statements are NOT idempotent, and the
// combined 000_combined_setup.sql already contains that schema + policies.
// The remaining files all use `if not exists` / `drop ... if exists` /
// `create or replace`, so re-running them on every deploy is safe.
const MIGRATIONS = [
  '000_combined_setup.sql',
  '003_audit_triggers.sql',
  '004_fix_audit_action_values.sql',
  '005_confirm_distribution_rpc.sql',
  '006_delete_pay_period_rpc.sql',
  '007_restaurants.sql',
  '008_auto_profile_trigger.sql',
]

function isProductionDeploy() {
  return env.VERCEL === '1' && env.VERCEL_ENV === 'production'
}

async function applyMigrations(client) {
  for (const file of MIGRATIONS) {
    const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', file), 'utf8')
    console.log(`[db-setup] Applying migration ${file} …`)
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw new Error(`Migration ${file} failed: ${err.message}`)
    }
  }
}

async function ensureAdminUser(client) {
  const email = (env.SUPABASE_ADMIN_EMAIL || 'admin@venue.com.au').toLowerCase()
  const { rows } = await client.query('select 1 from auth.users where lower(email) = lower($1)', [email])
  if (rows.length > 0) return

  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY
  const password = env.SUPABASE_ADMIN_PASSWORD
  if (!serviceRole || !password) {
    console.warn(
      `[db-setup] No auth user exists for ${email} and no ` +
        'SUPABASE_SERVICE_ROLE_KEY/SUPABASE_ADMIN_PASSWORD set to create one. ' +
        'Create it in Supabase → Authentication → Users, or add those env vars.',
    )
    return
  }

  const url = env.VITE_SUPABASE_URL
  const { createClient } = await import('@supabase/supabase-js')
  const admin = createClient(url, serviceRole, { auth: { persistSession: false } })
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`Failed to create admin user ${email}: ${error.message}`)
  console.log(`[db-setup] Created auth user ${email}`)
}

async function ensureAdminProfile(client) {
  const email = (env.SUPABASE_ADMIN_EMAIL || 'admin@venue.com.au').toLowerCase()
  const { rows } = await client.query(
    `insert into profiles (id, role, full_name)
     select id, 'admin', coalesce(raw_user_meta_data->>'full_name', email)
     from auth.users
     where lower(email) = lower($1)
     on conflict (id) do update set role = 'admin'
     returning id, role`,
    [email],
  )
  if (rows.length === 0) {
    console.warn(
      `[db-setup] No auth user found for "${email}" — could not assign an admin profile. ` +
        'Create the user in Supabase → Authentication → Users first.',
    )
  } else {
    console.log(`[db-setup] Admin role ensured for ${email} (${rows[0].id})`)
  }
}

async function seedDemoDataIfEmpty(client) {
  const { rows } = await client.query('select 1 from employees limit 1')
  if (rows.length > 0) {
    console.log('[db-setup] employees table already has data — skipping demo seed.')
    return
  }
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'seed-hosted.sql'), 'utf8')
  await client.query('BEGIN')
  try {
    await client.query(sql)
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw new Error(`Demo seed failed: ${err.message}`)
  }
  console.log('[db-setup] Demo seed applied.')
}

async function main() {
  const force = env.FORCE_DB_SETUP === '1'
  if (!isProductionDeploy() && !force) {
    console.log('[db-setup] Skipping (not a production Vercel deploy; set FORCE_DB_SETUP=1 to run anyway).')
    return
  }

  const dbUrl = env.SUPABASE_DB_URL || env.DATABASE_URL
  if (!dbUrl) {
    console.error(
      '[db-setup] FAILED: SUPABASE_DB_URL is not set. Add your hosted Supabase connection string ' +
        '(Project Settings → Database → Connection string) as an env var on Vercel.',
    )
    process.exit(1)
  }

  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } })
  await client.connect()
  console.log('[db-setup] Connected to hosted database.')

  try {
    if (env.GRANT_ADMIN_ONLY === '1') {
      await ensureAdminUser(client)
      await ensureAdminProfile(client)
      console.log('[db-setup] Admin grant complete.')
      return
    }
    await applyMigrations(client)
    await ensureAdminUser(client)
    await ensureAdminProfile(client)
    await seedDemoDataIfEmpty(client)
    console.log('[db-setup] Done.')
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error('[db-setup] FAILED:', err.message || err)
  process.exit(1)
})
