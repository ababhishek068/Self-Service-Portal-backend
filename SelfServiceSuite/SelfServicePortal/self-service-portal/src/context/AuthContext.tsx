import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchCurrentUser, loginRequest, logoutRequest, registerRequest, type AuthProvider, type RegisterInput } from '@/api/endpoints/auth'
import { getEmployeeProfileDetails } from '@/api/endpoints/profile'
import { AuthContext, type AuthContextValue } from './authContextValue'
import type { Employee } from '@/types/erp.types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [employee, setEmployee] = useState<Employee | null>(null)
  const [bootstrapped, setBootstrapped] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  /** On first paint, ask the backend whether we already have a valid session/token. */
  useEffect(() => {
    let cancelled = false
    fetchCurrentUser()
      .then(async (user) => {
        if (cancelled || !user) {
          if (!cancelled) setEmployee(user)
          return
        }
        if (!user.jobTitle?.trim() || user.jobTitle.trim().toLowerCase() === 'staff') {
          try {
            const details = await getEmployeeProfileDetails()
            if (details.jobTitle?.trim()) {
              if (!cancelled) setEmployee({ ...user, jobTitle: details.jobTitle })
              return
            }
          } catch {
            /* profile details are optional */
          }
        }
        if (!cancelled) setEmployee(user)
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

  const login = useCallback(async (staffNo: string, password: string, provider: AuthProvider = 'application') => {
    setSubmitting(true)
    setError(null)
    try {
      let next = await loginRequest(staffNo, password, provider)
      if (!next.jobTitle?.trim() || next.jobTitle.trim().toLowerCase() === 'staff') {
        try {
          const details = await getEmployeeProfileDetails()
          if (details.jobTitle?.trim()) {
            next = { ...next, jobTitle: details.jobTitle }
          }
        } catch {
          /* profile details are optional */
        }
      }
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

  const clearMustChangePassword = useCallback((updatedEmployee?: Employee | null) => {
    setEmployee((prev) => {
      if (updatedEmployee) {
        return {
          ...(prev ?? updatedEmployee),
          ...updatedEmployee,
          jobTitle: updatedEmployee.jobTitle || prev?.jobTitle || '',
          mustChangePassword: false,
        }
      }
      return prev ? { ...prev, mustChangePassword: false } : prev
    })
  }, [])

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
      clearMustChangePassword,
    }),
    [employee, bootstrapped, submitting, error, login, register, logout, clearMustChangePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
