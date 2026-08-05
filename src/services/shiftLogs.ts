import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { ShiftLog, Employee } from '@/types/database'

export type ShiftLogWithEmployee = ShiftLog & {
  employees: Pick<Employee, 'id' | 'full_name' | 'area_id'>
}

export function useShiftLogs(payPeriodId: string) {
  return useQuery<ShiftLogWithEmployee[]>({
    queryKey: ['shift_logs', payPeriodId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shift_logs')
        .select('*, employees(id, full_name, area_id)')
        .eq('pay_period_id', payPeriodId)
      if (error) throw error
      return data as unknown as ShiftLogWithEmployee[]
    },
  })
}

interface UpsertShiftLogInput {
  employee_id: string
  pay_period_id: string
  hours_worked: number
}

export function useUpsertShiftLog() {
  const queryClient = useQueryClient()
  return useMutation<ShiftLog, Error, UpsertShiftLogInput>({
    mutationFn: async (input) => {
      const { data, error } = await supabase
        .from('shift_logs')
        .upsert({ ...input } as UpsertShiftLogInput & Record<string, unknown>, { onConflict: 'employee_id,pay_period_id' })
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['shift_logs', variables.pay_period_id],
      })
    },
  })
}
