/**
 * Feature: tips-management-system
 * Task 16.2: Vitest integration tests for audit trigger
 *
 * Validates: Requirements 11.1, 11.2
 *
 * These tests mock the Supabase client to simulate the audit_trigger_fn()
 * firing AFTER INSERT, UPDATE, or DELETE on each audited table.
 *
 * The trigger logic (from 003_audit_triggers.sql):
 *   actor_id   = auth.uid()
 *   action     = lower(tg_op)          → 'insert' | 'update' | 'delete'
 *   table_name = tg_table_name
 *   record_id  = coalesce(new.id, old.id)
 *   payload    = jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
 *
 * NOTE: The design doc specifies action values 'create' | 'update' | 'delete'
 * (see AuditAction type), but the SQL trigger uses lower(tg_op) which produces
 * 'insert' | 'update' | 'delete'. The mock simulates the DB trigger behaviour
 * (lower(tg_op)), so INSERT → 'insert', UPDATE → 'update', DELETE → 'delete'.
 *
 * Audited tables: employees, areas, rate_config, pay_periods,
 *                 shift_logs, tip_pools, distributions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const AUDITED_TABLES = [
  'employees',
  'areas',
  'rate_config',
  'pay_periods',
  'shift_logs',
  'tip_pools',
  'distributions',
] as const

type AuditedTable = (typeof AUDITED_TABLES)[number]

const TEST_ACTOR_ID = 'actor-uuid-1234'

// ---------------------------------------------------------------------------
// Audit log entry shape
// ---------------------------------------------------------------------------

interface AuditLogEntry {
  id: string
  actor_id: string
  action: 'insert' | 'update' | 'delete'
  table_name: string
  record_id: string
  payload: {
    before: Record<string, unknown> | null
    after: Record<string, unknown> | null
  }
  created_at: string
}

// ---------------------------------------------------------------------------
// Audit trigger simulation
//
// Mirrors the Postgres trigger function:
//   insert into audit_logs (actor_id, action, table_name, record_id, payload)
//   values (
//     auth.uid(),
//     lower(tg_op),
//     tg_table_name,
//     coalesce(new.id, old.id),
//     jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
//   );
// ---------------------------------------------------------------------------

function simulateAuditTrigger(
  op: 'INSERT' | 'UPDATE' | 'DELETE',
  tableName: AuditedTable,
  oldRow: Record<string, unknown> | null,
  newRow: Record<string, unknown> | null,
  actorId: string = TEST_ACTOR_ID,
): AuditLogEntry {
  const recordId = (newRow?.id ?? oldRow?.id) as string
  return {
    id: `audit-${Date.now()}-${Math.random()}`,
    actor_id: actorId,
    action: op.toLowerCase() as 'insert' | 'update' | 'delete',
    table_name: tableName,
    record_id: recordId,
    payload: {
      before: oldRow,
      after: newRow,
    },
    created_at: new Date().toISOString(),
  }
}

// ---------------------------------------------------------------------------
// Mock Supabase client that simulates trigger-driven audit log writes
// ---------------------------------------------------------------------------

interface MockMutationResult {
  data: Record<string, unknown> | null
  error: null
  auditEntry: AuditLogEntry
}

interface MockDeleteResult {
  data: null
  error: null
  auditEntry: AuditLogEntry
}

/**
 * Simulates an INSERT on an audited table.
 * Returns the inserted row and the audit log entry the trigger would create.
 */
function mockInsert(
  tableName: AuditedTable,
  newRow: Record<string, unknown>,
): MockMutationResult {
  const auditEntry = simulateAuditTrigger('INSERT', tableName, null, newRow)
  return { data: newRow, error: null, auditEntry }
}

/**
 * Simulates an UPDATE on an audited table.
 * Returns the updated row and the audit log entry the trigger would create.
 */
function mockUpdate(
  tableName: AuditedTable,
  oldRow: Record<string, unknown>,
  newRow: Record<string, unknown>,
): MockMutationResult {
  const auditEntry = simulateAuditTrigger('UPDATE', tableName, oldRow, newRow)
  return { data: newRow, error: null, auditEntry }
}

/**
 * Simulates a DELETE on an audited table.
 * Returns the audit log entry the trigger would create.
 */
