import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { fetchCurrentUser, loginRequest, logoutRequest, registerRequest, type AuthProvider, type RegisterInput } from '@/api/endpoints/auth'
import { AuthContext, type AuthContextValue } from './authContextValue'
import { useIdleLogout } from '@/hooks/useIdleLogout'
import { IdleWarningDialog } from '@/components/shared/IdleWarningDialog'
import type { Employee } from '@/types/erp.types'

// 10 minutes idle → 2-minute warning → auto-logout.
// Matches the ERP session behaviour requested by the bank.
const IDLE_MS = 10 * 60 * 1000
const WARNING_MS = 2 * 60 * 1000
// Refresh live BC profile data after 60s of user inactivity (without resetting idle logout).
const IDLE_PROFILE_REFRESH_MS = 60 * 1000
const FOCUS_PROFILE_REFRESH_MIN_GAP_MS = 30 * 1000

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [employee, setEmployee] = useState<Employee | null>(null)
  const [bootstrapped, setBootstrapped] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const lastActivityRef = useRef<number>(0)
  const lastRefreshRef = useRef<number>(0)
  const refreshInFlightRef = useRef<Promise<void> | null>(null)

  /** On first paint, ask the backend whether we already have a valid session/token. */
  useEffect(() => {
    lastActivityRef.current = Date.now()
    let cancelled = false
    fetchCurrentUser()
      .then((user) => {
        if (!cancelled) {
          setEmployee(user)
          if (user) lastRefreshRef.current = Date.now()
        }
      })
      .catch(() => {
        if (!cancelled) setEmployee(null)
      })
      .finally(() => {
        if (!cancelled) setBootstrapped(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const refreshProfile = useCallback(
    async (force = false) => {
      if (refreshInFlightRef.current) return refreshInFlightRef.current
      const run = (async () => {
        try {
          const next = await fetchCurrentUser({ force })
          if (next) {
            setEmployee(next)
            lastRefreshRef.current = Date.now()
            await queryClient.invalidateQueries({ queryKey: ['profile'] })
          }
        } catch {
          // Keep current session state if BC refresh temporarily fails.
        } finally {
          refreshInFlightRef.current = null
        }
      })()
      refreshInFlightRef.current = run
      return run
    },
    [queryClient],
  )

  const login = useCallback(async (staffNo: string, password: string, provider: AuthProvider = 'application') => {
    setSubmitting(true)
    setError(null)
    try {
      const next = await loginRequest(staffNo, password, provider)
      setEmployee(next)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed'
      setError(message)
      throw err
    } finally {
      setSubmitting(false)
    }
  }, [])

  const register = useCallback(async (input: RegisterInput) => {
    setSubmitting(true)
    setError(null)
    try {
      const next = await registerRequest(input)
      setEmployee(next)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed'
      setError(message)
      throw err
    } finally {
      setSubmitting(false)
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } finally {
      setEmployee(null)
    }
  }, [])

  // Idle auto-logout — only active while a user is logged in.
  const { showWarning, secondsLeft, stayLoggedIn } = useIdleLogout({
    idleMs: IDLE_MS,
    warningMs: WARNING_MS,
    onLogout: logout,
  })

  // Auto-refresh live ERP profile when idle (60s+) or returning to the tab,
  // without touching user activity / idle-logout timers.
  useEffect(() => {
    if (!employee) return
    const markActivity = () => {
      lastActivityRef.current = Date.now()
    }
    const events: (keyof DocumentEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ]
    for (const event of events) {
      document.addEventListener(event, markActivity, { passive: true })
    }

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRefreshRef.current >= FOCUS_PROFILE_REFRESH_MIN_GAP_MS) {
        void refreshProfile(false)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    const timer = setInterval(() => {
      if (showWarning || document.visibilityState !== 'visible') return
      const now = Date.now()
      const idleFor = now - lastActivityRef.current
      const sinceLastRefresh = now - lastRefreshRef.current
      if (idleFor >= IDLE_PROFILE_REFRESH_MS && sinceLastRefresh >= IDLE_PROFILE_REFRESH_MS) {
        void refreshProfile(true)
      }
    }, IDLE_PROFILE_REFRESH_MS)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const event of events) {
        document.removeEventListener(event, markActivity)
      }
    }
  }, [employee, showWarning, refreshProfile])

  const value = useMemo<AuthContextValue>(
    () => ({
      employee,
      isAuthenticated: Boolean(employee),
      bootstrapped,
      submitting,
      error,
      login,
      register,
      logout,
      refreshProfile,
    }),
    [employee, bootstrapped, submitting, error, login, register, logout, refreshProfile],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      {employee ? (
        <IdleWarningDialog
          open={showWarning}
          secondsLeft={secondsLeft}
          onStayLoggedIn={stayLoggedIn}
        />
      ) : null}
    </AuthContext.Provider>
  )
}
