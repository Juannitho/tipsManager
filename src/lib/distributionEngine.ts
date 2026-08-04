/**
 * Pure distribution engine — no Deno / Supabase dependencies.
 * Extracted from supabase/functions/confirm-distribution/index.ts so that
 * the calculation logic can be unit- and property-tested in Vitest.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Area {
  id: string
  name: string
  percentage: number
}

export interface RateConfig {
  employment_type: string
  base_multiplier: number
  leader_bonus_multiplier: number
}

export interface Employee {
  id: string
  full_name: string
  employment_type: string
  area_id: string
  is_leader: boolean
  is_active: boolean
}

export interface ShiftLog {
  employee_id: string
  hours_worked: number
}

export interface TipPool {
  total_amount: number
}

export interface CalcInput {
  payPeriodId: string
  employees: Employee[]
  shiftLogs: ShiftLog[]
  areas: Area[]
  rateConfigs: RateConfig[]
  tipPool: TipPool
}

export interface DistributionRow {
  pay_period_id: string
  employee_id: string
  employee_name: string
  /** Equals area.percentage */
  area_share: number
  /** Equals hours_worked */
  hours_share: number
  rate_multiplier: number
  gross_amount: number
  final_amount: number
  weighted_score: number
}

export interface CalcResult {
  rows: DistributionRow[]
  totalAmount: number
  warnings: string[]
}

// ---------------------------------------------------------------------------
// Computation
// ---------------------------------------------------------------------------

/**
 * Compute the weighted tip distribution for a pay period.
 *
 * Formula (per employee):
 *   rate_multiplier  = base_multiplier + (is_leader ? leader_bonus_multiplier : 0)
 *   weighted_score   = area.percentage × hours_worked × rate_multiplier
 *   gross_amount     = (weighted_score / total_weighted_score) × total_amount
 *   final_amount     = gross_amount rounded to 2 dp
 *
 * Any rounding remainder is added to the employee with the highest weighted_score.
 */
export function computeDistribution(input: CalcInput): CalcResult {
  const { payPeriodId, employees, shiftLogs, areas, rateConfigs, tipPool } = input

  const warnings: string[] = []

  // Build lookup maps
  const areaById = new Map<string, Area>(areas.map((a) => [a.id, a]))
  const rateByType = new Map<string, RateConfig>(
    rateConfigs.map((r) => [r.employment_type, r]),
  )
  const shiftByEmployee = new Map<string, ShiftLog>(
    shiftLogs.map((s) => [s.employee_id, s]),
  )

  // Filter to active employees that have a shift log entry
  const eligible = employees.filter((e) => e.is_active && shiftByEmployee.has(e.id))

  // Compute weighted scores for each eligible employee
  const scored: Array<DistributionRow> = []

  for (const emp of eligible) {
    const shift = shiftByEmployee.get(emp.id)!
    const area = areaById.get(emp.area_id)
    const rate = rateByType.get(emp.employment_type)

    if (!area) {
      warnings.push(
        `Employee "${emp.full_name}" (${emp.id}) has no matching area — skipped.`,
      )
      continue
    }
    if (!rate) {
      warnings.push(
        `Employee "${emp.full_name}" (${emp.id}) has no rate config for employment type "${emp.employment_type}" — skipped.`,
      )
      continue
    }

    const rateMultiplier =
      rate.base_multiplier + (emp.is_leader ? rate.leader_bonus_multiplier : 0)

    const weightedScore = area.percentage * shift.hours_worked * rateMultiplier

    scored.push({
      pay_period_id: payPeriodId,
      employee_id: emp.id,
      employee_name: emp.full_name,
      area_share: area.percentage,
      hours_share: shift.hours_worked,
      rate_multiplier: rateMultiplier,
      gross_amount: 0, // filled in below
      final_amount: 0, // filled in below
      weighted_score: weightedScore,
    })
  }

  const totalWeightedScore = scored.reduce((sum, r) => sum + r.weighted_score, 0)
  const totalAmount = tipPool.total_amount

  // Compute gross amounts (unrounded)
  const grossAmounts = scored.map(
    (r) => (r.weighted_score / totalWeightedScore) * totalAmount,
  )

  // Round each to 2 decimal places
  const roundedAmounts = grossAmounts.map((g) => Math.round(g * 100) / 100)

  // Distribute remainder to the employee with the highest weighted_score
  const roundedSum = roundedAmounts.reduce((s, a) => s + a, 0)
  const remainder = Math.round((totalAmount - roundedSum) * 100) / 100

  if (remainder !== 0 && scored.length > 0) {
    let maxIdx = 0
    for (let i = 1; i < scored.length; i++) {
      if (scored[i].weighted_score > scored[maxIdx].weighted_score) {
        maxIdx = i
      }
    }
    roundedAmounts[maxIdx] =
      Math.round((roundedAmounts[maxIdx] + remainder) * 100) / 100
  }

  // Populate final rows
  const rows: DistributionRow[] = scored.map((r, i) => ({
    ...r,
    gross_amount: Math.round(grossAmounts[i] * 100) / 100,
    final_amount: roundedAmounts[i],
  }))

  // Verify sum conservation (warn if outside ±$0.01 tolerance)
  const finalSum = rows.reduce((s, r) => s + r.final_amount, 0)
  const diff = Math.abs(Math.round((finalSum - totalAmount) * 100) / 100)
  if (diff > 0.01) {
    warnings.push(
      `Distribution sum (${finalSum.toFixed(2)}) differs from tip pool total (${totalAmount.toFixed(2)}) by ${diff.toFixed(2)}.`,
    )
  }

  return { rows, totalAmount, warnings }
}
