/**
 * Feature: tips-management-system
 *
 * Property 8: Distribution engine formula correctness and completeness
 * Validates: Requirements 8.1, 8.2
 *
 * Property 9: Distribution sum conservation
 * Validates: Requirements 8.4
 *
 * Property 1: Inactive employees are excluded from distribution
 * Validates: Requirements 2.3, 8.1
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  computeDistribution,
  type Area,
  type RateConfig,
  type Employee,
  type ShiftLog,
  type CalcInput,
} from '@/lib/distributionEngine'

// ---------------------------------------------------------------------------
// Arbitraries (generators)
// ---------------------------------------------------------------------------

/** Generate a UUID-like string */
const arbId = fc.uuid()

/** Employment types supported by the system */
const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'casual'] as const
type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]

/** Generate a single area with a given id and percentage */
function arbArea(id: string, percentage: number): fc.Arbitrary<Area> {
  return fc.record({
    id: fc.constant(id),
    name: fc.string({ minLength: 1, maxLength: 20 }),
    percentage: fc.constant(percentage),
  })
}

/** Generate a RateConfig for a given employment type */
function arbRateConfig(employmentType: EmploymentType): fc.Arbitrary<RateConfig> {
  return fc.record({
    employment_type: fc.constant(employmentType),
    base_multiplier: fc.double({ min: 0.1, max: 5.0, noNaN: true }),
    leader_bonus_multiplier: fc.double({ min: 0.0, max: 3.0, noNaN: true }),
  })
}

/**
 * Generate a valid CalcInput:
 * - 1–5 active employees, each with a shift log
 * - Area percentages that sum to exactly 100
 * - Rate configs for all employment types used
 * - Positive tip pool total
 */
const arbValidCalcInput: fc.Arbitrary<CalcInput> = fc
  .integer({ min: 1, max: 5 })
  .chain((numEmployees) => {
    // Generate area IDs and percentages that sum to 100
    return fc
      .array(fc.double({ min: 0.01, max: 100, noNaN: true }), {
        minLength: numEmployees,
        maxLength: numEmployees,
      })
      .chain((rawPercentages) => {
        const rawSum = rawPercentages.reduce((s, v) => s + v, 0)
        // Scale to sum to exactly 100
        const percentages = rawPercentages.map((v) => (v / rawSum) * 100)

        return fc
          .array(arbId, { minLength: numEmployees, maxLength: numEmployees })
          .chain((areaIds) => {
            // Build areas
            const areasArb = fc.tuple(
              ...areaIds.map((id, i) => arbArea(id, percentages[i])),
            )

            // Build employees — each assigned to one of the areas
            const employeesArb = fc.array(
              fc
                .record({
                  id: arbId,
                  full_name: fc.string({ minLength: 1, maxLength: 30 }),
                  employment_type: fc.constantFrom(...EMPLOYMENT_TYPES),
                  area_id: fc.constantFrom(...areaIds),
                  is_leader: fc.boolean(),
                  is_active: fc.constant(true), // all active for valid input
                })
                .map((e) => e as Employee),
              { minLength: 1, maxLength: numEmployees },
            )

            return fc.tuple(areasArb, employeesArb).chain(([areas, employees]) => {
              // Build shift logs for every employee
              const shiftLogsArb = fc.tuple(
                ...employees.map((emp) =>
                  fc.record({
                    employee_id: fc.constant(emp.id),
                    hours_worked: fc.double({ min: 0.5, max: 24, noNaN: true }),
                  }),
                ),
              )

              // Build rate configs for all employment types used
              const usedTypes = [
                ...new Set(employees.map((e) => e.employment_type as EmploymentType)),
              ]
              const rateConfigsArb = fc.tuple(
                ...usedTypes.map((t) => arbRateConfig(t)),
              )

              return fc.tuple(shiftLogsArb, rateConfigsArb).chain(
                ([shiftLogs, rateConfigs]) =>
                  fc.record({
                    payPeriodId: arbId,
                    employees: fc.constant(employees),
                    shiftLogs: fc.constant(shiftLogs as ShiftLog[]),
                    areas: fc.constant(areas as Area[]),
                    rateConfigs: fc.constant(rateConfigs as RateConfig[]),
                    tipPool: fc.record({
                      total_amount: fc.double({ min: 1, max: 100_000, noNaN: true }),
                    }),
                  }),
              )
            })
          })
      })
  })

// ---------------------------------------------------------------------------
// Property 8: Distribution engine formula correctness and completeness
// Validates: Requirements 8.1, 8.2
// ---------------------------------------------------------------------------

