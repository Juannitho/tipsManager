import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { AuditLog, Profile } from '@/types/database'

export interface AuditLogFilters {
  table_name?: string
  actor_id?: string
  from?: string // ISO date string
  to?: string // ISO date string
  page?: number // 1-based
  pageSize?: number // default 20
}

export type AuditLogWithActor = AuditLog & {
  profiles: Pick<Profile, 'id' | 'full_name'> | null
}

export function useAuditLogs(filters?: AuditLogFilters) {
  return useQuery<{ data: AuditLogWithActor[]; count: number }>({
    queryKey: ['audit_logs', filters],
    queryFn: async () => {
      const page = filters?.page ?? 1
      const pageSize = filters?.pageSize ?? 20
      const offset = (page - 1) * pageSize

      let query = supabase
        .from('audit_logs')
        .select('*, profiles(id, full_name)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1)

      if (filters?.table_name !== undefined) {
        query = query.eq('table_name', filters.table_name)
      }
      if (filters?.actor_id !== undefined) {
        query = query.eq('actor_id', filters.actor_id)
      }
      if (filters?.from !== undefined) {
        query = query.gte('created_at', filters.from)
      }
      if (filters?.to !== undefined) {
        query = query.lte('created_at', filters.to)
      }

      const { data, error, count } = await query
      if (error) throw error
      return { data: (data ?? []) as unknown as AuditLogWithActor[], count: count ?? 0 }
    },
  })
}
