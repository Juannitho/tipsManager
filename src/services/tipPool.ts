import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { TipPool } from '@/types/database'

export function useTipPool(payPeriodId: string) {
  return useQuery<TipPool | null>({
    queryKey: ['tip_pool', payPeriodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tip_pools')
        .select('*')
        .eq('pay_period_id', payPeriodId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

interface UpsertTipPoolInput {
  pay_period_id: string
  total_amount: number
  notes?: string | null
  currency?: string
}

export function useUpsertTipPool() {
  const queryClient = useQueryClient()
  return useMutation<TipPool, Error, UpsertTipPoolInput>({
    mutationFn: async (input) => {
      const { data, error } = await supabase
        .from('tip_pools')
        .upsert(
          {
            pay_period_id: input.pay_period_id,
            total_amount: input.total_amount,
            currency: input.currency ?? 'AUD',
            notes: input.notes ?? null,
          },
          { onConflict: 'pay_period_id' }
        )
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['tip_pool', variables.pay_period_id],
      })
    },
  })
}
