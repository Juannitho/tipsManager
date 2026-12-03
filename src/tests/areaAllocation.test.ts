/**
 * Feature: tips-management-system
 *
 * Property 10: Each area receives exactly its configured share of the tip pool
 * Validates: Requirements 3.5, 8.1, 8.2
 *
 * Regression: area.percentage was previously used as a per-employee weight
 * inside a single global pool, which made equal percentages cancel out
 * entirely — a 50/50 config paid out purely in proportion to weighted hours.
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  computeDistribution,
  type Area,
  type Employee,
  type RateConfig,
  type ShiftLog,
  type CalcInput,
} from '@/lib/distributionEngine'

const RATE_CONFIGS: RateConfig[] = [
  { employment_type: 'full_time', base_multiplier: 1.0, leader_bonus_multiplier: 0.2 },
  { employment_type: 'casual', base_multiplier: 1.0, leader_bonus_multiplier: 0.2 },
]

interface Staff {
  id: string
  areaId: string
  hours: number
  leader?: boolean
  type?: string
}

/** Build a CalcInput from a compact roster description. */
function buildInput(
  areas: Area[],
  staff: Staff[],
  totalAmount: number,
  opts: { inactive?: string[] } = {},
): CalcInput {
  const inactive = new Set(opts.inactive ?? [])
  const employees: Employee[] = staff.map((s) => ({
    id: s.id,
    full_name: s.id,
    employment_type: s.type ?? 'casual',
    area_id: s.areaId,
    is_leader: s.leader ?? false,
    is_active: !inactive.has(s.id),
  }))
  const shiftLogs: ShiftLog[] = staff.map((s) => ({
    employee_id: s.id,
    hours_worked: s.hours,
  }))
  return {
    payPeriodId: 'pp-test',
    employees,
    shiftLogs,
    areas,
    rateConfigs: RATE_CONFIGS,
    tipPool: { total_amount: totalAmount },
  }
}

/** Sum final_amount per area id. */
function totalsByArea(
  result: ReturnType<typeof computeDistribution>,
  staff: Staff[],
): Map<string, number> {
  const areaOf = new Map(staff.map((s) => [s.id, s.areaId]))
  const totals = new Map<string, number>()
  for (const row of result.rows) {
    const areaId = areaOf.get(row.employee_id)!
    totals.set(areaId, (totals.get(areaId) ?? 0) + row.final_amount)
  }
  return totals
}

