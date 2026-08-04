/**
 * Feature: tips-management-system
 * Property 6: Shift log hours_worked must be positive
 *
 * Validates: Requirements 6.4
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateHoursWorked } from '@/lib/validators'

describe('Property 6: Shift log hours_worked must be positive', () => {
  it('accepts any value strictly greater than zero', () => {
    fc.assert(
      fc.property(
        fc.double({ min: Number.MIN_VALUE, max: 1e6, noNaN: true }),
        (value) => {
          // Ensure value is strictly positive (fast-check min is inclusive)
          fc.pre(value > 0)

          const result = validateHoursWorked(value)
          expect(result.valid).toBe(true)
          expect(result.error).toBeUndefined()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('rejects zero', () => {
    const result = validateHoursWorked(0)
    expect(result.valid).toBe(false)
    expect(result.error).toBeDefined()
    expect(result.error).toContain('greater than zero')
  })

  it('rejects any value less than or equal to zero', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 0, noNaN: true }),
        (value) => {
          const result = validateHoursWorked(value)
          expect(result.valid).toBe(false)
          expect(result.error).toBeDefined()
          expect(result.error).toContain('greater than zero')
        },
      ),
      { numRuns: 100 },
    )
  })

  it('rejects negative integers', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10000, max: -1 }),
        (value) => {
          const result = validateHoursWorked(value)
          expect(result.valid).toBe(false)
          expect(result.error).toBeDefined()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('accepts typical positive hour values (e.g. 4, 8, 12)', () => {
    for (const hours of [0.5, 1, 4, 8, 12, 24]) {
      const result = validateHoursWorked(hours)
      expect(result.valid).toBe(true)
      expect(result.error).toBeUndefined()
    }
  })
})
