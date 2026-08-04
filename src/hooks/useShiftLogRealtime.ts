import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export function useShiftLogRealtime(payPeriodId: string) {
  const queryClient = useQueryClient()

  useEffect(() => {
    const channel = supabase
      .channel(`shift_logs:${payPeriodId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shift_logs',
          filter: `pay_period_id=eq.${payPeriodId}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: ['shift_logs', payPeriodId],
          })
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [payPeriodId, queryClient])
}
