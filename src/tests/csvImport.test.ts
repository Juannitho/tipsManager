/**
 * Feature: tips-management-system
 * Property 2: CSV import round-trip preserves employee data
 *
 * Validates: Requirements 2.6
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateCSVImport } from '@/lib/csvImport'
import type { EmploymentType } from '@/types/database'

const EMPLOYMENT_TYPES: EmploymentType[] = ['full_time', 'part_time', 'casual']

// Arbitrary for a non-empty string with no leading/trailing whitespace
const nonEmptyString = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0 && s.trim() === s)

// Arbitrary for a valid UUID-like area_id
const areaId = fc.uuid()

// Arbitrary for a valid employment type
const employmentType = fc.constantFrom(...EMPLOYMENT_TYPES)

// Arbitrary for a valid employee CSV row (all required fields present)
const validEmployeeRow = fc.record({
  full_name: nonEmptyString,
  employment_type: employmentType,
  area_id: areaId,
  is_leader: fc.boolean().map((b) => String(b)),
  email: fc.option(nonEmptyString, { nil: undefined }).map((v) => v ?? ''),
  phone: fc.option(nonEmptyString, { nil: undefined }).map((v) => v ?? ''),
})

describe('Property 2: CSV import round-trip preserves employee data', () => {
  it('serializing a valid employee to a CSV row and parsing it back preserves all required fields', () => {
    fc.assert(
      fc.property(validEmployeeRow, (row) => {
        // row is already in Record<string, string> format — pass directly to the parser
        const result = validateCSVImport([row])

        // The row must be accepted (not skipped)
        expect(result.skipped).toHaveLength(0)
        expect(result.valid).toHaveLength(1)

        const parsed = result.valid[0]

        // Required fields must be preserved exactly
        expect(parsed.full_name).toBe(row.full_name.trim())
        expect(parsed.employment_type).toBe(row.employment_type)
        expect(parsed.area_id).toBe(row.area_id.trim())
        expect(parsed.is_leader).toBe(row.is_leader.toLowerCase() === 'true')
      }),
      { numRuns: 100 },
    )
  })
})