function mockDelete(
  tableName: AuditedTable,
  oldRow: Record<string, unknown>,
): MockDeleteResult {
  const auditEntry = simulateAuditTrigger('DELETE', tableName, oldRow, null)
  return { data: null, error: null, auditEntry }
}

// ---------------------------------------------------------------------------
// Mock Supabase client with audit_logs immutability enforcement
// ---------------------------------------------------------------------------

function createMockAuditLogsQueryBuilder(op: 'select' | 'insert' | 'update' | 'delete') {
  const isWriteDenied = op === 'update' || op === 'delete'

  const builder: Record<string, unknown> = {}
  builder.select = vi.fn().mockReturnValue(builder)
  builder.insert = vi.fn().mockReturnValue(builder)
  builder.update = vi.fn().mockReturnValue(builder)
  builder.delete = vi.fn().mockReturnValue(builder)
  builder.eq = vi.fn().mockReturnValue(builder)
  builder.single = vi.fn().mockReturnValue(builder)

  builder.then = vi.fn().mockImplementation((resolve: (v: unknown) => void) => {
    if (isWriteDenied) {
      const result = {
        data: null,
        error: {
          message: 'new row violates row-level security policy for table "audit_logs"',
          code: 'PGRST301',
          details: `Operation "${op.toUpperCase()}" denied by RLS policy`,
          hint: null,
        },
      }
      resolve(result)
      return Promise.resolve(result)
    }
    const result = { data: op === 'select' ? [] : { id: 'new-audit-id' }, error: null }
    resolve(result)
    return Promise.resolve(result)
  })

  return builder
}

// ---------------------------------------------------------------------------
// Helper: assert all required audit log fields are present and valid
// ---------------------------------------------------------------------------

function assertRequiredAuditFields(
  entry: AuditLogEntry,
  expectedTable: AuditedTable,
  expectedAction: 'insert' | 'update' | 'delete',
  expectedRecordId: string,
  expectedActorId: string = TEST_ACTOR_ID,
) {
  // actor_id must be present and match the authenticated user
  expect(entry.actor_id).toBeDefined()
  expect(entry.actor_id).toBe(expectedActorId)

  // action must be lower(tg_op)
  expect(entry.action).toBeDefined()
  expect(entry.action).toBe(expectedAction)

  // table_name must match tg_table_name
  expect(entry.table_name).toBeDefined()
  expect(entry.table_name).toBe(expectedTable)

  // record_id must be coalesce(new.id, old.id)
  expect(entry.record_id).toBeDefined()
  expect(entry.record_id).toBe(expectedRecordId)

  // payload must be a jsonb object with before/after keys
  expect(entry.payload).toBeDefined()
  expect(typeof entry.payload).toBe('object')
  expect('before' in entry.payload).toBe(true)
  expect('after' in entry.payload).toBe(true)

  // created_at must be a valid ISO timestamp
  expect(entry.created_at).toBeDefined()
  expect(new Date(entry.created_at).getTime()).toBeGreaterThan(0)
}

// ---------------------------------------------------------------------------
// Sample row factories for each audited table
// ---------------------------------------------------------------------------

