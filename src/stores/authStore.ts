import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import type { UserRole } from '@/types/database'

interface AuthState {
  session: Session | null
  role: UserRole | null
  setSession: (session: Session | null) => void
  setRole: (role: UserRole | null) => void
}

export const useAuthStore = create<AuthState>()((set) => ({
  session: null,
  role: null,
  setSession: (session) => set({ session }),
  setRole: (role) => set({ role }),
}))