describe('Property 8: Distribution engine formula correctness and completeness', () => {
  it('each result row contains all required intermediate fields', () => {
    fc.assert(
      fc.property(arbValidCalcInput, (input) => {
        const { rows } = computeDistribution(input)

        for (const row of rows) {
          // All intermediate fields must be present and finite numbers
          expect(typeof row.area_share).toBe('number')
          expect(isFinite(row.area_share)).toBe(true)

          expect(typeof row.hours_share).toBe('number')
          expect(isFinite(row.hours_share)).toBe(true)

          expect(typeof row.rate_multiplier).toBe('number')
          expect(isFinite(row.rate_multiplier)).toBe(true)

          expect(typeof row.gross_amount).toBe('number')
          expect(isFinite(row.gross_amount)).toBe(true)

          expect(typeof row.final_amount).toBe('number')
          expect(isFinite(row.final_amount)).toBe(true)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('area_share equals the area percentage for each employee', () => {
    fc.assert(
      fc.property(arbValidCalcInput, (input) => {
        const areaById = new Map(input.areas.map((a) => [a.id, a]))
        const empById = new Map(input.employees.map((e) => [e.id, e]))
        const { rows } = computeDistribution(input)

        for (const row of rows) {
          const emp = empById.get(row.employee_id)!
          const area = areaById.get(emp.area_id)!
          expect(row.area_share).toBeCloseTo(area.percentage, 10)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('hours_share equals the employee hours_worked', () => {
    fc.assert(
      fc.property(arbValidCalcInput, (input) => {
        const shiftByEmp = new Map(input.shiftLogs.map((s) => [s.employee_id, s]))
        const { rows } = computeDistribution(input)

        for (const row of rows) {
          const shift = shiftByEmp.get(row.employee_id)!
          expect(row.hours_share).toBeCloseTo(shift.hours_worked, 10)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('rate_multiplier equals base_multiplier + leader_bonus for leaders, base_multiplier for non-leaders', () => {
    fc.assert(
      fc.property(arbValidCalcInput, (input) => {
        const empById = new Map(input.employees.map((e) => [e.id, e]))
        const rateByType = new Map(input.rateConfigs.map((r) => [r.employment_type, r]))
        const { rows } = computeDistribution(input)

        for (const row of rows) {
          const emp = empById.get(row.employee_id)!
          const rate = rateByType.get(emp.employment_type)!

          const expectedMultiplier = emp.is_leader
            ? rate.base_multiplier + rate.leader_bonus_multiplier
            : rate.base_multiplier

          expect(row.rate_multiplier).toBeCloseTo(expectedMultiplier, 10)
        }
      }),
      { numRuns: 100 },
    )
  })
})

// ---------------------------------------------------------------------------
// Property 9: Distribution sum conservation
// Validates: Requirements 8.4
// ---------------------------------------------------------------------------

describe('Property 9: Distribution sum conservation', () => {
  it('sum of all final_amount values equals tip pool total_amount within ±$0.01', () => {
    fc.assert(
      fc.property(arbValidCalcInput, (input) => {
        const { rows, totalAmount } = computeDistribution(input)

        const finalSum = rows.reduce((s, r) => s + r.final_amount, 0)
        const diff = Math.abs(finalSum - totalAmount)

        expect(diff).toBeLessThanOrEqual(0.01)
      }),
      { numRuns: 100 },
    )
  })

  it('sum conservation holds for a single employee (trivial case)', () => {
    const input: CalcInput = {
      payPeriodId: 'pp-1',
      employees: [
        {
          id: 'e-1',
          full_name: 'Alice',
          employment_type: 'full_time',
          area_id: 'a-1',
          is_leader: false,
          is_active: true,
        },
      ],
      shiftLogs: [{ employee_id: 'e-1', hours_worked: 8 }],
      areas: [{ id: 'a-1', name: 'Floor', percentage: 100 }],
      rateConfigs: [
        { employment_type: 'full_time', base_multiplier: 1.0, leader_bonus_multiplier: 0.5 },
      ],
      tipPool: { total_amount: 500 },
    }

    const { rows, totalAmount } = computeDistribution(input)
    expect(rows).toHaveLength(1)
    expect(Math.abs(rows[0].final_amount - totalAmount)).toBeLessThanOrEqual(0.01)
  })
})

// ---------------------------------------------------------------------------
// Property 1: Inactive employees are excluded from distribution
// Validates: Requirements 2.3, 8.1
// ---------------------------------------------------------------------------

describe('Property 1: Inactive employees are excluded from distribution', () => {
  /**
   * Generator that produces a CalcInput with a mix of active and inactive
   * employees. At least one employee is active and has a shift log.
   */
  const arbMixedActiveInput: fc.Arbitrary<CalcInput> = fc
    .integer({ min: 1, max: 4 })
    .chain((numActive) =>
      fc.integer({ min: 0, max: 4 }).chain((numInactive) => {
        const totalEmployees = numActive + numInactive

        // Single area covering 100%
        const areaId = 'area-fixed'
        const area: Area = { id: areaId, name: 'Floor', percentage: 100 }

        // Rate config for full_time
        const rateConfig: RateConfig = {
          employment_type: 'full_time',
          base_multiplier: 1.0,
          leader_bonus_multiplier: 0.5,
        }

        // Generate employee IDs
        return fc
          .array(arbId, { minLength: totalEmployees, maxLength: totalEmployees })
          .chain((ids) => {
            const activeIds = ids.slice(0, numActive)
            const inactiveIds = ids.slice(numActive)

            const activeEmployees: Employee[] = activeIds.map((id) => ({
              id,
              full_name: `Active-${id.slice(0, 4)}`,
              employment_type: 'full_time',
              area_id: areaId,
              is_leader: false,
              is_active: true,
            }))

            const inactiveEmployees: Employee[] = inactiveIds.map((id) => ({
              id,
              full_name: `Inactive-${id.slice(0, 4)}`,
              employment_type: 'full_time',
              area_id: areaId,
              is_leader: false,
              is_active: false,
            }))

            const allEmployees = [...activeEmployees, ...inactiveEmployees]

            // Shift logs for ALL employees (active and inactive)
            const shiftLogs: ShiftLog[] = allEmployees.map((e) => ({
              employee_id: e.id,
              hours_worked: 8,
            }))

            return fc.record({
              payPeriodId: arbId,
              employees: fc.constant(allEmployees),
              shiftLogs: fc.constant(shiftLogs),
              areas: fc.constant([area]),
              rateConfigs: fc.constant([rateConfig]),
              tipPool: fc.record({
                total_amount: fc.double({ min: 1, max: 10_000, noNaN: true }),
              }),
            })
          })
      }),
    )

  it('result rows only contain active employees', () => {
    fc.assert(
      fc.property(arbMixedActiveInput, (input) => {
        const inactiveIds = new Set(
          input.employees.filter((e) => !e.is_active).map((e) => e.id),
        )

        const { rows } = computeDistribution(input)

        for (const row of rows) {
          expect(inactiveIds.has(row.employee_id)).toBe(false)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('result rows contain all active employees that have shift logs', () => {
    fc.assert(
      fc.property(arbMixedActiveInput, (input) => {
        const shiftEmployeeIds = new Set(input.shiftLogs.map((s) => s.employee_id))
        const expectedIds = new Set(
          input.employees
            .filter((e) => e.is_active && shiftEmployeeIds.has(e.id))
            .map((e) => e.id),
        )

        const { rows } = computeDistribution(input)
        const resultIds = new Set(rows.map((r) => r.employee_id))

        for (const id of expectedIds) {
          expect(resultIds.has(id)).toBe(true)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('an employee with is_active=false is excluded even when they have a shift log', () => {
    // Concrete example: one active, one inactive, both have shift logs
    const input: CalcInput = {
      payPeriodId: 'pp-test',
      employees: [
        {
          id: 'active-1',
          full_name: 'Alice',
          employment_type: 'full_time',
          area_id: 'area-1',
          is_leader: false,
          is_active: true,
        },
        {
          id: 'inactive-1',
          full_name: 'Bob',
          employment_type: 'full_time',
          area_id: 'area-1',
          is_leader: false,
          is_active: false,
        },
      ],
      shiftLogs: [
        { employee_id: 'active-1', hours_worked: 8 },
        { employee_id: 'inactive-1', hours_worked: 8 },
      ],
      areas: [{ id: 'area-1', name: 'Floor', percentage: 100 }],
      rateConfigs: [
        { employment_type: 'full_time', base_multiplier: 1.0, leader_bonus_multiplier: 0.5 },
      ],
      tipPool: { total_amount: 200 },
    }

    const { rows } = computeDistribution(input)

    expect(rows).toHaveLength(1)
    expect(rows[0].employee_id).toBe('active-1')
    expect(rows.find((r) => r.employee_id === 'inactive-1')).toBeUndefined()
  })
})