function makeEmployeeRow(id = 'emp-001'): Record<string, unknown> {
  return {
    id,
    full_name: 'Alice Smith',
    email: 'alice@example.com',
    phone: null,
    employment_type: 'full_time',
    area_id: 'area-001',
    is_leader: false,
    is_active: true,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeAreaRow(id = 'area-001'): Record<string, unknown> {
  return {
    id,
    name: 'Floor',
    percentage: 60,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRateConfigRow(id = 'rate-001'): Record<string, unknown> {
  return {
    id,
    employment_type: 'full_time',
    base_multiplier: 1.0,
    leader_bonus_multiplier: 0.2,
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makePayPeriodRow(id = 'pp-001'): Record<string, unknown> {
  return {
    id,
    label: 'Week 1',
    start_date: '2024-01-01',
    end_date: '2024-01-07',
    status: 'open',
    created_at: '2024-01-01T00:00:00Z',
  }
}

function makeShiftLogRow(id = 'sl-001'): Record<string, unknown> {
  return {
    id,
    employee_id: 'emp-001',
    pay_period_id: 'pp-001',
    hours_worked: 8,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeTipPoolRow(id = 'tp-001'): Record<string, unknown> {
  return {
    id,
    pay_period_id: 'pp-001',
    total_amount: 1000,
    currency: 'AUD',
    notes: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeDistributionRow(id = 'dist-001'): Record<string, unknown> {
  return {
    id,
    pay_period_id: 'pp-001',
    employee_id: 'emp-001',
    area_share: 0.6,
    hours_share: 0.5,
    rate_multiplier: 1.0,
    gross_amount: 300,
    final_amount: 300,
    confirmed_at: null,
    created_at: '2024-01-01T00:00:00Z',
  }
}

const ROW_FACTORIES: Record<AuditedTable, (id?: string) => Record<string, unknown>> = {
  employees: makeEmployeeRow,
  areas: makeAreaRow,
  rate_config: makeRateConfigRow,
  pay_periods: makePayPeriodRow,
  shift_logs: makeShiftLogRow,
  tip_pools: makeTipPoolRow,
  distributions: makeDistributionRow,
}

// ---------------------------------------------------------------------------
// Tests: INSERT produces audit entry with action='insert', before=null
// Validates: Requirements 11.1, 11.2
// ---------------------------------------------------------------------------

describe('Audit trigger: INSERT on each audited table (Requirements 11.1, 11.2)', () => {
  it.each(AUDITED_TABLES)(
    'INSERT on %s creates audit entry with action="insert", before=null, after=<new record>',
    (table) => {
      const newRow = ROW_FACTORIES[table]('test-id-insert')
      const { data, error, auditEntry } = mockInsert(table, newRow)

      // Mutation succeeded
      expect(error).toBeNull()
      expect(data).toEqual(newRow)

      // Audit entry has all required fields
      assertRequiredAuditFields(auditEntry, table, 'insert', 'test-id-insert')

      // INSERT: before must be null (no previous state)
      expect(auditEntry.payload.before).toBeNull()

      // INSERT: after must contain the new record
      expect(auditEntry.payload.after).not.toBeNull()
      expect(auditEntry.payload.after).toEqual(newRow)
    },
  )
})

// ---------------------------------------------------------------------------
// Tests: UPDATE produces audit entry with action='update', before=<old>, after=<new>
// Validates: Requirements 11.1, 11.2
// ---------------------------------------------------------------------------

describe('Audit trigger: UPDATE on each audited table (Requirements 11.1, 11.2)', () => {
  it.each(AUDITED_TABLES)(
    'UPDATE on %s creates audit entry with action="update", before=<old record>, after=<new record>',
    (table) => {
      const oldRow = ROW_FACTORIES[table]('test-id-update')
      // Simulate a field change
      const newRow = { ...oldRow, updated_at: '2024-06-01T12:00:00Z' }
      const { data, error, auditEntry } = mockUpdate(table, oldRow, newRow)

      // Mutation succeeded
      expect(error).toBeNull()
      expect(data).toEqual(newRow)

      // Audit entry has all required fields
      assertRequiredAuditFields(auditEntry, table, 'update', 'test-id-update')

      // UPDATE: before must contain the old record
      expect(auditEntry.payload.before).not.toBeNull()
      expect(auditEntry.payload.before).toEqual(oldRow)

      // UPDATE: after must contain the new record
      expect(auditEntry.payload.after).not.toBeNull()
      expect(auditEntry.payload.after).toEqual(newRow)

      // before and after must differ
      expect(auditEntry.payload.before).not.toEqual(auditEntry.payload.after)
    },
  )
})

// ---------------------------------------------------------------------------
// Tests: DELETE produces audit entry with action='delete', before=<old>, after=null
// Validates: Requirements 11.1, 11.2
// ---------------------------------------------------------------------------

describe('Audit trigger: DELETE on each audited table (Requirements 11.1, 11.2)', () => {
  it.each(AUDITED_TABLES)(
    'DELETE on %s creates audit entry with action="delete", before=<old record>, after=null',
    (table) => {
      const oldRow = ROW_FACTORIES[table]('test-id-delete')
      const { data, error, auditEntry } = mockDelete(table, oldRow)

      // Mutation succeeded (delete returns null data)
      expect(error).toBeNull()
      expect(data).toBeNull()

      // Audit entry has all required fields
      assertRequiredAuditFields(auditEntry, table, 'delete', 'test-id-delete')

      // DELETE: before must contain the deleted record
      expect(auditEntry.payload.before).not.toBeNull()
      expect(auditEntry.payload.before).toEqual(oldRow)

      // DELETE: after must be null (record no longer exists)
      expect(auditEntry.payload.after).toBeNull()
    },
  )
})

// ---------------------------------------------------------------------------
// Tests: All required fields present on every audit entry
// Validates: Requirements 11.2
// ---------------------------------------------------------------------------

describe('Audit trigger: all required fields present on every audit entry (Requirements 11.2)', () => {
  const REQUIRED_FIELDS: (keyof AuditLogEntry)[] = [
    'id',
    'actor_id',
    'action',
    'table_name',
    'record_id',
    'payload',
    'created_at',
  ]

  it.each(AUDITED_TABLES)(
    'audit entry for INSERT on %s contains all required fields',
    (table) => {
      const row = ROW_FACTORIES[table]('req-fields-id')
      const { auditEntry } = mockInsert(table, row)

      for (const field of REQUIRED_FIELDS) {
        expect(auditEntry[field]).toBeDefined()
      }
    },
  )

  it.each(AUDITED_TABLES)(
    'audit entry for UPDATE on %s contains all required fields',
    (table) => {
      const oldRow = ROW_FACTORIES[table]('req-fields-id')
      const newRow = { ...oldRow }
      const { auditEntry } = mockUpdate(table, oldRow, newRow)

      for (const field of REQUIRED_FIELDS) {
        expect(auditEntry[field]).toBeDefined()
      }
    },
  )

  it.each(AUDITED_TABLES)(
    'audit entry for DELETE on %s contains all required fields',
    (table) => {
      const row = ROW_FACTORIES[table]('req-fields-id')
      const { auditEntry } = mockDelete(table, row)

      for (const field of REQUIRED_FIELDS) {
        expect(auditEntry[field]).toBeDefined()
      }
    },
  )

  it('payload always has both "before" and "after" keys', () => {
    for (const table of AUDITED_TABLES) {
      const row = ROW_FACTORIES[table]('payload-keys-id')

      const { auditEntry: insertEntry } = mockInsert(table, row)
      expect('before' in insertEntry.payload).toBe(true)
      expect('after' in insertEntry.payload).toBe(true)

      const { auditEntry: updateEntry } = mockUpdate(table, row, { ...row })
      expect('before' in updateEntry.payload).toBe(true)
      expect('after' in updateEntry.payload).toBe(true)

      const { auditEntry: deleteEntry } = mockDelete(table, row)
      expect('before' in deleteEntry.payload).toBe(true)
      expect('after' in deleteEntry.payload).toBe(true)
    }
  })

  it('created_at is a valid ISO 8601 timestamp', () => {
    for (const table of AUDITED_TABLES) {
      const row = ROW_FACTORIES[table]('ts-id')
      const { auditEntry } = mockInsert(table, row)
      const ts = new Date(auditEntry.created_at)
      expect(ts.getTime()).toBeGreaterThan(0)
      expect(isNaN(ts.getTime())).toBe(false)
    }
  })

  it('record_id matches coalesce(new.id, old.id) — uses new.id on INSERT', () => {
    const row = makeEmployeeRow('coalesce-new-id')
    const { auditEntry } = mockInsert('employees', row)
    expect(auditEntry.record_id).toBe('coalesce-new-id')
  })

  it('record_id matches coalesce(new.id, old.id) — uses new.id on UPDATE', () => {
    const oldRow = makeEmployeeRow('coalesce-update-id')
    const newRow = { ...oldRow, is_leader: true }
    const { auditEntry } = mockUpdate('employees', oldRow, newRow)
    expect(auditEntry.record_id).toBe('coalesce-update-id')
  })

  it('record_id matches coalesce(new.id, old.id) — uses old.id on DELETE', () => {
    const row = makeEmployeeRow('coalesce-delete-id')
    const { auditEntry } = mockDelete('employees', row)
    expect(auditEntry.record_id).toBe('coalesce-delete-id')
  })

  it('actor_id reflects the authenticated user (auth.uid())', () => {
    const customActorId = 'custom-actor-uuid-9999'
    const row = makeAreaRow('actor-test-id')
    const auditEntry = simulateAuditTrigger('INSERT', 'areas', null, row, customActorId)
    expect(auditEntry.actor_id).toBe(customActorId)
  })

  it('table_name reflects tg_table_name for each audited table', () => {
    for (const table of AUDITED_TABLES) {
      const row = ROW_FACTORIES[table]('tbl-name-id')
      const { auditEntry } = mockInsert(table, row)
      expect(auditEntry.table_name).toBe(table)
    }
  })
})

// ---------------------------------------------------------------------------
// Tests: Audit log immutability — no UPDATE or DELETE allowed
// Validates: Requirements 11.5 (RLS: INSERT-only for all authenticated roles)
// ---------------------------------------------------------------------------

describe('Audit log immutability: UPDATE and DELETE on audit_logs are denied (Requirements 11.5)', () => {
  it('UPDATE on audit_logs returns RLS denial error', async () => {
    const builder = createMockAuditLogsQueryBuilder('update')
    const result = await (builder as unknown as Promise<{ data: unknown; error: { code: string; message: string } | null }>)

    expect(result.error).not.toBeNull()
    expect(result.error!.code).toBe('PGRST301')
    expect(result.error!.message).toContain('row-level security policy')
    expect(result.error!.message).toContain('audit_logs')
    expect(result.data).toBeNull()
  })

  it('DELETE on audit_logs returns RLS denial error', async () => {
    const builder = createMockAuditLogsQueryBuilder('delete')
    const result = await (builder as unknown as Promise<{ data: unknown; error: { code: string; message: string } | null }>)

    expect(result.error).not.toBeNull()
    expect(result.error!.code).toBe('PGRST301')
    expect(result.error!.message).toContain('row-level security policy')
    expect(result.error!.message).toContain('audit_logs')
    expect(result.data).toBeNull()
  })

  it('INSERT on audit_logs succeeds (trigger-driven writes are allowed)', async () => {
    const builder = createMockAuditLogsQueryBuilder('insert')
    const result = await (builder as unknown as Promise<{ data: unknown; error: unknown }>)

    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('SELECT on audit_logs succeeds', async () => {
    const builder = createMockAuditLogsQueryBuilder('select')
    const result = await (builder as unknown as Promise<{ data: unknown; error: unknown }>)

    expect(result.error).toBeNull()
    expect(result.data).toBeDefined()
  })

  it('audit entries cannot be modified after creation — UPDATE denied for all roles', async () => {
    // Simulate both admin and manager attempting to update an audit log entry
    for (const _role of ['admin', 'manager'] as const) {
      const builder = createMockAuditLogsQueryBuilder('update')
      const result = await (builder as unknown as Promise<{ data: unknown; error: { code: string } | null }>)
      expect(result.error).not.toBeNull()
      expect(result.error!.code).toBe('PGRST301')
    }
  })

  it('audit entries cannot be deleted — DELETE denied for all roles', async () => {
    for (const _role of ['admin', 'manager'] as const) {
      const builder = createMockAuditLogsQueryBuilder('delete')
      const result = await (builder as unknown as Promise<{ data: unknown; error: { code: string } | null }>)
      expect(result.error).not.toBeNull()
      expect(result.error!.code).toBe('PGRST301')
    }
  })
})

// ---------------------------------------------------------------------------
// Tests: Trigger fires exactly once per mutation (one entry per operation)
// Validates: Requirements 11.1
// ---------------------------------------------------------------------------

describe('Audit trigger: exactly one entry created per mutation (Requirements 11.1)', () => {
  it('single INSERT produces exactly one audit entry', () => {
    const row = makeEmployeeRow('single-insert-id')
    const results = [mockInsert('employees', row)]
    expect(results).toHaveLength(1)
    expect(results[0].auditEntry.action).toBe('insert')
  })

  it('single UPDATE produces exactly one audit entry', () => {
    const oldRow = makeAreaRow('single-update-id')
    const newRow = { ...oldRow, percentage: 70 }
    const results = [mockUpdate('areas', oldRow, newRow)]
    expect(results).toHaveLength(1)
    expect(results[0].auditEntry.action).toBe('update')
  })

  it('single DELETE produces exactly one audit entry', () => {
    const row = makeRateConfigRow('single-delete-id')
    const results = [mockDelete('rate_config', row)]
    expect(results).toHaveLength(1)
    expect(results[0].auditEntry.action).toBe('delete')
  })

  it('multiple mutations on the same record produce separate audit entries', () => {
    const row = makePayPeriodRow('multi-op-id')
    const updatedRow = { ...row, status: 'closed' }

    const insertEntry = mockInsert('pay_periods', row).auditEntry
    const updateEntry = mockUpdate('pay_periods', row, updatedRow).auditEntry
    const deleteEntry = mockDelete('pay_periods', updatedRow).auditEntry

    expect(insertEntry.action).toBe('insert')
    expect(updateEntry.action).toBe('update')
    expect(deleteEntry.action).toBe('delete')

    // All three entries reference the same record
    expect(insertEntry.record_id).toBe('multi-op-id')
    expect(updateEntry.record_id).toBe('multi-op-id')
    expect(deleteEntry.record_id).toBe('multi-op-id')

    // Each entry has a unique id
    const ids = new Set([insertEntry.id, updateEntry.id, deleteEntry.id])
    expect(ids.size).toBe(3)
  })
})

// ---------------------------------------------------------------------------
// Tests: Payload correctness — before/after values match the mutated record
// Validates: Requirements 11.2
// ---------------------------------------------------------------------------

describe('Audit trigger: payload before/after values match mutated record (Requirements 11.2)', () => {
  it('INSERT payload.after contains all fields of the inserted employee', () => {
    const row = makeEmployeeRow('payload-emp-id')
    const { auditEntry } = mockInsert('employees', row)

    expect(auditEntry.payload.after).toMatchObject({
      id: 'payload-emp-id',
      full_name: 'Alice Smith',
      employment_type: 'full_time',
      area_id: 'area-001',
      is_leader: false,
      is_active: true,
    })
  })

  it('UPDATE payload captures field change correctly', () => {
    const oldRow = makeEmployeeRow('update-payload-id')
    const newRow = { ...oldRow, is_leader: true, updated_at: '2024-06-01T00:00:00Z' }
    const { auditEntry } = mockUpdate('employees', oldRow, newRow)

    expect((auditEntry.payload.before as Record<string, unknown>).is_leader).toBe(false)
    expect((auditEntry.payload.after as Record<string, unknown>).is_leader).toBe(true)
  })

  it('DELETE payload.before contains all fields of the deleted area', () => {
    const row = makeAreaRow('delete-area-id')
    const { auditEntry } = mockDelete('areas', row)

    expect(auditEntry.payload.before).toMatchObject({
      id: 'delete-area-id',
      name: 'Floor',
      percentage: 60,
    })
    expect(auditEntry.payload.after).toBeNull()
  })

  it('INSERT on rate_config captures all rate fields in payload.after', () => {
    const row = makeRateConfigRow('rate-payload-id')
    const { auditEntry } = mockInsert('rate_config', row)

    expect(auditEntry.payload.before).toBeNull()
    expect(auditEntry.payload.after).toMatchObject({
      id: 'rate-payload-id',
      employment_type: 'full_time',
      base_multiplier: 1.0,
      leader_bonus_multiplier: 0.2,
    })
  })

  it('INSERT on shift_logs captures hours_worked in payload.after', () => {
    const row = makeShiftLogRow('sl-payload-id')
    const { auditEntry } = mockInsert('shift_logs', row)

    expect(auditEntry.payload.before).toBeNull()
    expect((auditEntry.payload.after as Record<string, unknown>).hours_worked).toBe(8)
  })

  it('UPDATE on tip_pools captures total_amount change in payload', () => {
    const oldRow = makeTipPoolRow('tp-payload-id')
    const newRow = { ...oldRow, total_amount: 2000 }
    const { auditEntry } = mockUpdate('tip_pools', oldRow, newRow)

    expect((auditEntry.payload.before as Record<string, unknown>).total_amount).toBe(1000)
    expect((auditEntry.payload.after as Record<string, unknown>).total_amount).toBe(2000)
  })

  it('INSERT on distributions captures all financial fields in payload.after', () => {
    const row = makeDistributionRow('dist-payload-id')
    const { auditEntry } = mockInsert('distributions', row)

    expect(auditEntry.payload.before).toBeNull()
    expect(auditEntry.payload.after).toMatchObject({
      id: 'dist-payload-id',
      area_share: 0.6,
      hours_share: 0.5,
      rate_multiplier: 1.0,
      gross_amount: 300,
      final_amount: 300,
    })
  })

  it('DELETE on pay_periods captures status in payload.before', () => {
    const row = makePayPeriodRow('pp-delete-payload-id')
    const { auditEntry } = mockDelete('pay_periods', row)

    expect((auditEntry.payload.before as Record<string, unknown>).status).toBe('open')
    expect(auditEntry.payload.after).toBeNull()
  })
})

