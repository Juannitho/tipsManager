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
  /**
   * Within-area weight: hours_worked × rate_multiplier.
   * Preview-only — stripped before persistence. Area percentage is deliberately
   * NOT part of this, because it allocates the pool between areas rather than
   * weighting employees against each other.
   */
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
 * The split happens in two stages, so that each area actually receives its
 * configured percentage of the pool:
 *
 *   Stage 1 — allocate the pool between areas:
 *     area_pool = total_amount × (area.percentage / staffed_percentage_total)
 *
 *   Stage 2 — split each area's pool between that area's staff:
 *     rate_multiplier = base_multiplier + (is_leader ? leader_bonus_multiplier : 0)
 *     weighted_score  = hours_worked × rate_multiplier
 *     gross_amount    = (weighted_score / area_weighted_total) × area_pool
 *     final_amount    = gross_amount rounded to 2 dp
 *
 * Only areas with at least one eligible employee take part in stage 1, and
 * their percentages are re-normalized to 100%. An area nobody worked therefore
 * has its share shared out across the staffed areas in proportion to their own
 * percentages, rather than stranding that money unpaid.
 *
 * Rounding is settled per area — each area's rows sum to its allocated pool
 * exactly, and the areas together sum to total_amount exactly — with any odd
 * cent going to the highest-weighted employee of the area (and the largest area
 * pool at the area level).
 *
 * NOTE: area.percentage must not be folded into weighted_score. Doing so makes
 * it cancel out of the between-area ratio whenever percentages are equal, so a
 * 50/50 config silently pays out purely in proportion to hours worked.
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

  // Compute weighted scores for each eligible employee.
  // Each employee's area id is kept in a parallel array (rather than on the
  // row) so we can group by area below without polluting the persisted shape.
  const scored: DistributionRow[] = []
  const scoredAreaIds: string[] = []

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

    // Within-area weight only — area.percentage is applied in stage 1.
    const weightedScore = shift.hours_worked * rateMultiplier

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
    scoredAreaIds.push(area.id)
  }

  const totalAmount = tipPool.total_amount
  const round2 = (n: number) => Math.round(n * 100) / 100

  // -------------------------------------------------------------------------
  // Stage 1 — allocate the pool between the areas that actually have staff
  // -------------------------------------------------------------------------

  // Group employee indices by area, preserving first-seen area order
  const staffedAreaIds: string[] = []
  const indicesByArea = new Map<string, number[]>()
  for (let i = 0; i < scored.length; i++) {
    const areaId = scoredAreaIds[i]
    let bucket = indicesByArea.get(areaId)
    if (!bucket) {
      bucket = []
      indicesByArea.set(areaId, bucket)
      staffedAreaIds.push(areaId)
    }
    bucket.push(i)
  }

  // Re-normalize over staffed areas only, so an unstaffed area's share is
  // shared out instead of left unpaid
  const staffedPctTotal = staffedAreaIds.reduce(
    (sum, id) => sum + areaById.get(id)!.percentage,
    0,
  )

  const unstaffedAreas = areas.filter((a) => !indicesByArea.has(a.id))
  if (unstaffedAreas.length > 0 && staffedAreaIds.length > 0) {
    warnings.push(
      `No eligible staff in ${unstaffedAreas
        .map((a) => `"${a.name}"`)
        .join(', ')} — their share was re-distributed across the staffed areas.`,
    )
  }

  const areaPools = staffedAreaIds.map((id) =>
    staffedPctTotal > 0
      ? round2((areaById.get(id)!.percentage / staffedPctTotal) * totalAmount)
      : // Degenerate config: every staffed area is set to 0%. Split evenly
        // rather than divide by zero.
        round2(totalAmount / staffedAreaIds.length),
  )

  if (staffedPctTotal <= 0 && staffedAreaIds.length > 0) {
    warnings.push(
      'Every area with staff is configured at 0% — the pool was split evenly between them.',
    )
  }

  // Settle area-level rounding drift into the largest pool so the areas
  // together sum to total_amount exactly
  if (areaPools.length > 0) {
    const poolDrift = round2(totalAmount - areaPools.reduce((s, p) => s + p, 0))
    if (poolDrift !== 0) {
      let maxIdx = 0
      for (let i = 1; i < areaPools.length; i++) {
        if (areaPools[i] > areaPools[maxIdx]) maxIdx = i
      }
      areaPools[maxIdx] = round2(areaPools[maxIdx] + poolDrift)
    }
  }

  // -------------------------------------------------------------------------
  // Stage 2 — split each area's pool between that area's staff
  // -------------------------------------------------------------------------

  const grossAmounts = new Array<number>(scored.length).fill(0)
  const roundedAmounts = new Array<number>(scored.length).fill(0)

  staffedAreaIds.forEach((areaId, areaIdx) => {
    const indices = indicesByArea.get(areaId)!
    const areaPool = areaPools[areaIdx]
    const areaWeightTotal = indices.reduce((s, i) => s + scored[i].weighted_score, 0)

    for (const i of indices) {
      grossAmounts[i] =
        areaWeightTotal > 0
          ? (scored[i].weighted_score / areaWeightTotal) * areaPool
          : // Nobody in the area logged billable weight (zero hours or zero
            // multiplier) — share the area pool equally.
            areaPool / indices.length
      roundedAmounts[i] = round2(grossAmounts[i])
    }

    // Settle this area's rounding remainder on its highest-weighted employee,
    // so the area's rows sum to its pool exactly
    const areaRoundedSum = indices.reduce((s, i) => s + roundedAmounts[i], 0)
    const remainder = round2(areaPool - areaRoundedSum)
    if (remainder !== 0) {
      let maxIdx = indices[0]
      for (const i of indices) {
        if (scored[i].weighted_score > scored[maxIdx].weighted_score) maxIdx = i
      }
      roundedAmounts[maxIdx] = round2(roundedAmounts[maxIdx] + remainder)
    }
  })

  // Populate final rows
  const rows: DistributionRow[] = scored.map((r, i) => ({
    ...r,
    gross_amount: round2(grossAmounts[i]),
    final_amount: roundedAmounts[i],
  }))

  // Verify sum conservation (warn if outside ±$0.01 tolerance)
  const finalSum = rows.reduce((s, r) => s + r.final_amount, 0)
  const diff = Math.abs(round2(finalSum - totalAmount))
  if (diff > 0.01) {
    warnings.push(
      `Distribution sum (${finalSum.toFixed(2)}) differs from tip pool total (${totalAmount.toFixed(2)}) by ${diff.toFixed(2)}.`,
    )
  }

  return { rows, totalAmount, warnings }
}
