import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'
import type { PayPeriod } from '@/types/database'

export interface DashboardSummary {
  activeEmployeeCount: number
  openPayPeriodCount: number
  lastDistributionTotal: number | null
}

export interface OpenPeriodWorkflow {
  open: PayPeriod | null
  shiftCount: number
  totalHours: number
  poolTotal: number
}

/**
 * Fetches dashboard summary data in parallel:
 * - Active employee count (employees where is_active = true)
 * - Open pay period count (pay_periods where status = 'open')
 * - Most recent distribution total (sum of final_amount for the most recently confirmed pay period)
 *
 * Validates: Requirements 10.1
 */
export function useDashboardSummary() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<DashboardSummary>({
    queryKey: ['dashboard_summary', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const [employeesResult, payPeriodsResult, distributionsResult] =
        await Promise.all([
          supabase
            .from('employees')
            .select('id', { count: 'exact', head: true })
            .eq('restaurant_id', restaurantId!)
            .eq('is_active', true),

          supabase
            .from('pay_periods')
            .select('id', { count: 'exact', head: true })
            .eq('restaurant_id', restaurantId!)
            .eq('status', 'open'),

          supabase
            .from('distributions')
            .select('pay_period_id, final_amount, confirmed_at, pay_periods!inner(restaurant_id)')
            .eq('pay_periods.restaurant_id', restaurantId!)
            .not('confirmed_at', 'is', null)
            .order('confirmed_at', { ascending: false }),
        ])

      if (employeesResult.error) throw employeesResult.error
      if (payPeriodsResult.error) throw payPeriodsResult.error
      if (distributionsResult.error) throw distributionsResult.error

      let lastDistributionTotal: number | null = null
      const distributions = distributionsResult.data ?? []

      if (distributions.length > 0) {
        const mostRecentConfirmedAt = distributions[0].confirmed_at
        const mostRecentPayPeriodId = distributions[0].pay_period_id

        const total = distributions
          .filter(
            (d) =>
              d.pay_period_id === mostRecentPayPeriodId &&
              d.confirmed_at === mostRecentConfirmedAt,
          )
          .reduce((sum, d) => sum + d.final_amount, 0)

        lastDistributionTotal = total
      }

      return {
        activeEmployeeCount: employeesResult.count ?? 0,
        openPayPeriodCount: payPeriodsResult.count ?? 0,
        lastDistributionTotal,
      }
    },
  })
}

/** Open period + shift/tip-pool progress for dashboard workflow UI */
export function useOpenPeriodWorkflow() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<OpenPeriodWorkflow>({
    queryKey: ['open_period_workflow', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data: periods, error: periodError } = await supabase
        .from('pay_periods')
        .select('*')
        .eq('restaurant_id', restaurantId!)
        .eq('status', 'open')
        .order('start_date', { ascending: false })
        .limit(1)

      if (periodError) throw periodError

      const open = periods?.[0] ?? null
      if (!open) {
        return { open: null, shiftCount: 0, totalHours: 0, poolTotal: 0 }
      }

      const [shiftsResult, poolResult] = await Promise.all([
        supabase
          .from('shift_logs')
          .select('hours_worked')
          .eq('pay_period_id', open.id),
        supabase
          .from('tip_pools')
          .select('total_amount')
          .eq('pay_period_id', open.id)
          .maybeSingle(),
      ])

      if (shiftsResult.error) throw shiftsResult.error
      if (poolResult.error) throw poolResult.error

      const shifts = shiftsResult.data ?? []
      const totalHours = shifts.reduce((sum, s) => sum + s.hours_worked, 0)

      return {
        open,
        shiftCount: shifts.length,
        totalHours,
        poolTotal: poolResult.data?.total_amount ?? 0,
      }
    },
  })
}
