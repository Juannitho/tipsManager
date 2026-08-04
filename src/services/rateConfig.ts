import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'
import type { RateConfig } from '@/types/database'

export function useRateConfig() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<RateConfig[]>({
    queryKey: ['rate_config', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rate_config')
        .select('*')
        .eq('restaurant_id', restaurantId!)
        .order('employment_type')
      if (error) throw error
      return data
    },
  })
}

export function useUpdateRateConfig() {
  const queryClient = useQueryClient()
  return useMutation<
    RateConfig,
    Error,
    { id: string; base_multiplier?: number; leader_bonus_multiplier?: number }
  >({
    mutationFn: async ({ id, ...updates }) => {
      const { data, error } = await supabase
        .from('rate_config')
        .update(updates)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rate_config'] })
    },
  })
}
