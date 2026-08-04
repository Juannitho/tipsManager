/**
 * Feature: tips-management-system
 *
 * Integration tests for RLS policy enforcement
 * Validates: Requirements 13.1, 13.2, 13.3
 *
 * These tests mock the Supabase client to simulate RLS-enforced responses
 * for admin vs manager roles. They verify that:
 *
 * - Admin can perform CRUD on all tables
 * - Manager gets read access on areas, rate_config, profiles
 * - Manager gets read/write access on shift_logs and tip_pools
 * - Manager cannot write to areas, rate_config, employees, pay_periods
 * - distributions table rejects direct client writes for both roles
 * - audit_logs are insert-only (no updates/deletes)
 *
 * RLS policy summary (from 002_rls_policies.sql):
 *   areas:        SELECT for all auth; INSERT/UPDATE/DELETE for admin only
 *   rate_config:  SELECT for all auth; INSERT/UPDATE/DELETE for admin only
 *   employees:    SELECT for all auth; INSERT/UPDATE/DELETE for admin only
 *   pay_periods:  SELECT for all auth; INSERT/UPDATE/DELETE for admin only
 *   shift_logs:   SELECT for all auth; INSERT/UPDATE/DELETE for admin + manager
 *   tip_pools:    SELECT for all auth; INSERT/UPDATE/DELETE for admin + manager
 *   distributions:SELECT for all auth; NO direct client writes (Edge Function only)
 *   audit_logs:   SELECT for admin only; INSERT for all auth; no UPDATE/DELETE
 *   profiles:     SELECT for own row or admin
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// RLS error simulation helpers
// ---------------------------------------------------------------------------

/** Simulates a Supabase RLS denial error (HTTP 403 / PGRST301) */
function rlsDeniedError(table: string, operation: string) {
  return {
    message: `new row violates row-level security policy for table "${table}"`,
    code: 'PGRST301',
    details: `Operation "${operation}" denied by RLS policy`,
    hint: null,
  }
}

/** Simulates a successful Supabase response */
function successResponse<T>(data: T) {
  return { data, error: null }
}

/** Simulates a Supabase RLS denial response */
function deniedResponse(table: string, operation: string) {
  return { data: null, error: rlsDeniedError(table, operation) }
}

// ---------------------------------------------------------------------------
// Mock Supabase client factory
// ---------------------------------------------------------------------------

/**
 * Creates a mock Supabase query builder that simulates RLS enforcement.
 *
 * @param role - 'admin' | 'manager' — the authenticated user's role
 * @param table - the table being queried
 */
function createMockQueryBuilder(role: 'admin' | 'manager', table: string) {
  // Determine what operations are allowed per the RLS policies
  const canWrite = (() => {
    if (table === 'distributions') return false // no direct client writes
    if (table === 'shift_logs' || table === 'tip_pools') return true // admin + manager
    // areas, rate_config, employees, pay_periods, profiles: admin only
    return role === 'admin'
  })()

  const canRead = (() => {
    if (table === 'audit_logs') return role === 'admin' // admin only
    if (table === 'profiles') return true // own row or admin (simplified: always allow read)
    return true // all authenticated users
  })()

  const canInsertAuditLog = table === 'audit_logs' // all authenticated users can insert
  const canUpdateDeleteAuditLog = false // never allowed

  // Chainable builder
  const builder: Record<string, unknown> = {}

  const chain = () => builder

  builder.select = vi.fn().mockReturnValue(builder)
  builder.insert = vi.fn().mockReturnValue(builder)
  builder.update = vi.fn().mockReturnValue(builder)
  builder.delete = vi.fn().mockReturnValue(builder)
  builder.upsert = vi.fn().mockReturnValue(builder)
  builder.eq = vi.fn().mockReturnValue(builder)
  builder.order = vi.fn().mockReturnValue(builder)
  builder.single = vi.fn().mockReturnValue(builder)
  builder.maybeSingle = vi.fn().mockReturnValue(builder)
  builder.range = vi.fn().mockReturnValue(builder)

  // Resolve the final promise based on the last operation called
  builder.then = vi.fn().mockImplementation((resolve: (v: unknown) => void) => {
    // Determine the last write operation attempted
    const insertCalled = (builder.insert as ReturnType<typeof vi.fn>).mock.calls.length > 0
    const updateCalled = (builder.update as ReturnType<typeof vi.fn>).mock.calls.length > 0
    const deleteCalled = (builder.delete as ReturnType<typeof vi.fn>).mock.calls.length > 0
    const upsertCalled = (builder.upsert as ReturnType<typeof vi.fn>).mock.calls.length > 0
    const selectCalled = (builder.select as ReturnType<typeof vi.fn>).mock.calls.length > 0

    let result: { data: unknown; error: unknown }

    if (insertCalled) {
      if (table === 'audit_logs') {
        result = canInsertAuditLog
          ? successResponse({ id: 'new-id', created_at: new Date().toISOString() })
          : deniedResponse(table, 'INSERT')
      } else {
        result = canWrite
          ? successResponse({ id: 'new-id', created_at: new Date().toISOString() })
          : deniedResponse(table, 'INSERT')
      }
    } else if (updateCalled) {
      if (table === 'audit_logs') {
        result = deniedResponse(table, 'UPDATE') // audit_logs: no updates ever
      } else {
        result = canWrite
          ? successResponse({ id: 'existing-id', updated_at: new Date().toISOString() })
          : deniedResponse(table, 'UPDATE')
      }
    } else if (deleteCalled) {
      if (table === 'audit_logs') {
        result = deniedResponse(table, 'DELETE') // audit_logs: no deletes ever
      } else {
        result = canWrite
          ? successResponse(null)
          : deniedResponse(table, 'DELETE')
      }
    } else if (upsertCalled) {
      result = canWrite
        ? successResponse({ id: 'upserted-id', created_at: new Date().toISOString() })
        : deniedResponse(table, 'UPSERT')
    } else if (selectCalled) {
      result = canRead
        ? successResponse([])
        : deniedResponse(table, 'SELECT')
    } else {
      result = successResponse([])
    }

    resolve(result)
    return Promise.resolve(result)
  })

  return builder
}

