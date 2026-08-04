import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Restaurant } from '@/types/database'

export function useRestaurants() {
  return useQuery<Restaurant[]>({
    queryKey: ['restaurants'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurants')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

function mapCreateRestaurantError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '')
  if (
    message.includes('create_restaurant') &&
    (message.includes('does not exist') || message.includes('Could not find'))
  ) {
    return (
      'Database function create_restaurant is not installed. ' +
      'Run supabase/migrations/007_restaurants.sql in the Supabase SQL editor.'
    )
  }
  if (message.toLowerCase().includes('unauthorized')) {
    return 'You do not have permission to create restaurants. Admin access is required.'
  }
  return message || 'Failed to create restaurant.'
}

export function useCreateRestaurant() {
  const queryClient = useQueryClient()
  return useMutation<Restaurant, Error, { name: string }>({
    mutationFn: async ({ name }) => {
      const { data, error } = await supabase.rpc('create_restaurant', { p_name: name })
      if (error) throw new Error(mapCreateRestaurantError(error))
      return data as Restaurant
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurants'] })
    },
  })
}

export function useUpdateRestaurant() {
  const queryClient = useQueryClient()
  return useMutation<Restaurant, Error, { id: string; name: string }>({
    mutationFn: async ({ id, name }) => {
      const { data, error } = await supabase
        .from('restaurants')
        .update({ name })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurants'] })
    },
  })
}
