/**
 * Feature: tips-management-system, Property 3: CSV import rejects rows with missing required fields
 *
 * Validates: Requirements 2.7
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateCSVImport } from '@/lib/csvImport'
import type { EmploymentType } from '@/types/database'

const EMPLOYMENT_TYPES: EmploymentType[] = ['full_time', 'part_time', 'casual']

const nonEmptyString = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0 && s.trim() === s)

const areaId = fc.uuid()

const employmentType = fc.constantFrom(...EMPLOYMENT_TYPES)

// A complete valid row (all required fields present and non-empty)
const completeRow = fc.record({
  full_name: nonEmptyString,
  employment_type: employmentType,
  area_id: areaId,
  is_leader: fc.boolean().map((b) => String(b)),
  email: fc.constant(''),
  phone: fc.constant(''),
})

// Produces a row with at least one required field missing or empty.
// We pick a non-empty subset of required fields to blank out.
const REQUIRED_FIELDS = ['full_name', 'employment_type', 'area_id'] as const
type RequiredField = (typeof REQUIRED_FIELDS)[number]

const rowWithMissingField = fc
  .tuple(
    completeRow,
    // choose which required fields to blank (at least one)
    fc
      .subarray(REQUIRED_FIELDS as unknown as RequiredField[], { minLength: 1 })
      .filter((arr) => arr.length > 0),
    // choose whether to omit the key entirely (true) or set it to empty string (false)
    fc.boolean(),
  )
  .map(([row, fieldsToBlank, omitKey]) => {
    const mutated: Record<string, string> = { ...row }
    for (const field of fieldsToBlank) {
      if (omitKey) {
        delete mutated[field]
      } else {
        mutated[field] = ''
      }
    }
    return { row: mutated, blankedFields: fieldsToBlank }
  })

describe('Property 3: CSV import rejects rows with missing required fields', () => {
  it('rejects any row missing at least one required field and reports the correct row number and field name', () => {
    fc.assert(
      fc.property(rowWithMissingField, ({ row, blankedFields }) => {
        const result = validateCSVImport([row])

        // The row must be skipped, not accepted
        expect(result.valid).toHaveLength(0)
        expect(result.skipped).toHaveLength(1)

        const skipped = result.skipped[0]

        // Row number: index 0 → rowNumber 2 (1-based + header row)
        expect(skipped.rowNumber).toBe(2)

        // The reported missing field must be one of the fields we blanked
        expect(blankedFields).toContain(skipped.missingField)
      }),
      { numRuns: 100 },
    )
  })
})
