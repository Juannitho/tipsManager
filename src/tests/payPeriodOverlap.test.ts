/**
 * Feature: tips-management-system
 * Property 5: Pay period overlap detection
 *
 * Validates: Requirements 5.2
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { detectsOverlap } from '@/lib/validators'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build an ISO date string (YYYY-MM-DD) from a day offset relative to a base
 * epoch (2020-01-01).  Keeps dates in a reasonable range for readability.
 */
function dayToIso(dayOffset: number): string {
  const base = new Date('2020-01-01T00:00:00Z')
  base.setUTCDate(base.getUTCDate() + dayOffset)
  return base.toISOString().slice(0, 10)
}

/** Arbitrary that produces a valid [start, end] pair (start <= end). */
const dateRangeArb = fc
  .tuple(
    fc.integer({ min: 0, max: 3000 }),
    fc.integer({ min: 0, max: 3000 }),
  )
  .map(([a, b]) => {
    const start = Math.min(a, b)
    const end = Math.max(a, b)
    return { start_date: dayToIso(start), end_date: dayToIso(end) }
  })

// ---------------------------------------------------------------------------
// Property tests
// ---------------------------------------------------------------------------

describe('Property 5: Pay period overlap detection', () => {
  it('returns false for any two genuinely non-overlapping date ranges', () => {
    fc.assert(
      fc.property(
        // Generate two ranges that are guaranteed NOT to overlap:
        // range A ends strictly before range B starts (gap of at least 1 day).
        fc.integer({ min: 0, max: 1000 }).chain((aStart) =>
          fc.integer({ min: 1, max: 500 }).chain((aLen) =>
            fc.integer({ min: 1, max: 500 }).map((gap) => {
              const aEnd = aStart + aLen
              const bStart = aEnd + gap          // gap >= 1 → no shared day
              const bEnd = bStart + aLen
              return {
                existing: [{ start_date: dayToIso(aStart), end_date: dayToIso(aEnd) }],
                newPeriod: { start_date: dayToIso(bStart), end_date: dayToIso(bEnd) },
              }
            }),
          ),
        ),
        ({ existing, newPeriod }) => {
          expect(detectsOverlap(existing, newPeriod)).toBe(false)
        },
      ),
      { numRuns: 100 },
    )
  })

  it('returns true for any two date ranges that share at least one day', () => {
    fc.assert(
      fc.property(
        // Generate two ranges that are guaranteed to overlap:
        // pick a shared day D, then extend each range to include D.
        fc.integer({ min: 100, max: 2000 }).chain((sharedDay) =>
          fc.integer({ min: 0, max: 50 }).chain((aBeforeShared) =>
            fc.integer({ min: 0, max: 50 }).chain((aAfterShared) =>
              fc.integer({ min: 0, max: 50 }).chain((bBeforeShared) =>
                fc.integer({ min: 0, max: 50 }).map((bAfterShared) => {
                  const existing = [{
                    start_date: dayToIso(sharedDay - aBeforeShared),
                    end_date: dayToIso(sharedDay + aAfterShared),
                  }]
                  const newPeriod = {
                    start_date: dayToIso(sharedDay - bBeforeShared),
                    end_date: dayToIso(sharedDay + bAfterShared),
                  }
                  return { existing, newPeriod }
                }),
              ),
            ),
          ),
        ),
        ({ existing, newPeriod }) => {
          expect(detectsOverlap(existing, newPeriod)).toBe(true)
        },
      ),
      { numRuns: 100 },
    )
  })

  it('returns true when the end_date of one period equals the start_date of another (adjacent = overlapping)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2000 }).chain((aStart) =>
          fc.integer({ min: 1, max: 500 }).map((aLen) => {
            const aEnd = aStart + aLen
            // New period starts exactly on aEnd → they share that day
            const bStart = aEnd
            const bEnd = bStart + aLen
            return {
              existing: [{ start_date: dayToIso(aStart), end_date: dayToIso(aEnd) }],
              newPeriod: { start_date: dayToIso(bStart), end_date: dayToIso(bEnd) },
            }
          }),
        ),
        ({ existing, newPeriod }) => {
          expect(detectsOverlap(existing, newPeriod)).toBe(true)
        },
      ),
      { numRuns: 100 },
    )
  })

  it('returns false when the existing list is empty', () => {
    fc.assert(
      fc.property(dateRangeArb, (newPeriod) => {
        expect(detectsOverlap([], newPeriod)).toBe(false)
      }),
      { numRuns: 100 },
    )
  })

  it('returns true when the new period is fully contained within an existing period', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }).chain((outerStart) =>
          fc.integer({ min: 2, max: 500 }).map((outerLen) => {
            const outerEnd = outerStart + outerLen
            // Inner period is strictly inside the outer
            const innerStart = outerStart + 1
            const innerEnd = outerEnd - 1
            return {
              existing: [{ start_date: dayToIso(outerStart), end_date: dayToIso(outerEnd) }],
              newPeriod: { start_date: dayToIso(innerStart), end_date: dayToIso(innerEnd) },
            }
          }),
        ),
        ({ existing, newPeriod }) => {
          expect(detectsOverlap(existing, newPeriod)).toBe(true)
        },
      ),
      { numRuns: 100 },
    )
  })
})
