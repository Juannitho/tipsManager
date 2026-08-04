import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'
import type { Area } from '@/types/database'

export function useAreas() {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<Area[]>({
    queryKey: ['areas', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('areas')
        .select('*')
        .eq('restaurant_id', restaurantId!)
        .order('name')
      if (error) throw error
      return data
    },
  })
}

export function useCreateArea() {
  const queryClient = useQueryClient()
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useMutation<Area, Error, { name: string; percentage: number }>({
    mutationFn: async (input) => {
      if (!restaurantId) throw new Error('No active restaurant selected.')
      const { data, error } = await supabase
        .from('areas')
        .insert({ ...input, restaurant_id: restaurantId })
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] })
    },
  })
}

export function useUpdateArea() {
  const queryClient = useQueryClient()
  return useMutation<Area, Error, { id: string; name?: string; percentage?: number }>({
    mutationFn: async ({ id, ...updates }) => {
      const { data, error } = await supabase
        .from('areas')
        .update(updates)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] })
    },
  })
}

export function useDeleteArea() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, string>({
    mutationFn: async (id) => {
      const { error } = await supabase
        .from('areas')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] })
    },
  })
}
