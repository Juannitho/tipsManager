import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/button'
import type { Session } from '@supabase/supabase-js'
import type { UserRole } from '@/types/database'

const VALID_ROLES: UserRole[] = ['admin', 'manager']
const ROLE_FETCH_ATTEMPTS = 3
const ROLE_FETCH_RETRY_DELAY_MS = 600

interface AuthProviderProps {
  children: React.ReactNode
}

type AuthStatus = 'loading' | 'ready' | 'unauthorized' | 'error'

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Retries transient failures (dropped connection, cold Supabase pool, etc.)
// before giving up, so a single flaky request doesn't permanently strand a
// legitimately signed-in admin on a degraded nav. Only a *resolved* query
// determines the role — an error after all retries is thrown, distinct from
// a resolved "no role" (null), so the caller can tell "we don't know yet"
// apart from "this account genuinely has no role".
async function fetchRoleWithRetry(userId: string): Promise<UserRole | null> {
  let lastError: unknown
  for (let attempt = 1; attempt <= ROLE_FETCH_ATTEMPTS; attempt++) {
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()

    if (!error) {
      return data?.role && VALID_ROLES.includes(data.role as UserRole)
        ? (data.role as UserRole)
        : null
    }

    lastError = error
    console.warn(`[AuthProvider] profile fetch attempt ${attempt} failed:`, error)
    if (attempt < ROLE_FETCH_ATTEMPTS) await delay(ROLE_FETCH_RETRY_DELAY_MS * attempt)
  }
  throw lastError
}

const SESSION_FETCH_ATTEMPTS = 2

async function getSessionWithRetry(): Promise<Session | null> {
  let lastError: unknown
  for (let attempt = 1; attempt <= SESSION_FETCH_ATTEMPTS; attempt++) {
    const { data, error } = await supabase.auth.getSession()
    if (!error) return data.session
    lastError = error
    console.warn(`[AuthProvider] getSession attempt ${attempt} failed:`, error)
    if (attempt < SESSION_FETCH_ATTEMPTS) await delay(400)
  }
  console.error('[AuthProvider] getSession error after retries:', lastError)
  return null
}

// A hung getSession() call (see the auth-js deadlock note above) would
// otherwise leave the app stuck on the loading spinner forever, so this
// still races against a hard timeout — but only for a genuine hang, not
// for an ordinary rejected request, which is retried above instead.
async function resolveSession(): Promise<Session | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      console.warn('[AuthProvider] getSession timed out')
      resolve(null)
    }, 10000)

    getSessionWithRetry()
      .then((session) => {
        clearTimeout(timer)
        resolve(session)
      })
      .catch(() => {
        clearTimeout(timer)
        resolve(null)
      })
  })
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [retryNonce, setRetryNonce] = useState(0)
  const { session, setSession, setRole } = useAuthStore()
  const initialized = useRef(false)
  const navigate = useNavigate()

  // ---------------------------------------------------------------------
  // Resolve the initial session and subscribe to auth changes. The
  // onAuthStateChange callback deliberately stays synchronous — it only
  // updates `session`. All async work (fetching the profile role below)
  // happens in a separate effect, keyed off the signed-in user id.
  //
  // Doing Supabase calls directly inside onAuthStateChange is a known
  // trap: it can hang the client's internal auth lock, so the *next*
  // Supabase call anywhere in the app (including a plain getSession() on
  // the next page load) never resolves. See
  // https://github.com/supabase/auth-js/issues/762.
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true

    resolveSession().then((session) => {
      console.debug('[AuthProvider] resolved initial session:', session)
      setSession(session)
      if (!session?.user) {
        setRole(null)
        setStatus('ready')
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      console.debug('[AuthProvider] onAuthStateChange', event, session)
      if (event === 'INITIAL_SESSION') return

      setSession(session)

      if (!session?.user) {
        setRole(null)
        setStatus('ready')
        navigate('/login')
      }
      // When a session is present, the role-fetch effect below reacts to
      // the user id change and resolves `status` itself.
    })

    return () => subscription.unsubscribe()
  }, [setSession, setRole, navigate])

  // ---------------------------------------------------------------------
  // Fetch the profile role whenever the signed-in user changes (kept
  // outside the onAuthStateChange callback — see note above). Retries
  // transient failures; only lands on 'unauthorized' once a query actually
  // resolved with no valid role, not just because a request errored.
  // ---------------------------------------------------------------------
  const userId = session?.user?.id ?? null

  useEffect(() => {
    if (!userId) return

    let cancelled = false
    fetchRoleWithRetry(userId)
      .then((role) => {
        if (cancelled) return
        console.debug('[AuthProvider] fetched role for', userId, role)
        setRole(role)
        setStatus(role ? 'ready' : 'unauthorized')
        if (role && window.location.pathname === '/login') {
          navigate('/', { replace: true })
        }
      })
      .catch((err) => {
        if (cancelled) return
        console.error('[AuthProvider] failed to resolve role after retries:', err)
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [userId, retryNonce, setRole, navigate])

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

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="login-card w-full max-w-sm text-center">
          <h1 className="font-display text-xl font-semibold text-destructive">
            Couldn&apos;t verify your account
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We couldn&apos;t reach the server to check your access. Check your connection and try
            again.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                await supabase.auth.signOut()
                setSession(null)
                setRole(null)
                setStatus('ready')
              }}
            >
              Sign out
            </Button>
            <Button onClick={() => setRetryNonce((n) => n + 1)}>Retry</Button>
          </div>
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
