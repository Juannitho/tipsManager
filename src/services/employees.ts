import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useRestaurantStore } from '@/stores/restaurantStore'
import type { Employee, EmploymentType } from '@/types/database'

interface EmployeeFilters {
  area_id?: string
  employment_type?: EmploymentType
  is_active?: boolean
}

export function useEmployees(filters?: EmployeeFilters) {
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useQuery<Employee[]>({
    queryKey: ['employees', restaurantId, filters],
    enabled: !!restaurantId,
    queryFn: async () => {
      let query = supabase
        .from('employees')
        .select('*')
        .eq('restaurant_id', restaurantId!)
        .order('full_name')

      if (filters?.area_id !== undefined) {
        query = query.eq('area_id', filters.area_id)
      }
      if (filters?.employment_type !== undefined) {
        query = query.eq('employment_type', filters.employment_type)
      }
      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active)
      }

      const { data, error } = await query
      if (error) throw error
      return data
    },
  })
}

type CreateEmployeeInput = Omit<Employee, 'id' | 'restaurant_id' | 'created_at' | 'updated_at'>

export function useCreateEmployee() {
  const queryClient = useQueryClient()
  const restaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  return useMutation<Employee, Error, CreateEmployeeInput>({
    mutationFn: async (input) => {
      if (!restaurantId) throw new Error('No active restaurant selected.')
      const { data, error } = await supabase
        .from('employees')
        .insert({ ...input, restaurant_id: restaurantId })
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
  })
}

type UpdateEmployeeInput = { id: string } & Partial<Omit<Employee, 'id' | 'created_at'>>

export function useUpdateEmployee() {
  const queryClient = useQueryClient()
  return useMutation<Employee, Error, UpdateEmployeeInput>({
    mutationFn: async ({ id, ...updates }) => {
      const { data, error } = await supabase
        .from('employees')
        .update(updates)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
  })
}
