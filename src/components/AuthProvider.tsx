import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/button'
import type { Session } from '@supabase/supabase-js'
import type { UserRole } from '@/types/database'

const VALID_ROLES: UserRole[] = ['admin', 'manager']

interface AuthProviderProps {
  children: React.ReactNode
}

type AuthStatus = 'loading' | 'ready' | 'unauthorized'

async function fetchRole(userId: string): Promise<UserRole | null> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()
    if (error) console.error('[AuthProvider] profile error:', error)
    return data?.role && VALID_ROLES.includes(data.role as UserRole)
      ? (data.role as UserRole)
      : null
  } catch {
    return null
  }
}

async function resolveSession(): Promise<Session | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      console.warn('[AuthProvider] getSession timed out')
      resolve(null)
    }, 10000)

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        clearTimeout(timer)
        if (error) {
          console.error('[AuthProvider] getSession error:', error)
          resolve(null)
        } else {
          resolve(data.session)
        }
      })
      .catch(() => {
        clearTimeout(timer)
        resolve(null)
      })
  })
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const { setSession, setRole } = useAuthStore()
  const initialized = useRef(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true

    async function init() {
      const session = await resolveSession()
      setSession(session)
      console.debug('[AuthProvider] resolved initial session:', session)

      if (!session?.user) {
        setRole(null)
        setStatus('ready')
        return
      }

      const role = await fetchRole(session.user.id)
      console.debug('[AuthProvider] fetched role for', session.user.id, role)
      setRole(role)
      setStatus(role ? 'ready' : 'unauthorized')
    }

    init()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.debug('[AuthProvider] onAuthStateChange', event, session)
      if (event === 'INITIAL_SESSION') return

      setSession(session)

      if (!session?.user) {
        setRole(null)
        setStatus('ready')
        navigate('/login')
        return
      }

      const role = await fetchRole(session.user.id)
      console.debug('[AuthProvider] role after auth state change:', role)
      setRole(role)
      if (role) {
        setStatus('ready')
        if (window.location.pathname === '/login') {
          navigate('/', { replace: true })
        }
      } else {
        setStatus('unauthorized')
      }
    })

    return () => subscription.unsubscribe()
  }, [setSession, setRole, navigate])

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    )
  }

  if (status === 'unauthorized') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="login-card w-full max-w-sm text-center">
          <h1 className="font-display text-xl font-semibold text-destructive">Unauthorized</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have a valid role assigned. Please contact an administrator.
          </p>
          <Button
            variant="outline"
            className="mt-6"
            onClick={async () => {
              await supabase.auth.signOut()
              setSession(null)
              setRole(null)
              setStatus('ready')
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
