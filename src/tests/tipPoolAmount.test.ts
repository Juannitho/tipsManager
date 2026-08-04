/**
 * Feature: tips-management-system
 * Property 7: Tip pool total_amount must be positive
 *
 * Validates: Requirements 7.3
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateTipPoolAmount } from '@/lib/validators'

describe('Property 7: Tip pool total_amount must be positive', () => {
  it('accepts any value strictly greater than zero', () => {
    fc.assert(
      fc.property(
        fc.double({ min: Number.MIN_VALUE, max: 1e9, noNaN: true }),
        (value) => {
          // Ensure value is strictly positive (fast-check min is inclusive)
          fc.pre(value > 0)

          const result = validateTipPoolAmount(value)
          expect(result.valid).toBe(true)
          expect(result.error).toBeUndefined()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('rejects zero', () => {
    const result = validateTipPoolAmount(0)
    expect(result.valid).toBe(false)
    expect(result.error).toBeDefined()
    expect(result.error).toContain('greater than zero')
  })

  it('rejects any value less than or equal to zero', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e9, max: 0, noNaN: true }),
        (value) => {
          const result = validateTipPoolAmount(value)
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
          const result = validateTipPoolAmount(value)
          expect(result.valid).toBe(false)
          expect(result.error).toBeDefined()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('accepts typical positive tip pool amounts (e.g. 50, 200, 1500)', () => {
    for (const amount of [0.01, 1, 50, 200, 1500, 10000]) {
      const result = validateTipPoolAmount(amount)
      expect(result.valid).toBe(true)
      expect(result.error).toBeUndefined()
    }
  })
})