describe('Property 10: each staffed area receives exactly its configured share', () => {
  it('splits 50/50 between kitchen and floor regardless of hours worked', () => {
    // The reported bug: kitchen is a bigger brigade on longer shifts, so under
    // the old formula it took ~75% of a pool configured as an even split.
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 50 },
      { id: 'floor', name: 'Floor', percentage: 50 },
    ]
    const staff: Staff[] = [
      { id: 'chefA', areaId: 'kitchen', hours: 9, leader: true, type: 'full_time' },
      { id: 'chefB', areaId: 'kitchen', hours: 9, type: 'full_time' },
      { id: 'chefC', areaId: 'kitchen', hours: 8, type: 'full_time' },
      { id: 'chefD', areaId: 'kitchen', hours: 8 },
      { id: 'chefE', areaId: 'kitchen', hours: 8 },
      { id: 'dishF', areaId: 'kitchen', hours: 7 },
      { id: 'waitG', areaId: 'floor', hours: 6, leader: true, type: 'full_time' },
      { id: 'waitH', areaId: 'floor', hours: 5 },
      { id: 'waitI', areaId: 'floor', hours: 5 },
    ]

    const result = computeDistribution(buildInput(areas, staff, 2000))
    const totals = totalsByArea(result, staff)

    expect(totals.get('kitchen')).toBeCloseTo(1000, 2)
    expect(totals.get('floor')).toBeCloseTo(1000, 2)
  })

  it('honours an uneven configured split', () => {
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 30 },
      { id: 'floor', name: 'Floor', percentage: 70 },
    ]
    const staff: Staff[] = [
      { id: 'chefA', areaId: 'kitchen', hours: 10 },
      { id: 'chefB', areaId: 'kitchen', hours: 10 },
      { id: 'waitG', areaId: 'floor', hours: 4 },
    ]

    const result = computeDistribution(buildInput(areas, staff, 1000))
    const totals = totalsByArea(result, staff)

    expect(totals.get('kitchen')).toBeCloseTo(300, 2)
    expect(totals.get('floor')).toBeCloseTo(700, 2)
  })

  it('splits within an area in proportion to hours times rate multiplier', () => {
    const areas: Area[] = [{ id: 'floor', name: 'Floor', percentage: 100 }]
    const staff: Staff[] = [
      // weight 10 * 1.2 = 12
      { id: 'leadG', areaId: 'floor', hours: 10, leader: true, type: 'full_time' },
      // weight 6 * 1.0 = 6
      { id: 'waitH', areaId: 'floor', hours: 6, type: 'full_time' },
    ]

    const result = computeDistribution(buildInput(areas, staff, 900))
    const byId = new Map(result.rows.map((r) => [r.employee_id, r.final_amount]))

    // 12/18 and 6/18 of 900
    expect(byId.get('leadG')).toBeCloseTo(600, 2)
    expect(byId.get('waitH')).toBeCloseTo(300, 2)
  })

  it('re-normalizes an unstaffed area share across the areas that do have staff', () => {
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 50 },
      { id: 'floor', name: 'Floor', percentage: 30 },
      { id: 'bar', name: 'Bar', percentage: 20 },
    ]
    // Bar has nobody rostered — its 20% must be shared 50:30 between the others.
    // Kitchen deliberately out-works floor 20:2 so that re-normalizing by
    // percentage gives a different answer from weighting by hours.
    const staff: Staff[] = [
      { id: 'chefA', areaId: 'kitchen', hours: 10 },
      { id: 'chefB', areaId: 'kitchen', hours: 10 },
      { id: 'waitG', areaId: 'floor', hours: 2 },
    ]

    const result = computeDistribution(buildInput(areas, staff, 1000))
    const totals = totalsByArea(result, staff)

    expect(totals.get('bar')).toBeUndefined()
    expect(totals.get('kitchen')).toBeCloseTo(625, 2) // 50/80 of 1000
    expect(totals.get('floor')).toBeCloseTo(375, 2) // 30/80 of 1000
  })

  it('re-normalizes when an area is left with only inactive staff', () => {
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 40 },
      { id: 'floor', name: 'Floor', percentage: 40 },
      { id: 'bar', name: 'Bar', percentage: 20 },
    ]
    // Floor's only staff member is inactive, so floor drops out and its 40%
    // is shared 40:20 between kitchen and bar.
    const staff: Staff[] = [
      { id: 'chefA', areaId: 'kitchen', hours: 10 },
      { id: 'chefB', areaId: 'kitchen', hours: 10 },
      { id: 'waitG', areaId: 'floor', hours: 8 },
      { id: 'barH', areaId: 'bar', hours: 1 },
    ]

    const result = computeDistribution(
      buildInput(areas, staff, 1000, { inactive: ['waitG'] }),
    )
    const totals = totalsByArea(result, staff)

    expect(totals.get('floor')).toBeUndefined()
    expect(totals.get('kitchen')).toBeCloseTo(666.67, 2) // 40/60 of 1000
    expect(totals.get('bar')).toBeCloseTo(333.33, 2) // 20/60 of 1000
  })

  it('pays out the whole pool with no stranded remainder', () => {
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 50 },
      { id: 'floor', name: 'Floor', percentage: 50 },
    ]
    // 3 and 7 staff with awkward hours — forces rounding in both areas.
    const staff: Staff[] = [
      { id: 'k1', areaId: 'kitchen', hours: 7.3 },
      { id: 'k2', areaId: 'kitchen', hours: 6.1 },
      { id: 'k3', areaId: 'kitchen', hours: 5.9 },
      { id: 'f1', areaId: 'floor', hours: 4.7 },
      { id: 'f2', areaId: 'floor', hours: 4.3 },
      { id: 'f3', areaId: 'floor', hours: 3.9 },
      { id: 'f4', areaId: 'floor', hours: 3.1 },
      { id: 'f5', areaId: 'floor', hours: 2.7 },
      { id: 'f6', areaId: 'floor', hours: 2.3 },
      { id: 'f7', areaId: 'floor', hours: 1.9 },
    ]

    const result = computeDistribution(buildInput(areas, staff, 1234.57))
    const sum = result.rows.reduce((s, r) => s + r.final_amount, 0)

    expect(Math.round(sum * 100) / 100).toBe(1234.57)
    expect(result.warnings).toEqual([])
  })

  it('keeps each area exact to the cent after rounding', () => {
    const areas: Area[] = [
      { id: 'kitchen', name: 'Kitchen', percentage: 50 },
      { id: 'floor', name: 'Floor', percentage: 50 },
    ]
    const staff: Staff[] = [
      { id: 'k1', areaId: 'kitchen', hours: 7.3 },
      { id: 'k2', areaId: 'kitchen', hours: 6.1 },
      { id: 'k3', areaId: 'kitchen', hours: 5.9 },
      { id: 'f1', areaId: 'floor', hours: 4.7 },
      { id: 'f2', areaId: 'floor', hours: 4.3 },
      { id: 'f3', areaId: 'floor', hours: 3.9 },
    ]

    const result = computeDistribution(buildInput(areas, staff, 1000.03))
    const totals = totalsByArea(result, staff)

    // 1000.03 can't split evenly; one area absorbs the odd cent.
    const kitchen = totals.get('kitchen')!
    const floor = totals.get('floor')!
    expect(Math.round((kitchen + floor) * 100) / 100).toBe(1000.03)
    expect(Math.abs(kitchen - floor)).toBeLessThanOrEqual(0.01)
  })

  it('holds for any roster: every staffed area gets its re-normalized share', () => {
    fc.assert(
      fc.property(
        // 2–4 areas with positive percentages, 1–12 staff spread across them
        fc.array(fc.double({ min: 1, max: 100, noNaN: true }), {
          minLength: 2,
          maxLength: 4,
        }),
        fc.array(
          fc.record({
            areaIdx: fc.nat({ max: 3 }),
            hours: fc.double({ min: 0.5, max: 24, noNaN: true }),
            leader: fc.boolean(),
            type: fc.constantFrom('full_time', 'casual'),
          }),
          { minLength: 1, maxLength: 12 },
        ),
        fc.double({ min: 10, max: 100000, noNaN: true }),
        (rawPcts, rawStaff, rawTotal) => {
          const pctSum = rawPcts.reduce((s, v) => s + v, 0)
          const areas: Area[] = rawPcts.map((v, i) => ({
            id: `a${i}`,
            name: `Area ${i}`,
            percentage: (v / pctSum) * 100,
          }))
          const staff: Staff[] = rawStaff
            .filter((s) => s.areaIdx < areas.length)
            .map((s, i) => ({
              id: `e${i}`,
              areaId: `a${s.areaIdx}`,
              hours: s.hours,
              leader: s.leader,
              type: s.type,
            }))
          fc.pre(staff.length > 0)

          const totalAmount = Math.round(rawTotal * 100) / 100
          const result = computeDistribution(buildInput(areas, staff, totalAmount))
          const totals = totalsByArea(result, staff)

          // Only areas with staff participate, and they share 100% between them.
          const staffedPctSum = areas
            .filter((a) => staff.some((s) => s.areaId === a.id))
            .reduce((s, a) => s + a.percentage, 0)

          for (const area of areas) {
            const hasStaff = staff.some((s) => s.areaId === area.id)
            if (!hasStaff) {
              expect(totals.get(area.id)).toBeUndefined()
              continue
            }
            const expected = (area.percentage / staffedPctSum) * totalAmount
            // Allow a cent per employee for rounding settlement, plus a
            // floating-point epsilon so the comparison isn't knife-edge.
            const tolerance = 0.01 * staff.length + 0.01 + 1e-9
            expect(Math.abs(totals.get(area.id)! - expected)).toBeLessThanOrEqual(
              tolerance,
            )
          }
        },
      ),
      { numRuns: 200 },
    )
  })
})
