import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { computeDistribution } from '@/lib/distributionEngine'
import type { Distribution } from '@/types/database'

// DistributionRow mirrors the shape returned for each employee in preview/confirm UI
export interface DistributionRow {
  pay_period_id: string
  employee_id: string
  employee_name: string
  area_share: number
  hours_share: number
  rate_multiplier: number
  gross_amount: number
  final_amount: number
}

export interface DistributionResult {
  rows: DistributionRow[]
  totalAmount: number
  warnings: string[]
}

interface DistributionInput {
  payPeriodId: string
}

function mapRpcMissingError(message: string): string | null {
  if (
    message.includes('confirm_distribution') &&
    (message.includes('does not exist') || message.includes('Could not find'))
  ) {
    return (
      'Database function confirm_distribution is not installed. ' +
      'Run supabase/migrations/005_confirm_distribution_rpc.sql in the Supabase SQL editor.'
    )
  }
  return null
}

function toConfirmRows(rows: DistributionRow[]) {
  return rows.map((row) => ({
    employee_id: row.employee_id,
    area_share: row.area_share,
    hours_share: row.hours_share,
    rate_multiplier: row.rate_multiplier,
    gross_amount: row.gross_amount,
    final_amount: row.final_amount,
  }))
}

async function fetchDistributionInputs(payPeriodId: string) {
  const payPeriodResult = await supabase
    .from('pay_periods')
    .select('id, status, restaurant_id')
    .eq('id', payPeriodId)
    .single()

  if (payPeriodResult.error || !payPeriodResult.data) {
    throw new Error(
      `Pay period not found: ${payPeriodResult.error?.message ?? 'unknown error'}`,
    )
  }

  const restaurantId = payPeriodResult.data.restaurant_id

  const [tipPoolResult, shiftLogsResult, employeesResult, areasResult, rateConfigResult] =
    await Promise.all([
      supabase
        .from('tip_pools')
        .select('total_amount')
        .eq('pay_period_id', payPeriodId)
        .single(),
      supabase
        .from('shift_logs')
        .select('employee_id, hours_worked')
        .eq('pay_period_id', payPeriodId),
      supabase
        .from('employees')
        .select('id, full_name, employment_type, area_id, is_leader, is_active')
        .eq('restaurant_id', restaurantId)
        .eq('is_active', true),
      supabase.from('areas').select('id, name, percentage').eq('restaurant_id', restaurantId),
      supabase
        .from('rate_config')
        .select('employment_type, base_multiplier, leader_bonus_multiplier')
        .eq('restaurant_id', restaurantId),
    ])

  if (tipPoolResult.error || !tipPoolResult.data) {
    throw new Error(
      `Tip pool not found for pay period: ${tipPoolResult.error?.message ?? 'save a tip pool first'}`,
    )
  }
  if (shiftLogsResult.error) {
    throw new Error(`Failed to fetch shift logs: ${shiftLogsResult.error.message}`)
  }
  if (employeesResult.error) {
    throw new Error(`Failed to fetch employees: ${employeesResult.error.message}`)
  }
  if (areasResult.error) {
    throw new Error(`Failed to fetch areas: ${areasResult.error.message}`)
  }
  if (rateConfigResult.error) {
    throw new Error(`Failed to fetch rate config: ${rateConfigResult.error.message}`)
  }

  const shiftLogs = shiftLogsResult.data ?? []
  const employees = employeesResult.data ?? []
  const shiftEmployeeIds = new Set(shiftLogs.map((s) => s.employee_id))
  const activeEmployeesWithShifts = employees.filter(
    (e) => e.is_active && shiftEmployeeIds.has(e.id),
  )

  if (activeEmployeesWithShifts.length === 0) {
    throw new Error(
      'No active employees with shift log entries found for this pay period. ' +
        'Please add shift logs before running the distribution.',
    )
  }

  return {
    payPeriod: payPeriodResult.data,
    tipPool: tipPoolResult.data,
    shiftLogs,
    employees,
    areas: areasResult.data ?? [],
    rateConfigs: rateConfigResult.data ?? [],
  }
}

/**
 * Computes distribution preview client-side using the same engine as the Edge Function.
 * Avoids requiring a deployed Edge Function for read-only preview.
 * Validates: Requirements 8.3, 8.5
 */
export async function previewDistribution(
  input: DistributionInput,
): Promise<DistributionResult> {
  const inputs = await fetchDistributionInputs(input.payPeriodId)

  const { rows, totalAmount, warnings } = computeDistribution({
    payPeriodId: input.payPeriodId,
    employees: inputs.employees,
    shiftLogs: inputs.shiftLogs,
    areas: inputs.areas,
    rateConfigs: inputs.rateConfigs,
    tipPool: inputs.tipPool,
  })

  return {
    rows: rows.map(({ weighted_score: _weightedScore, ...row }) => row),
    totalAmount,
    warnings,
  }
}

/**
 * Confirms distribution via Postgres RPC (recomputes rows, then writes atomically).
 * Falls back from Edge Function when it is not deployed.
 * Validates: Requirements 8.3, 8.5
 */
export async function confirmDistribution(
  input: DistributionInput,
): Promise<void> {
  const preview = await previewDistribution(input)
  const rowsPayload = toConfirmRows(preview.rows)

  const { error: rpcError } = await supabase.rpc('confirm_distribution', {
    p_pay_period_id: input.payPeriodId,
    p_rows: rowsPayload,
  })

  if (!rpcError) {
    return
  }

  const rpcHint = mapRpcMissingError(rpcError.message)
  if (rpcHint) {
    throw new Error(rpcHint)
  }

  // Legacy path: deployed Edge Function (optional)
  const { error: fnError } = await supabase.functions.invoke('confirm-distribution', {
    body: { payPeriodId: input.payPeriodId, preview: false },
  })

  if (!fnError) {
    return
  }

  throw new Error(rpcError.message ?? fnError.message ?? 'Failed to confirm distribution')
}

/**
 * Fetches confirmed distribution rows for a closed pay period from the DB.
 * Validates: Requirements 8.3
 */
export function useDistributions(payPeriodId: string) {
  return useQuery<Distribution[]>({
    queryKey: ['distributions', payPeriodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('distributions')
        .select('*')
        .eq('pay_period_id', payPeriodId)
        .order('final_amount', { ascending: false })
      if (error) throw error
      return data
    },
    enabled: !!payPeriodId,
  })
}
