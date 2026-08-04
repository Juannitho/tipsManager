/**
 * Feature: tips-management-system
 * Property 4: Area percentage validation accepts only sets summing to 100
 *
 * Validates: Requirements 3.5, 3.6
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateAreaPercentages, validateAreaPercentageChange } from '@/lib/validators'

describe('Property 4: Area percentage validation accepts only sets summing to 100', () => {
  it('accepts any array whose values sum to exactly 100 (within ±0.01)', () => {
    // Generate N values that sum to exactly 100 by scaling
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0.01, max: 100, noNaN: true }), {
          minLength: 1,
          maxLength: 10,
        }),
        (values) => {
          const rawSum = values.reduce((s, v) => s + v, 0)
          // Scale all values so they sum to exactly 100
          const scaled = values.map((v) => (v / rawSum) * 100)

          const result = validateAreaPercentages(scaled)
          expect(result.valid).toBe(true)
          expect(result.total).toBe(100)
          expect(result.error).toBeUndefined()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('rejects any array whose values do not sum to 100 (outside ±0.01)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0.01, max: 100, noNaN: true }), {
          minLength: 1,
          maxLength: 10,
        }),
        (values) => {
          const sum = values.reduce((s, v) => s + v, 0)
          // Only test arrays that genuinely don't sum to 100
          fc.pre(Math.abs(sum - 100) > 0.01)

          const result = validateAreaPercentages(values)
          expect(result.valid).toBe(false)
          expect(result.error).toBeDefined()
          expect(result.error).toContain('must equal 100%')
          // Error message should show the actual total
          expect(result.error).toContain(sum.toFixed(2))
        },
      ),
      { numRuns: 100 },
    )
  })

  it('returns the actual total in the error message when invalid', () => {
    // Concrete example: [30, 40] sums to 70
    const result = validateAreaPercentages([30, 40])
    expect(result.valid).toBe(false)
    expect(result.total).toBeCloseTo(70, 5)
    expect(result.error).toBe('Percentages total 70.00% — must equal 100%')
  })

  it('accepts [100] as a single-area configuration', () => {
    const result = validateAreaPercentages([100])
    expect(result.valid).toBe(true)
    expect(result.total).toBe(100)
  })

  it('accepts values summing to exactly 100 within floating-point tolerance', () => {
    // 33.33 + 33.33 + 33.34 = 100.00
    const result = validateAreaPercentages([33.33, 33.33, 33.34])
    expect(result.valid).toBe(true)
  })
})

describe('Incremental area percentage validation', () => {
  it('allows adding a partial area when total stays at or below 100%', () => {
    const result = validateAreaPercentageChange([], 60)
    expect(result.valid).toBe(true)
    expect(result.total).toBe(60)
    expect(result.remaining).toBe(40)
  })

  it('allows a second area that completes the allocation', () => {
    const result = validateAreaPercentageChange([60], 40)
    expect(result.valid).toBe(true)
    expect(result.total).toBe(100)
    expect(result.remaining).toBe(0)
  })

  it('rejects when the new total would exceed 100%', () => {
    const result = validateAreaPercentageChange([60], 50)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('cannot exceed 100%')
  })
})
