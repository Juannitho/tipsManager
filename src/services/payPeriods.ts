import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'
import type { PayPeriod, PayPeriodStatus } from '@/types/database'

export function usePayPeriods() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<PayPeriod[]>({
    queryKey: ['pay_periods', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pay_periods')
        .select('*')
        .eq('restaurant_id', restaurantId!)
        .order('start_date', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function usePayPeriod(id: string) {
  return useQuery<PayPeriod>({
    queryKey: ['pay_periods', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pay_periods')
        .select('*')
        .eq('id', id)
        .single()
      if (error) throw error
      return data
    },
    enabled: !!id,
  })
}

interface CreatePayPeriodInput {
  label: string
  start_date: string
  end_date: string
  status?: PayPeriodStatus
}

export class PayPeriodOverlapError extends Error {
  constructor(message = 'The date range overlaps with an existing pay period.') {
    super(message)
    this.name = 'PayPeriodOverlapError'
  }
}

export function mapPayPeriodCreateError(err: unknown): string {
  if (err instanceof PayPeriodOverlapError) {
    return err.message
  }

  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' &&
          err !== null &&
          'message' in err &&
          typeof (err as { message: unknown }).message === 'string'
        ? (err as { message: string }).message
        : ''

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : ''

  if (code === '42501' || message.toLowerCase().includes('row-level security')) {
    return 'You do not have permission to create pay periods. Admin access is required.'
  }

  if (code === '23P01' || message.includes('no_overlap')) {
    return 'The date range overlaps with an existing pay period.'
  }

  if (message.includes('audit_logs_action_check') || code === '23514') {
    return 'Server configuration error: audit logging failed. Please apply the latest database migration.'
  }

  return message || 'Failed to create pay period.'
}

export function useCreatePayPeriod() {
  const queryClient = useQueryClient()
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useMutation<PayPeriod, Error, CreatePayPeriodInput>({
    mutationFn: async ({ status = 'open', ...rest }) => {
      if (!restaurantId) throw new Error('No active restaurant selected.')
      const { data, error } = await supabase
        .from('pay_periods')
        .insert({ ...rest, status, restaurant_id: restaurantId })
        .select()
        .single()
      if (error) {
        // PostgREST returns HTTP 409 for GIST exclusion constraint violations
        if (error.code === '23P01' || (error as { status?: number }).status === 409) {
          throw new PayPeriodOverlapError()
        }
        throw error
      }
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pay_periods'] })
    },
  })
}

export function mapPayPeriodDeleteError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '')

  if (
    message.includes('delete_pay_period') &&
    (message.includes('does not exist') || message.includes('Could not find'))
  ) {
    return (
      'Database function delete_pay_period is not installed. ' +
      'Run supabase/migrations/006_delete_pay_period_rpc.sql in the Supabase SQL editor.'
    )
  }

  if (message.toLowerCase().includes('unauthorized')) {
    return 'You do not have permission to delete pay periods. Admin access is required.'
  }

  return message || 'Failed to delete pay period.'
}

export function useDeletePayPeriod() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, string>({
    mutationFn: async (payPeriodId) => {
      const { error } = await supabase.rpc('delete_pay_period', {
        p_pay_period_id: payPeriodId,
      })
      if (error) throw new Error(mapPayPeriodDeleteError(error))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pay_periods'] })
      queryClient.invalidateQueries({ queryKey: ['distribution_history'] })
    },
  })
}
