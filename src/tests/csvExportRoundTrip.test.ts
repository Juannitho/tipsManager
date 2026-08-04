/**
 * Feature: tips-management-system
 * Property 10: CSV export round-trip preserves distribution data
 *
 * Validates: Requirements 9.4
 *
 * For any set of distribution rows, serializing to CSV and parsing the result
 * back should produce rows where each employee's full_name, area, hours_worked,
 * rate_multiplier, gross_amount, and final_amount match the original values.
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import Papa from 'papaparse'
import { serializeDistributionCSV } from '@/services/export'
import type { DistributionDetailRow } from '@/services/history'

// ---------------------------------------------------------------------------
// Arbitraries (generators)
// ---------------------------------------------------------------------------

/** Non-empty string with no leading/trailing whitespace and no commas/quotes
 *  that could confuse a naive CSV parser (papaparse handles them, but we keep
 *  names realistic). */
const arbName = fc
  .string({ minLength: 1, maxLength: 40 })
  .filter((s) => s.trim().length > 0 && s.trim() === s)

/** Finite positive number suitable for monetary / hour values */
const arbPositiveFinite = fc.double({ min: 0.01, max: 100_000, noNaN: true })

/** Finite multiplier (can be fractional) */
const arbMultiplier = fc.double({ min: 0.1, max: 10.0, noNaN: true })

/** Build a minimal DistributionDetailRow with the fields used by the CSV export */
const arbDistributionDetailRow: fc.Arbitrary<DistributionDetailRow> = fc.record({
  id: fc.uuid(),
  pay_period_id: fc.uuid(),
  employee_id: fc.uuid(),
  area_share: arbPositiveFinite,
  hours_share: arbPositiveFinite,
  rate_multiplier: arbMultiplier,
  gross_amount: arbPositiveFinite,
  final_amount: arbPositiveFinite,
  confirmed_at: fc.option(fc.constant('2024-01-01T00:00:00Z'), { nil: null }),
  created_at: fc.constant('2024-01-01T00:00:00Z'),
  employees: fc.record({
    id: fc.uuid(),
    full_name: arbName,
    area_id: fc.uuid(),
    areas: fc.record({
      id: fc.uuid(),
      name: arbName,
      percentage: fc.double({ min: 0.01, max: 100, noNaN: true }),
    }),
  }),
})

/** Generate a non-empty array of distribution rows (1–10 rows) */
const arbRows = fc.array(arbDistributionDetailRow, { minLength: 1, maxLength: 10 })

// ---------------------------------------------------------------------------
// Property 10: CSV export round-trip preserves distribution data
// Validates: Requirements 9.4
// ---------------------------------------------------------------------------

describe('Property 10: CSV export round-trip preserves distribution data', () => {
  it('serializing rows to CSV and parsing back preserves all required fields', () => {
    fc.assert(
      fc.property(arbRows, (rows) => {
        // Serialize to CSV string using the pure function
        const csv = serializeDistributionCSV(rows)

        // Parse back with papaparse (header mode)
        const parsed = Papa.parse<Record<string, string>>(csv, {
          header: true,
          skipEmptyLines: true,
        })

        expect(parsed.errors).toHaveLength(0)
        expect(parsed.data).toHaveLength(rows.length)

        for (let i = 0; i < rows.length; i++) {
          const original = rows[i]
          const parsedRow = parsed.data[i]

          // full_name must be preserved exactly
          expect(parsedRow.full_name).toBe(original.employees?.full_name ?? '')

          // area name must be preserved exactly
          expect(parsedRow.area).toBe(original.employees?.areas?.name ?? '')

          // Numeric fields: parse back and compare with tolerance for floating-point
          expect(Number(parsedRow.hours_worked)).toBeCloseTo(original.hours_share, 5)
          expect(Number(parsedRow.rate_multiplier)).toBeCloseTo(original.rate_multiplier, 5)
          expect(Number(parsedRow.gross_amount)).toBeCloseTo(original.gross_amount, 5)
          expect(Number(parsedRow.final_amount)).toBeCloseTo(original.final_amount, 5)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('CSV output contains the expected header columns', () => {
    fc.assert(
      fc.property(arbRows, (rows) => {
        const csv = serializeDistributionCSV(rows)
        const firstLine = csv.split('\n')[0]

        // All required columns must appear in the header
        expect(firstLine).toContain('full_name')
        expect(firstLine).toContain('area')
        expect(firstLine).toContain('hours_worked')
        expect(firstLine).toContain('rate_multiplier')
        expect(firstLine).toContain('gross_amount')
        expect(firstLine).toContain('final_amount')
      }),
      { numRuns: 100 },
    )
  })

  it('empty rows array produces a CSV with only a header line', () => {
    const csv = serializeDistributionCSV([])
    const lines = csv.split('\n').filter((l) => l.trim().length > 0)
    // papaparse emits a header row even for empty data
    expect(lines.length).toBeLessThanOrEqual(1)
  })
})
