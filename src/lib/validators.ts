/**
 * Detects whether a new pay period date range overlaps with any existing pay period.
 * Two date ranges overlap if they share at least one day (inclusive on both ends).
 *
 * @param existing - Array of existing pay periods with start_date and end_date (ISO date strings)
 * @param newPeriod - The new pay period to check
 * @returns true if the new period overlaps with any existing period, false otherwise
 */
export function detectsOverlap(
  existing: { start_date: string; end_date: string }[],
  newPeriod: { start_date: string; end_date: string },
): boolean {
  const newStart = new Date(newPeriod.start_date).getTime()
  const newEnd = new Date(newPeriod.end_date).getTime()

  return existing.some((period) => {
    const existStart = new Date(period.start_date).getTime()
    const existEnd = new Date(period.end_date).getTime()
    // Two ranges [a,b] and [c,d] overlap iff a <= d AND c <= b
    return newStart <= existEnd && existStart <= newEnd
  })
}

/**
 * Validates that hours_worked is strictly greater than zero.
 * Rejects any value that is zero or negative.
 *
 * @param value - The hours_worked value to validate
 * @returns { valid: true } when value > 0, or { valid: false, error: string } otherwise
 */
export function validateHoursWorked(value: number): { valid: boolean; error?: string } {
  if (value > 0) {
    return { valid: true }
  }
  return {
    valid: false,
    error: 'hours_worked must be greater than zero',
  }
}

/**
 * Validates that total_amount is strictly greater than zero.
 * Rejects any value that is zero or negative.
 *
 * @param value - The total_amount value to validate
 * @returns { valid: true } when value > 0, or { valid: false, error: string } otherwise
 */
export function validateTipPoolAmount(value: number): { valid: boolean; error?: string } {
  if (value > 0) {
    return { valid: true }
  }
  return {
    valid: false,
    error: 'total_amount must be greater than zero',
  }
}

/**
 * Validates that an array of area percentage values sums to exactly 100.
 * Accepts a tolerance of ±0.01 for floating-point arithmetic.
 */
export function validateAreaPercentages(percentages: number[]): {
  valid: boolean
  total: number
  error?: string
} {
  const total = percentages.reduce((sum, p) => sum + p, 0)
  if (Math.abs(total - 100) <= 0.01) {
    return { valid: true, total: 100 }
  }
  return {
    valid: false,
    total,
    error: `Percentages total ${total.toFixed(2)}% — must equal 100%`,
  }
}

/**
 * Validates a single add/update without requiring the full 100% yet.
 * Blocks only when the new total would exceed 100%.
 */
export function validateAreaPercentageChange(
  existingPercentages: number[],
  newPercentage: number,
): { valid: boolean; total: number; remaining: number; error?: string } {
  const total = existingPercentages.reduce((sum, p) => sum + p, 0) + newPercentage

  if (total > 100 + 0.01) {
    return {
      valid: false,
      total,
      remaining: Math.max(0, 100 - total + newPercentage),
      error: `Percentages would total ${total.toFixed(2)}% — cannot exceed 100%`,
    }
  }

  return {
    valid: true,
    total,
    remaining: Math.max(0, 100 - total),
  }
}

export function sumAreaPercentages(percentages: number[]): number {
  return percentages.reduce((sum, p) => sum + p, 0)
}

export function remainingAreaPercentage(percentages: number[]): number {
  return Math.max(0, 100 - sumAreaPercentages(percentages))
}