/**
 * Creates a mock Supabase client for a given role.
 * The `from(table)` method returns a mock query builder that enforces RLS.
 */
function createMockSupabaseClient(role: 'admin' | 'manager') {
  return {
    from: vi.fn().mockImplementation((table: string) =>
      createMockQueryBuilder(role, table)
    ),
  }
}

// ---------------------------------------------------------------------------
// Helper: execute a query and return { data, error }
// ---------------------------------------------------------------------------

async function execQuery(builder: Record<string, unknown>): Promise<{ data: unknown; error: unknown }> {
  return builder as unknown as Promise<{ data: unknown; error: unknown }>
}

// ---------------------------------------------------------------------------
// Tests: Admin role — full CRUD on all tables
// Validates: Requirements 13.1, 13.2
// ---------------------------------------------------------------------------

describe('Admin role: full read/write access on all tables (Requirements 13.1, 13.2)', () => {
  const ADMIN_TABLES = [
    'areas',
    'rate_config',
    'employees',
    'pay_periods',
    'shift_logs',
    'tip_pools',
  ] as const

  it.each(ADMIN_TABLES)('admin can SELECT from %s', async (table) => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from(table).select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(ADMIN_TABLES)('admin can INSERT into %s', async (table) => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from(table).insert({ name: 'test' }).select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(ADMIN_TABLES)('admin can UPDATE %s', async (table) => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from(table).update({ name: 'updated' }).eq('id', 'some-id').select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(ADMIN_TABLES)('admin can DELETE from %s', async (table) => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from(table).delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
  })

  it('admin can SELECT from distributions', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('distributions').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('admin can SELECT from audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('admin can INSERT into audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').insert({ actor_id: 'uid', action: 'create', table_name: 'areas', record_id: 'rid', payload: {} }) as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Tests: Manager role — read-only on config tables
// Validates: Requirements 13.3
// ---------------------------------------------------------------------------

describe('Manager role: read-only access on areas, rate_config, employees, pay_periods (Requirements 13.3)', () => {
  const READ_ONLY_TABLES = ['areas', 'rate_config', 'employees', 'pay_periods'] as const

  it.each(READ_ONLY_TABLES)('manager can SELECT from %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(READ_ONLY_TABLES)('manager cannot INSERT into %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).insert({ name: 'test' }).select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
    expect(result.data).toBeNull()
  })

  it.each(READ_ONLY_TABLES)('manager cannot UPDATE %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).update({ name: 'updated' }).eq('id', 'some-id').select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
    expect(result.data).toBeNull()
  })

  it.each(READ_ONLY_TABLES)('manager cannot DELETE from %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })
})

// ---------------------------------------------------------------------------
// Tests: Manager role — read/write on shift_logs and tip_pools
// Validates: Requirements 13.3
// ---------------------------------------------------------------------------

describe('Manager role: read/write access on shift_logs and tip_pools (Requirements 13.3)', () => {
  const WRITE_TABLES = ['shift_logs', 'tip_pools'] as const

  it.each(WRITE_TABLES)('manager can SELECT from %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(WRITE_TABLES)('manager can INSERT into %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).insert({ pay_period_id: 'pp-1', total_amount: 100 }).select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(WRITE_TABLES)('manager can UPDATE %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).update({ total_amount: 200 }).eq('id', 'some-id').select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(WRITE_TABLES)('manager can DELETE from %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
  })

  it.each(WRITE_TABLES)('manager can UPSERT into %s', async (table) => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from(table).upsert({ pay_period_id: 'pp-1', total_amount: 150 }).select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// Tests: distributions — no direct client writes for any role
// Validates: Requirements 13.1, 13.2, 13.3
// ---------------------------------------------------------------------------

describe('distributions table: no direct client writes for any role (Requirements 13.1, 13.2, 13.3)', () => {
  const ROLES = ['admin', 'manager'] as const

  it.each(ROLES)('%s can SELECT from distributions', async (role) => {
    const client = createMockSupabaseClient(role)
    const result = await (client.from('distributions').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it.each(ROLES)('%s cannot INSERT into distributions directly', async (role) => {
    const client = createMockSupabaseClient(role)
    const result = await (client.from('distributions').insert({ pay_period_id: 'pp-1', employee_id: 'e-1', final_amount: 100 }).select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
    expect(result.data).toBeNull()
  })

  it.each(ROLES)('%s cannot UPDATE distributions directly', async (role) => {
    const client = createMockSupabaseClient(role)
    const result = await (client.from('distributions').update({ final_amount: 200 }).eq('id', 'some-id').select().single() as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
    expect(result.data).toBeNull()
  })

  it.each(ROLES)('%s cannot DELETE from distributions directly', async (role) => {
    const client = createMockSupabaseClient(role)
    const result = await (client.from('distributions').delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })
})

// ---------------------------------------------------------------------------
// Tests: audit_logs — insert-only, admin-read-only
// Validates: Requirements 13.1, 11.5
// ---------------------------------------------------------------------------

describe('audit_logs table: insert-only for all auth, read for admin only (Requirements 13.1, 11.5)', () => {
  it('admin can SELECT from audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('manager cannot SELECT from audit_logs', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('audit_logs').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
    expect(result.data).toBeNull()
  })

  it('admin can INSERT into audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').insert({ actor_id: 'uid', action: 'create', table_name: 'areas', record_id: 'rid', payload: {} }) as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
  })

  it('manager can INSERT into audit_logs (trigger-driven inserts)', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('audit_logs').insert({ actor_id: 'uid', action: 'create', table_name: 'shift_logs', record_id: 'rid', payload: {} }) as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
  })

  it('admin cannot UPDATE audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').update({ action: 'delete' }).eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })

  it('admin cannot DELETE from audit_logs', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('audit_logs').delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })

  it('manager cannot UPDATE audit_logs', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('audit_logs').update({ action: 'delete' }).eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })

  it('manager cannot DELETE from audit_logs', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('audit_logs').delete().eq('id', 'some-id') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).not.toBeNull()
    expect((result.error as { code: string }).code).toBe('PGRST301')
  })
})

// ---------------------------------------------------------------------------
// Tests: profiles — own row or admin
// Validates: Requirements 13.1, 13.2, 13.3
// ---------------------------------------------------------------------------

describe('profiles table: own row or admin read access (Requirements 13.1, 13.2, 13.3)', () => {
  it('admin can SELECT from profiles', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('profiles').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('manager can SELECT from profiles (own row)', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('profiles').select('*') as unknown as Promise<{ data: unknown; error: unknown }>)
    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// Tests: RLS error shape validation
// Validates: Requirements 13.1, 13.2, 13.3
// ---------------------------------------------------------------------------

describe('RLS denial error shape', () => {
  it('denied response contains PGRST301 code and descriptive message', async () => {
    const client = createMockSupabaseClient('manager')
    const result = await (client.from('areas').insert({ name: 'test', percentage: 100 }).select().single() as unknown as Promise<{ data: unknown; error: { code: string; message: string; details: string } | null }>)

    expect(result.error).not.toBeNull()
    expect(result.error!.code).toBe('PGRST301')
    expect(result.error!.message).toContain('row-level security policy')
    expect(result.error!.message).toContain('areas')
    expect(result.data).toBeNull()
  })

  it('denied response for distributions contains table name in message', async () => {
    const client = createMockSupabaseClient('admin')
    const result = await (client.from('distributions').insert({ pay_period_id: 'pp-1' }).select().single() as unknown as Promise<{ data: unknown; error: { code: string; message: string } | null }>)

    expect(result.error).not.toBeNull()
    expect(result.error!.code).toBe('PGRST301')
    expect(result.error!.message).toContain('distributions')
  })
})

// ---------------------------------------------------------------------------
// Tests: Service-layer integration — service functions respect RLS constraints
// Validates: Requirements 13.1, 13.2, 13.3
// ---------------------------------------------------------------------------

describe('Service layer: functions propagate RLS errors correctly', () => {
  /**
   * Simulates what the service functions do: call supabase.from(table).operation()
   * and throw if error is present. This verifies the service pattern handles
   * RLS denials by surfacing them as thrown errors.
   */
  async function simulateServiceRead(
    client: ReturnType<typeof createMockSupabaseClient>,
    table: string,
  ): Promise<unknown[]> {
    const result = await (client.from(table).select('*') as unknown as Promise<{ data: unknown[]; error: { message: string } | null }>)
    if (result.error) throw new Error(result.error.message)
    return result.data ?? []
  }

  async function simulateServiceWrite(
    client: ReturnType<typeof createMockSupabaseClient>,
    table: string,
    payload: Record<string, unknown>,
  ): Promise<unknown> {
    const result = await (client.from(table).insert(payload).select().single() as unknown as Promise<{ data: unknown; error: { message: string } | null }>)
    if (result.error) throw new Error(result.error.message)
    return result.data
  }

  it('admin service read on areas succeeds', async () => {
    const client = createMockSupabaseClient('admin')
    await expect(simulateServiceRead(client, 'areas')).resolves.toBeDefined()
  })

  it('admin service write on areas succeeds', async () => {
    const client = createMockSupabaseClient('admin')
    await expect(simulateServiceWrite(client, 'areas', { name: 'Bar', percentage: 30 })).resolves.toBeDefined()
  })

  it('manager service read on areas succeeds', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceRead(client, 'areas')).resolves.toBeDefined()
  })

  it('manager service write on areas throws RLS error', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'areas', { name: 'Bar', percentage: 30 })).rejects.toThrow('row-level security policy')
  })

  it('manager service write on shift_logs succeeds', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'shift_logs', { employee_id: 'e-1', pay_period_id: 'pp-1', hours_worked: 8 })).resolves.toBeDefined()
  })

  it('manager service write on tip_pools succeeds', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'tip_pools', { pay_period_id: 'pp-1', total_amount: 500 })).resolves.toBeDefined()
  })

  it('manager service write on employees throws RLS error', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'employees', { full_name: 'Alice', employment_type: 'full_time', area_id: 'a-1' })).rejects.toThrow('row-level security policy')
  })

  it('manager service write on pay_periods throws RLS error', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'pay_periods', { label: 'Week 1', start_date: '2024-01-01', end_date: '2024-01-07' })).rejects.toThrow('row-level security policy')
  })

  it('admin service write on distributions throws RLS error (Edge Function only)', async () => {
    const client = createMockSupabaseClient('admin')
    await expect(simulateServiceWrite(client, 'distributions', { pay_period_id: 'pp-1', employee_id: 'e-1', final_amount: 100 })).rejects.toThrow('row-level security policy')
  })

  it('manager service write on distributions throws RLS error (Edge Function only)', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceWrite(client, 'distributions', { pay_period_id: 'pp-1', employee_id: 'e-1', final_amount: 100 })).rejects.toThrow('row-level security policy')
  })

  it('manager service read on audit_logs throws RLS error', async () => {
    const client = createMockSupabaseClient('manager')
    await expect(simulateServiceRead(client, 'audit_logs')).rejects.toThrow('row-level security policy')
  })

  it('admin service read on audit_logs succeeds', async () => {
    const client = createMockSupabaseClient('admin')
    await expect(simulateServiceRead(client, 'audit_logs')).resolves.toBeDefined()
  })
})
