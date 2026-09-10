import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Profile, UserRole } from '@/types/database'

export function useProfiles() {
  return useQuery<Profile[]>({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

interface InviteTeammateInput {
  email: string
  fullName?: string
  role?: UserRole
}

function mapInviteError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '')
  if (message.toLowerCase().includes('forbidden')) {
    return 'You do not have permission to invite teammates. Admin access is required.'
  }
  if (message.toLowerCase().includes('already been registered')) {
    return 'A user with that email already exists.'
  }
  return message || 'Failed to invite teammate.'
}

export function useInviteTeammate() {
  const queryClient = useQueryClient()
  return useMutation<{ success: true; userId: string }, Error, InviteTeammateInput>({
    mutationFn: async (input) => {
      const { data, error } = await supabase.functions.invoke('invite-user', {
        body: input,
      })
      if (error) throw new Error(mapInviteError(error))
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
    },
  })
}

function mapSetRoleError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '')
  if (message.includes('Cannot demote the last remaining admin')) {
    return 'Cannot demote the last remaining admin. Promote someone else first.'
  }
  if (message.toLowerCase().includes('unauthorized')) {
    return 'You do not have permission to change roles. Admin access is required.'
  }
  return message || 'Failed to update role.'
}

export function useSetUserRole() {
  const queryClient = useQueryClient()
  return useMutation<Profile, Error, { userId: string; role: UserRole }>({
    mutationFn: async ({ userId, role }) => {
      const { data, error } = await supabase.rpc('set_user_role', {
        target_user_id: userId,
        new_role: role,
      })
      if (error) throw new Error(mapSetRoleError(error))
      return data as Profile
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
    },
  })
}
