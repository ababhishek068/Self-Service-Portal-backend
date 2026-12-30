import {
  authGet,
  authPost,
  clearToken,
  getToken,
  setApiBaseUrl,
  setToken,
} from '@/api/client/authClient'
import { getEmployeeProfileDetails } from '@/api/endpoints/profile'
import { requireApplicationApiUrl, requireAuthApiUrl, requireBcApiUrl } from '@/api/requireBackend'
import { deriveRoles } from '@/config/roles'
import type { Employee } from '@/types/erp.types'

/**
 * Canonical user shape returned by our backend's auth endpoints
 * (and, later, by the Business Central provider). The contract is identical
 * regardless of which provider authenticated the user.
 */
export interface AuthUser {
  employeeNo: string
  name: string
  displayName: string
  roles?: string[]
  role?: string
  email?: string
  department: string
  departmentName?: string
  branchCode?: string
  branchName?: string
  jobTitle?: string
  jobGrade?: string
  placeOfDuty?: string
  accountNumber?: string
  managerEmployeeNo?: string
  leaveBalance?: number
  responsibleCenter?: string
  permissionDepartments?: string[]
  phoneNumber: string
  gender: string
  userCategory: 'staff' | 'farmer'
  HOD: boolean
  CEO: boolean
  HR?: boolean
  userID?: string
  canApprove?: boolean
  mustChangePassword: boolean
}

export interface RegisterInput {
  staffNo: string
  firstName: string
  lastName: string
  email: string
  password: string
  department: string
  departmentName: string
  managerEmployeeNo: string
  phoneNumber: string
  gender: 'Male' | 'Female'
}

/** Map the backend auth user into the portal's richer `Employee` type. */
function toEmployee(user: AuthUser): Employee {
  const roles = deriveRoles(user)
  return {
    id: user.employeeNo,
    employeeNo: user.employeeNo,
    displayName: user.displayName || user.name || user.employeeNo,
    email: user.email ?? '',
    departmentCode: user.department ?? '',
    departmentName: user.departmentName ?? '',
    branchCode: user.branchCode ?? '',
    branchName: user.branchName ?? '',
    jobTitle: user.jobTitle ?? '',
    jobGrade: user.jobGrade ?? '',
    placeOfDuty: user.placeOfDuty ?? '',
    accountNumber: user.accountNumber ?? '',
    managerEmployeeNo: user.managerEmployeeNo ?? '',
    leaveBalance: user.leaveBalance ?? 0,
    responsibleCenter: user.responsibleCenter ?? '',
    permissionDepartments: user.permissionDepartments ?? [],
    gender: user.gender ?? '',
    phoneNumber: user.phoneNumber ?? '',
    roles,
    isCEO: roles.includes('ceo') || Boolean(user.CEO),
    isHOD: roles.includes('hod') || Boolean(user.HOD),
    canApprove: Boolean(user.canApprove),
    userID: user.userID ?? '',
    mustChangePassword: Boolean(user.mustChangePassword),
  }
}

export type AuthProvider = 'application' | 'bc365'

export async function loginRequest(
  staffNo: string,
  password: string,
  provider: AuthProvider = 'application',
): Promise<Employee> {
  const baseUrl = provider === 'bc365' ? requireBcApiUrl() : requireApplicationApiUrl()
  setApiBaseUrl(baseUrl)
  const { token, user } = await authPost<{ token: string; user: AuthUser }>(
    '/api/auth/login',
    { staffNo, password },
    { silent: true } as Parameters<typeof authPost>[2],
  )
  setToken(token)
  const refreshed = await fetchCurrentUser()
  let employee = refreshed ?? toEmployee(user)
  if (!employee.jobTitle?.trim() || employee.jobTitle.trim().toLowerCase() === 'staff') {
    try {
      const details = await getEmployeeProfileDetails()
      if (details.jobTitle?.trim()) {
        employee = { ...employee, jobTitle: details.jobTitle }
      }
    } catch {
      /* profile details are optional */
    }
  }
  return employee
}

export async function registerRequest(input: RegisterInput): Promise<Employee> {
  const baseUrl = requireApplicationApiUrl()
  setApiBaseUrl(baseUrl)
  const { token, user } = await authPost<{ token: string; user: AuthUser }>('/api/auth/register', input)
  setToken(token)
  return toEmployee(user)
}

/**
 * Password reset is a portal route (`/api/auth/forgot-password`), the same backend as login.
 * It must not be sent to VITE_BC_API_URL: that host is Business Central, which has no such route
 * and answers with an empty 502 ("Business Central did not respond").
 */
function useApplicationAuthApi() {
  setApiBaseUrl(requireApplicationApiUrl())
}

export async function requestPasswordReset(staffNo: string): Promise<string> {
  useApplicationAuthApi()
  const response = await authPost<{ message: string }>('/api/auth/forgot-password', { staffNo })
  return response.message
}

export async function resetForgottenPassword(input: {
  staffNo: string
  resetToken: string
  password: string
  passwordConfirmation: string
}): Promise<string> {
  useApplicationAuthApi()
  const response = await authPost<{ message: string }>('/api/auth/reset-password', input)
  return response.message
}

export async function logoutRequest(): Promise<void> {
  requireAuthApiUrl()
  try {
    await authPost('/api/auth/logout', {})
  } catch {
    /* even if the call fails, we still drop the local token below */
  } finally {
    clearToken()
  }
}

export async function fetchCurrentUser(): Promise<Employee | null> {
  requireAuthApiUrl()
  if (!getToken()) return null
  try {
    const { user, token } = await authGet<{ user: AuthUser; token?: string }>('/api/auth/me')
    if (token) setToken(token)
    return toEmployee(user)
  } catch {
    return null
  }
}

export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<Employee | null> {
  requireAuthApiUrl()
  const response = await authPost<{ message?: string; user?: AuthUser; token?: string }>(
    '/api/auth/change-password',
    { currentPassword, newPassword },
  )
  if (response?.token) setToken(response.token)
  return response?.user ? toEmployee(response.user) : null
}
