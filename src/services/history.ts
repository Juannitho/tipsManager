import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'

// Return type for useDistributionHistory
export interface DistributionHistoryItem {
  pay_period_id: string
  label: string
  start_date: string
  end_date: string
  total_distributed: number
  confirmed_at: string | null
}

// Return type for useDistributionDetail
export interface DistributionDetailRow {
  id: string
  pay_period_id: string
  employee_id: string
  area_share: number
  hours_share: number
  rate_multiplier: number
  gross_amount: number
  final_amount: number
  confirmed_at: string | null
  created_at: string
  employees: {
    id: string
    full_name: string
    area_id: string
    areas: {
      id: string
      name: string
      percentage: number
    } | null
  } | null
}

// Return type for useAggregateDistributions
export interface AggregateDistributionItem {
  employee_id: string
  full_name: string
  total_earned: number
}

/**
 * Fetches all confirmed distributions grouped by pay period.
 * Only includes pay periods with status = 'closed'.
 * Aggregates total_distributed in JS since Supabase doesn't support GROUP BY directly.
 * Validates: Requirements 9.1
 */
export function useDistributionHistory() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<DistributionHistoryItem[]>({
    queryKey: ['distribution_history', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('distributions')
        .select(
          'pay_period_id, final_amount, confirmed_at, pay_periods!inner(id, label, start_date, end_date, status, restaurant_id)',
        )
        .eq('pay_periods.status', 'closed')
        .eq('pay_periods.restaurant_id', restaurantId!)

      if (error) throw error

      // Filter out rows where pay_period join didn't match (status != 'closed')
      const filtered = (data ?? []).filter(
        (row) => row.pay_periods !== null,
      )

      // Aggregate by pay_period_id in JS
      const map = new Map<string, DistributionHistoryItem>()
      for (const row of filtered) {
        const pp = row.pay_periods as unknown as {
          id: string
          label: string
          start_date: string
          end_date: string
          status: string
        }
        const existing = map.get(row.pay_period_id)
        if (existing) {
          existing.total_distributed += row.final_amount
          // Use the earliest non-null confirmed_at as the representative value
          if (!existing.confirmed_at && row.confirmed_at) {
            existing.confirmed_at = row.confirmed_at
          }
        } else {
          map.set(row.pay_period_id, {
            pay_period_id: row.pay_period_id,
            label: pp.label,
            start_date: pp.start_date,
            end_date: pp.end_date,
            total_distributed: row.final_amount,
            confirmed_at: row.confirmed_at,
          })
        }
      }

      // Sort by start_date descending
      return Array.from(map.values()).sort(
        (a, b) =>
          new Date(b.start_date).getTime() - new Date(a.start_date).getTime(),
      )
    },
  })
}

/**
 * Fetches all distribution rows for a specific pay period,
 * joined with employee and area data.
 * Validates: Requirements 9.2
 */
export function useDistributionDetail(payPeriodId: string) {
  return useQuery<DistributionDetailRow[]>({
    queryKey: ['distribution_detail', payPeriodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('distributions')
        .select(
          'id, pay_period_id, employee_id, area_share, hours_share, rate_multiplier, gross_amount, final_amount, confirmed_at, created_at, employees(id, full_name, area_id, areas(id, name, percentage))',
        )
        .eq('pay_period_id', payPeriodId)
        .order('final_amount', { ascending: false })

      if (error) throw error
      return (data ?? []) as unknown as DistributionDetailRow[]
    },
    enabled: !!payPeriodId,
  })
}

/**
 * Fetches total earnings per employee across all confirmed distributions.
 * Only includes distributions from pay periods with status = 'closed'.
 * Optionally filters by date range on pay_periods.start_date.
 * Aggregates in JS since Supabase doesn't support GROUP BY directly.
 * Validates: Requirements 9.3
 */
export function useAggregateDistributions(dateRange?: {
  from: string
  to: string
}) {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<AggregateDistributionItem[]>({
    queryKey: ['aggregate_distributions', restaurantId, dateRange],
    enabled: !!restaurantId,
    queryFn: async () => {
      let query = supabase
        .from('distributions')
        .select(
          'employee_id, final_amount, employees(id, full_name), pay_periods!inner(id, start_date, end_date, status, restaurant_id)',
        )
        .eq('pay_periods.status', 'closed')
        .eq('pay_periods.restaurant_id', restaurantId!)

      if (dateRange?.from) {
        query = query.gte('pay_periods.start_date', dateRange.from)
      }
      if (dateRange?.to) {
        query = query.lte('pay_periods.start_date', dateRange.to)
      }

      const { data, error } = await query

      if (error) throw error

      // Filter out rows where pay_period join didn't match (status != 'closed' or outside date range)
      const filtered = (data ?? []).filter(
        (row) => row.pay_periods !== null,
      )

      // Aggregate total_earned per employee in JS
      const map = new Map<
        string,
        { employee_id: string; full_name: string; total_earned: number }
      >()

      for (const row of filtered) {
        const emp = row.employees as unknown as { id: string; full_name: string } | null
        if (!emp) continue

        const existing = map.get(row.employee_id)
        if (existing) {
          existing.total_earned += row.final_amount
        } else {
          map.set(row.employee_id, {
            employee_id: row.employee_id,
            full_name: emp.full_name,
            total_earned: row.final_amount,
          })
        }
      }

      // Sort by total_earned descending
      return Array.from(map.values()).sort(
        (a, b) => b.total_earned - a.total_earned,
      )
    },
  })
}
