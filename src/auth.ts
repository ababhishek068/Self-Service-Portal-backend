import { Router, type NextFunction, type Request, type Response } from 'express'
import bcrypt from 'bcryptjs'
import { randomBytes, randomInt } from 'node:crypto'
import { callSoapMethod, fetchOData, odataString, type ODataRecord } from './bcClient.js'
import { employeeAnnualLeaveBalance } from './leaveBalance.js'
import { config } from './config.js'
import { isAdAuthConfigured, verifyAdCredentials, type NormalizedAdIdentity } from './adAuth.js'
import { signAuthToken, verifyAuthToken } from './jwt.js'
import { isPortalAdmin, withPortalAdminRole } from './portalModules.js'

/**
 * Session shape used by the React Self-Service Portal.
 *
 * Mirrors `session('authUser')` built by the Laravel ESS app
 * (App\Http\Controllers\Auth\AuthenticatedSessionController). The frontend's
 * `essClient.ts` reads exactly these fields, so any change here must be
 * synchronised with `self-service-portal/src/api/endpoints/auth.ts`.
 */
export interface AuthUser {
  employeeNo: string
  name: string
  displayName: string
  userID: string
  roles: string[]
  role: string
  email: string
  phoneNumber: string
  gender: string
  Gender: string
  userCategory: 'staff'
  isChangedPassword: boolean
  mustChangePassword: boolean
  department: string
  departmentName: string
  /** District code when the employee sits under District (not Department) in the organogram. */
  district?: string
  branchCode: string
  branchName: string
  /** True for Head Office staff (no branch assignment); drives Saturday half-day leave & attendance rules. */
  isHeadOffice?: boolean
  jobTitle: string
  jobGrade: string
  placeOfDuty: string
  accountNumber: string
  managerEmployeeNo: string
  leaveBalance: number
  responsibleCenter: string
  permissionDepartments: string[]
  imprestNo: string
  monthlySalaryBase?: number
  isSupervisor?: boolean
  HOD: boolean
  CEO: boolean
  canApprove: boolean
  isNotified: boolean
}

declare module 'express-session' {
  interface SessionData {
    authUser?: AuthUser
    csrfToken?: string
  }
}

declare global {
  namespace Express {
    interface Request {
      bearerAuthenticated?: boolean
    }
  }
}

function ensureCsrfToken(req: Request) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = randomBytes(32).toString('hex')
  }
  return req.session.csrfToken
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF guard used in front of all mutating routes. It mirrors the Laravel
 * default contract — clients GET `/api/csrf-token` once, then echo the value
 * back as `X-CSRF-TOKEN` (or `X-XSRF-TOKEN`) on every mutating request.
 */
export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next()
  if (req.bearerAuthenticated) return next()
  if (
    req.path === '/auth/login' ||
    req.path === '/auth/register' ||
    req.path === '/auth/forgot-password' ||
    req.path === '/auth/reset-password'
  ) return next()
  const expected = req.session.csrfToken
  const received =
    req.header('X-CSRF-TOKEN') ?? req.header('X-XSRF-TOKEN') ?? req.header('x-csrf-token') ?? ''
  if (!expected || expected !== received) {
    res.status(419).json({ message: 'CSRF token mismatch' })
    return
  }
  next()
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.authUser) {
    res.status(401).json({ message: 'Unauthenticated' })
    return
  }
  next()
}

export function hydrateBearerAuth(req: Request, res: Response, next: NextFunction) {
  const authorization = req.header('authorization') ?? ''
  const [scheme, token] = authorization.split(/\s+/, 2)
  if (!authorization) {
    next()
    return
  }
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    res.status(401).json({ message: 'Invalid Authorization header', code: 'INVALID_TOKEN' })
    return
  }

  try {
    const payload = verifyAuthToken(token)
    req.session.authUser = payload.user
    req.bearerAuthenticated = true
    next()
  } catch (error) {
    res.status(401).json({
      message: error instanceof Error ? error.message : 'Invalid authentication token',
      code: 'INVALID_TOKEN',
    })
  }
}

interface BcEmployee {
  No?: string
  FirstName?: string
  MiddleName?: string
  LastName?: string
  Status?: string
  ChangedPassword?: boolean
  PortalPassword?: string
  Password?: string
  CellPhoneNumber?: string
  Gender?: string
  Sex?: string
  GlobalDimension1Code?: string
  GlobalDimension2Code?: string
  GlobalDimension2Name?: string
  GlobalDimension3Code?: string
  GlobalDimension3Name?: string
  DepartmentName?: string
  BranchName?: string
  Branch_Name?: string
  'Branch- Name'?: string
  CustomerNo?: string
  JobID?: string
  JobTitle?: string
  JobGrade?: string
  PlaceOfDuty?: string
  ResponsibilityCenter?: string
  ManagerNo?: string
  SupervisorNo?: string
  SupervisorUserID?: string
  HODUserID?: string
  IsSupervisor?: boolean | string | number
  Supervisor?: boolean | string | number
  IsHOD?: boolean | string | number
  Is_HOD?: boolean | string | number
  EMail?: string
  CompanyEMail?: string
  Email?: string
  UserID?: string
  LeaveBalance?: number
  ResetToken?: string | number
  TokenExpired?: boolean | string | number
}

interface BcUserSetup {
  UserID?: string
  EmployeeNo?: string
  ApproverID?: string
}

function employeeFieldText(record: Record<string, unknown>, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = record[key]
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim()
  }
  return fallback
}

import {
  configuredJobTitleByEmployeeNo,
  employeeAccountNoFromRecord,
  employeeSalaryBaseFromRecord,
  fetchEmployeeCustomerAccountNo,
  fetchEmployeeRecordFast,
  fetchEmployeeSalaryBase,
  fetchEmployeeSalaryBaseFast,
  fetchMergedEmployeeRecord,
  isHeadOfficeEmployee,
  isHeadOfficeFromEmployeeRecord,
  resolveAuthUserJobTitle,
  resolveEmployeeJobTitle,
  resolveEmployeeJobTitleByNo,
  resolveEmployeeOrgDisplayFields,
} from './employeeProfile.js'

export { resolveEmployeeJobTitle } from './employeeProfile.js'

export type AuthProfileRefreshMode = 'fast' | 'full'

/** A role label or raw BC job code is not a usable employee job title. */
export function jobTitleNeedsRefresh(value: unknown) {
  const title = String(value ?? '').trim()
  if (!title) return true
  if (title.toLowerCase() === 'staff') return true
  return !title.includes(' ') && /^[a-z0-9_-]{2,15}$/i.test(title)
}

/** Enrich session user from BC. Default `fast` — suitable for login and /me. */
export async function refreshAuthUserProfile(
  user: AuthUser,
  mode: AuthProfileRefreshMode = 'fast',
): Promise<AuthUser> {
  if (mode === 'fast') {
    const fast = await fetchEmployeeRecordFast(user.employeeNo)
    const accountNumber = fast
      ? employeeAccountNoFromRecord(fast)
      : user.accountNumber || (await fetchEmployeeCustomerAccountNo(user.employeeNo))
    let jobTitle = user.jobTitle
    if (jobTitleNeedsRefresh(jobTitle) && fast) {
      jobTitle =
        (await resolveAuthUserJobTitle(fast, user.employeeNo, user.email ?? '')) ||
        configuredJobTitleByEmployeeNo(user.employeeNo) ||
        ''
    }
    return {
      ...user,
      ...(accountNumber ? { accountNumber, imprestNo: accountNumber } : {}),
      ...(jobTitle ? { jobTitle } : {}),
      ...(fast ? { isHeadOffice: isHeadOfficeFromEmployeeRecord(fast) } : {}),
    }
  }

  const merged = await fetchMergedEmployeeRecord(user.employeeNo)
  const accountNumber = merged
    ? employeeAccountNoFromRecord(merged)
    : await fetchEmployeeCustomerAccountNo(user.employeeNo)
  let jobTitle = await resolveAuthUserJobTitle(
    merged ?? { No: user.employeeNo },
    user.employeeNo,
    user.email ?? '',
  )
  if (!jobTitle) {
    jobTitle = await resolveEmployeeJobTitleByNo(user.employeeNo)
  }
  if (!jobTitle) {
    jobTitle = configuredJobTitleByEmployeeNo(user.employeeNo)
  }
  const monthlySalaryBase = await fetchEmployeeSalaryBase(user.employeeNo)
  return {
    ...user,
    ...(accountNumber ? { accountNumber, imprestNo: accountNumber } : {}),
    ...(jobTitle ? { jobTitle } : {}),
    ...(monthlySalaryBase > 0 ? { monthlySalaryBase } : {}),
  }
}

/** ESS encodes slashes in staff numbers as `__` in reset-password URLs. */
function normalizeStaffNo(staffNo: string) {
  return staffNo.trim().replace(/__/g, '/')
}

const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000
const passwordResetTokenCache = new Map<string, { token: string; expiresAt: number }>()

export function cachePasswordResetToken(staffNo: string, token: string, now = Date.now()) {
  const normalizedStaffNo = normalizeStaffNo(staffNo)
  const normalizedToken = token.trim()
  if (!normalizedStaffNo || !normalizedToken) return
  passwordResetTokenCache.set(normalizedStaffNo, {
    token: normalizedToken,
    expiresAt: now + PASSWORD_RESET_TOKEN_TTL_MS,
  })
}

export function cachedPasswordResetTokenMatches(staffNo: string, token: string, now = Date.now()) {
  const normalizedStaffNo = normalizeStaffNo(staffNo)
  const cached = passwordResetTokenCache.get(normalizedStaffNo)
  if (!cached) return false
  if (cached.expiresAt < now) {
    passwordResetTokenCache.delete(normalizedStaffNo)
    return false
  }
  return cached.token === token.trim()
}

export function clearCachedPasswordResetToken(staffNo: string) {
  passwordResetTokenCache.delete(normalizeStaffNo(staffNo))
}

function employeeIsActive(employee: BcEmployee) {
  return employee.Status === 'Active' || employee.Password === 'Password@123'
}

function employeeLeaveBalanceFromRecord(record: Record<string, unknown>) {
  return employeeAnnualLeaveBalance(record as ODataRecord) ?? 0
}

function firstEmployeeField(employee: BcEmployee, names: string[]) {
  const row = employee as BcEmployee & Record<string, unknown>
  for (const name of names) {
    const value = row[name]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value
    }
  }
  return ''
}

export function employeeResetToken(employee: BcEmployee) {
  return employeeResetTokens(employee)[0] ?? ''
}

const EMPLOYEE_RESET_TOKEN_FIELDS = [
  'Reset Token',
  'ResetToken',
  'Reset_Token',
  'Password_Reset_Token',
  'PasswordResetToken',
  'ResetPasswordToken',
  'PasswordToken',
  'Password_Token',
  'PasswordResetCode',
  'ResetCode',
  'Reset_Code',
  'Portal Reset Token',
  'PortalResetToken',
  'Portal_Reset_Token',
  'PortalPasswordToken',
  'Portal_Password_Token',
  'password_token',
]

function normalizedEmployeeFieldName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function isResetTokenFieldName(name: string) {
  const normalized = normalizedEmployeeFieldName(name)
  return (
    normalized.includes('reset') &&
    normalized.includes('token') &&
    !normalized.includes('expired')
  )
}

function isResetTokenExpiryFieldName(name: string) {
  const normalized = normalizedEmployeeFieldName(name)
  return (
    normalized.includes('expired') &&
    (normalized.includes('token') || normalized.includes('reset'))
  )
}

export function employeeResetTokens(employee: BcEmployee) {
  const row = employee as BcEmployee & Record<string, unknown>
  const tokens = EMPLOYEE_RESET_TOKEN_FIELDS.map((name) => String(row[name] ?? '').trim()).filter(Boolean)
  for (const [name, value] of Object.entries(row)) {
    if (!isResetTokenFieldName(name)) continue
    const token = String(value ?? '').trim()
    if (token && !tokens.includes(token)) tokens.push(token)
  }
  return tokens
}

export function employeeResetTokenIsExpired(employee: BcEmployee) {
  const row = employee as BcEmployee & Record<string, unknown>
  const configuredValue = firstEmployeeField(employee, [
    'TokenExpired',
    'Token Expired',
    'Token Expired?',
    'Token_Expired',
    'ResetTokenExpired',
    'Reset_Token_Expired',
    'Password_Reset_Token_Expired',
    'PasswordResetTokenExpired',
    'PasswordTokenExpired',
    'Password_Token_Expired',
    'Portal Reset Token Expired',
    'Portal Reset Token Expired?',
    'PortalResetTokenExpired',
    'Portal_Reset_Token_Expired',
    'PortalPasswordTokenExpired',
    'Portal_Password_Token_Expired',
  ])
  if (configuredValue !== '') return resetTokenIsExpired(configuredValue)
  const dynamicExpiry = Object.entries(row).find(
    ([name, value]) =>
      isResetTokenExpiryFieldName(name) &&
      value !== undefined &&
      value !== null &&
      String(value).trim() !== '',
  )
  return dynamicExpiry ? resetTokenIsExpired(dynamicExpiry[1]) : false
}

export function employeeResetTokenMatches(employee: BcEmployee, resetToken: string) {
  const token = resetToken.trim()
  if (!token || employeeResetTokenIsExpired(employee)) return false
  return employeeResetTokens(employee).includes(token)
}

async function fetchEmployee(staffNo: string): Promise<BcEmployee | null> {
  const rows = (await fetchOData('QyHREmployee', {
    $filter: `No eq '${odataString(staffNo)}'`,
    $top: 1,
  })) as BcEmployee[] | null
  return Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
}

const USER_SETUP_CACHE_TTL_MS = 5 * 60_000
let userSetupAllCache: { rows: Array<Record<string, unknown>>; at: number } | null = null
let userSetupAllInFlight: Promise<Array<Record<string, unknown>>> | null = null

/**
 * Shared cached fetch of BC User Setup (`QyUserSetup`).
 * Eliminates redundant full-table `$top=1000/2000` NTLM curl scans across
 * login, `/me`, supervisor/HOD lookups, and approver ID resolution.
 */
export async function fetchAllUserSetupCached(): Promise<Array<Record<string, unknown>>> {
  if (userSetupAllCache && Date.now() - userSetupAllCache.at < USER_SETUP_CACHE_TTL_MS) {
    return userSetupAllCache.rows
  }
  if (userSetupAllInFlight) return userSetupAllInFlight
  userSetupAllInFlight = (async () => {
    try {
      const rows = (await fetchOData('QyUserSetup', { $top: 2000 }).catch(() => [])) as Array<
        Record<string, unknown>
      >
      const normalized = Array.isArray(rows) ? rows : []
      if (normalized.length > 0) {
        userSetupAllCache = { rows: normalized, at: Date.now() }
      }
      return normalized
    } finally {
      userSetupAllInFlight = null
    }
  })()
  return userSetupAllInFlight
}

async function fetchUserSetup(staffNo: string): Promise<BcUserSetup | null> {
  const rows = (await fetchOData('QyUserSetup', {
    $filter: `EmployeeNo eq '${odataString(staffNo)}'`,
    $top: 1,
  })) as BcUserSetup[] | null
  return Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
}

/**
 * Matches a BC User Setup row when `EmployeeNo` is blank on User Setup.
 * Never steals a row already linked to a different employee number.
 */
export function matchUserSetupFallbackRow(
  employee: BcEmployee,
  setupRows: Array<Record<string, unknown>>,
): BcUserSetup | null {
  const empNo = String(employee.No ?? '').trim().toUpperCase()
  const empUidRaw = String(employee.UserID ?? '').trim().toUpperCase()
  const empUidBare = stripDomainPrefix(empUidRaw)
  const empEmails = new Set(
    [employee.CompanyEMail, employee.EMail, employee.Email]
      .map((e) => String(e ?? '').trim().toLowerCase())
      .filter(Boolean),
  )

  const candidates = setupRows.filter((row) => {
    const rowEmpNo = String(row.EmployeeNo ?? row.Employee_No ?? '').trim().toUpperCase()
    return !rowEmpNo || (empNo && rowEmpNo === empNo)
  })

  if (empUidRaw) {
    const exactUid = candidates.filter((row) => {
      const rowUid = String(row.UserID ?? row.User_ID ?? '').trim().toUpperCase()
      return rowUid && rowUid === empUidRaw
    })
    if (exactUid.length === 1) return exactUid[0] as BcUserSetup

    if (empUidBare) {
      const bareUid = candidates.filter((row) => {
        const rowUid = stripDomainPrefix(String(row.UserID ?? row.User_ID ?? ''))
        return rowUid && rowUid === empUidBare
      })
      if (bareUid.length === 1) return bareUid[0] as BcUserSetup
    }
  }

  if (empEmails.size > 0) {
    const byEmail = candidates.filter((row) => {
      const email = String(
        row.EMail ?? row.E_Mail ?? row.Email ?? row['E-Mail'] ?? '',
      )
        .trim()
        .toLowerCase()
      return Boolean(email && empEmails.has(email))
    })
    if (byEmail.length === 1) return byEmail[0] as BcUserSetup
  }

  return null
}

async function resolveUserSetupForEmployee(
  employee: BcEmployee,
): Promise<{ userSetup: BcUserSetup | null; source: 'employeeNo' | 'userIdOrEmail' | 'fallback' | 'missing' }> {
  const employeeNo = String(employee.No ?? '').trim()
  if (employeeNo) {
    const exact = await fetchUserSetup(employeeNo)
    if (exact) return { userSetup: exact, source: 'employeeNo' }
  }

  const hasUid = Boolean(String(employee.UserID ?? '').trim())
  const hasEmail = Boolean(
    String(employee.CompanyEMail ?? employee.EMail ?? employee.Email ?? '').trim(),
  )
  if (hasUid || hasEmail) {
    const allSetup = await fetchAllUserSetupCached()
    if (allSetup.length > 0) {
      const matched = matchUserSetupFallbackRow(employee, allSetup)
      if (matched) {
        console.warn(
          `[auth] Employee ${employeeNo} matched BC User Setup via UserID/Email fallback ("${matched.UserID ?? ''}"). Fill Employee No. in BC User Setup.`,
        )
        return { userSetup: matched, source: 'userIdOrEmail' }
      }
    }
  }

  if (config.ALLOW_LOGIN_WITHOUT_USER_SETUP && employeeNo) {
    const fallbackUserId = String(employee.UserID ?? '').trim() || employeeNo
    console.warn(
      `[auth] Employee ${employeeNo} has no BC User Setup row; allowing login with fallback UserID="${fallbackUserId}". Link Employee No. in BC User Setup for approval workflows.`,
    )
    return {
      userSetup: {
        UserID: fallbackUserId,
        EmployeeNo: employeeNo,
        ApproverID: '',
      },
      source: 'fallback',
    }
  }

  return { userSetup: null, source: 'missing' }
}

async function fetchHodDimensionCodes(employeeNo: string): Promise<string[]> {
  const filters = [
    `Staff_No eq '${odataString(employeeNo)}'`,
    `StaffNo eq '${odataString(employeeNo)}'`,
  ]
  const codes = new Set<string>()
  for (const filter of filters) {
    const rows = (await fetchOData('QyDimensionValues', { $filter: filter, $top: 50 }).catch(
      () => [],
    )) as Array<Record<string, unknown>>
    for (const row of Array.isArray(rows) ? rows : []) {
      const code = String(row.Code ?? '').trim()
      if (code) codes.add(code)
    }
  }
  return [...codes]
}

function stripDomainPrefix(value: string) {
  const trimmed = value.trim().toUpperCase()
  const idx = trimmed.lastIndexOf('\\')
  return idx >= 0 ? trimmed.slice(idx + 1) : trimmed
}

function isTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true
  const normalized = String(value ?? '').trim().toLowerCase()
  return normalized === 'true' || normalized === 'yes' || normalized === '1'
}

async function hasHodAssignedStaff(userID: string, employeeNo: string): Promise<boolean> {
  const candidates = [...new Set([userID, employeeNo].map((v) => v.trim()).filter(Boolean))]
  if (candidates.length === 0) return false
  const hodFilter = candidates.map((c) => `HODUserID eq '${odataString(c)}'`).join(' or ')
  const empRows = (await fetchOData('QyHREmployee', {
    $filter: `Status ne 'InActive' and (${hodFilter})`,
    $top: 5,
  }).catch(() => [])) as Array<Record<string, unknown>>
  for (const row of Array.isArray(empRows) ? empRows : []) {
    const reportEmpNo = String(row.No ?? row.EmployeeNo ?? '').trim()
    if (reportEmpNo && reportEmpNo !== employeeNo) return true
  }
  return false
}

async function hasSupervisorDirectReports(userID: string, employeeNo: string): Promise<boolean> {
  const candidates = [...new Set([userID, employeeNo].map((v) => v.trim()).filter(Boolean))]
  const normalizedCandidates = new Set(candidates.map(stripDomainPrefix).filter(Boolean))
  if (candidates.length === 0) return false

  // Run SupervisorNo + SupervisorUserID checks in 2 parallel queries instead of sequential loops.
  const empFilters: string[] = []
  if (employeeNo.trim()) {
    empFilters.push(`SupervisorNo eq '${odataString(employeeNo.trim())}'`)
  }
  for (const candidate of candidates) {
    empFilters.push(`SupervisorUserID eq '${odataString(candidate)}'`)
  }
  const [empRows, allSetup] = await Promise.all([
    fetchOData('QyHREmployee', {
      $filter: `Status ne 'InActive' and (${[...new Set(empFilters)].join(' or ')})`,
      $top: 5,
    }).catch(() => []) as Promise<Array<Record<string, unknown>>>,
    fetchAllUserSetupCached(),
  ])
  for (const row of Array.isArray(empRows) ? empRows : []) {
    const reportEmpNo = String(row.No ?? row.EmployeeNo ?? '').trim()
    if (reportEmpNo && reportEmpNo !== employeeNo) return true
  }

  for (const row of allSetup) {
    const approver = stripDomainPrefix(String(row.ApproverID ?? row.Approver_ID ?? ''))
    if (!approver || !normalizedCandidates.has(approver)) continue
    const reportEmpNo = String(row.EmployeeNo ?? '').trim()
    const reportUserId = String(row.UserID ?? '').trim()
    if ((reportEmpNo && reportEmpNo !== employeeNo) || (reportUserId && reportUserId !== userID)) {
      return true
    }
  }

  return false
}

async function hasApprovalEntries(userID: string) {
  if (!userID) return false
  const rows = (await fetchOData('QyApprovalEntry', {
    $filter: `ApproverID eq '${odataString(userID)}'`,
    $top: 1,
  }).catch(() => [])) as Array<Record<string, unknown>>
  return Array.isArray(rows) && rows.length > 0
}

async function buildAuthUser(employee: BcEmployee, userSetup: BcUserSetup): Promise<AuthUser> {
  const employeeNo = String(employee.No ?? '')
  const displayName = [employee.FirstName, employee.MiddleName, employee.LastName]
    .filter(Boolean)
    .join(' ')
    .trim()
  const isCEO =
    employee.JobID === 'JOB_003' || config.CEO_OVERRIDE_EMPNOS.includes(employeeNo)
  const userID = String(userSetup.UserID ?? '')
  const [hodDimensionCodes, hasHodAssigned, hasDirectReports, hasEntries] = await Promise.all([
    fetchHodDimensionCodes(employeeNo),
    hasHodAssignedStaff(userID, employeeNo),
    hasSupervisorDirectReports(userID, employeeNo),
    hasApprovalEntries(userID),
  ])
  const empRec = employee as Record<string, unknown>
  const hasExplicitHodFlag = 'IsHOD' in empRec || 'Is_HOD' in empRec
  const isEmployeeHodFlag = isTruthyFlag(empRec.IsHOD ?? empRec.Is_HOD)
  const isEmployeeSupervisorFlag = isTruthyFlag(empRec.IsSupervisor ?? empRec.Supervisor)
  const isHOD =
    config.HOD_GRANT_ALL_AUTHENTICATED ||
    config.HOD_OVERRIDE_EMPNOS.includes(employeeNo) ||
    isEmployeeHodFlag ||
    hasHodAssigned ||
    (!hasExplicitHodFlag && hodDimensionCodes.length > 0)
  const isSupervisor = isEmployeeSupervisorFlag || hasDirectReports
  const roles = ['staff']
  if (isSupervisor) roles.push('lineManager')
  if (isHOD) roles.push('hod')
  if (isCEO) roles.push('ceo')
  if (isPortalAdmin({ employeeNo })) roles.push('portalAdmin')
  const districtCode = employeeFieldText(employee as Record<string, unknown>, ['District'])
  const department = employeeFieldText(employee as Record<string, unknown>, [
    'GlobalDimension2Code',
    'Global_Dimension_2_Code',
    'ShortcutDimension2Code',
    'Shortcut_Dimension_2_Code',
    'DepartmentCode',
    'Department',
    'District',
    // Sector / GD1 last — only if no department/district dimension is set on the card.
    'GlobalDimension1Code',
    'Global_Dimension_1_Code',
  ])
  const accountNumber = employeeAccountNoFromRecord(employee as Record<string, unknown>)
  const monthlySalaryBase = employeeSalaryBaseFromRecord(employee as Record<string, unknown>)
  const genderRaw = String(employee.Gender ?? employee.Sex ?? '').trim()
  const genderLower = genderRaw.toLowerCase()
  const gender =
    genderLower === '1' || /^(m|male|man)/i.test(genderRaw)
      ? 'Male'
      : genderLower === '2' || /^(f|female|woman)/i.test(genderRaw)
        ? 'Female'
        : genderRaw
  const email = String(employee.EMail ?? employee.Email ?? '').trim()
  const canApprove = isHOD || isCEO || isSupervisor || Boolean(userSetup.ApproverID) || hasEntries
  const rawJobTitle = employeeFieldText(employee as Record<string, unknown>, [
    'JobTitle',
    'Job_Title',
    'Job Title',
    'JobTitleDescription',
    'Job_Title_Description',
  ])
  const resolvedJobTitle = jobTitleNeedsRefresh(rawJobTitle)
    ? await resolveAuthUserJobTitle(
        employee as Record<string, unknown>,
        employeeNo,
        email,
      )
    : rawJobTitle
  const jobTitle =
    resolvedJobTitle || configuredJobTitleByEmployeeNo(employeeNo) || ''

  const org = await resolveEmployeeOrgDisplayFields(employee as Record<string, unknown>, {
    departmentName:
      employee.DepartmentName ??
      employeeFieldText(employee as Record<string, unknown>, [
        'DepartmentName',
        'Department_Name',
        'GlobalDimension2Name',
      ]) ??
      '',
    branchCode: employee.GlobalDimension3Code ?? '',
    branchName: employee.BranchName ?? '',
    placeOfDuty: employee.PlaceOfDuty ?? '',
    responsibleCenter: employee.ResponsibilityCenter ?? '',
  })

  const resolvedBranchCode = org.branchCode || (employee.GlobalDimension3Code ?? '')
  const resolvedBranchName =
    org.branchName ||
    (employee.Branch_Name ??
      employee['Branch- Name'] ??
      employee.BranchName ??
      employee.GlobalDimension3Name ??
      '')
  const branchEntryNo = Number(
    (employee as Record<string, unknown>).BranchEntryNo ??
      (employee as Record<string, unknown>).Branch_Entry_No ??
      0,
  )
  const isHeadOffice = isHeadOfficeEmployee({
    branchCode: resolvedBranchCode,
    branchName: resolvedBranchName,
    branchEntryNo,
  })

  return {
    employeeNo,
    name: employee.FirstName ?? employeeNo,
    displayName: displayName || employeeNo,
    userID,
    roles,
    role: isCEO ? 'ceo' : isHOD ? 'hod' : isSupervisor ? 'lineManager' : 'staff',
    email,
    phoneNumber: employee.CellPhoneNumber ?? '',
    gender,
    Gender: gender,
    userCategory: 'staff',
    isChangedPassword: Boolean(employee.ChangedPassword),
    mustChangePassword: !Boolean(employee.ChangedPassword),
    department: org.departmentCode || districtCode || department || hodDimensionCodes[0] || '',
    departmentName:
      org.departmentName ||
      org.district ||
      (employee.DepartmentName ?? (department || hodDimensionCodes[0] || '')),
    district: org.district || districtCode || undefined,
    branchCode: resolvedBranchCode,
    branchName: resolvedBranchName,
    isHeadOffice,
    jobTitle,
    jobGrade: employee.JobGrade ?? '',
    placeOfDuty: employee.PlaceOfDuty ?? '',
    accountNumber,
    managerEmployeeNo: employee.ManagerNo ?? employee.SupervisorNo ?? '',
    leaveBalance: employeeLeaveBalanceFromRecord(employee as Record<string, unknown>),
    responsibleCenter: employee.ResponsibilityCenter ?? '',
    permissionDepartments: [
      ...new Set(
        [org.departmentCode, districtCode, department, org.district, ...hodDimensionCodes].filter(
          (value): value is string => Boolean(String(value ?? '').trim()),
        ),
      ),
    ],
    imprestNo: accountNumber,
    ...(monthlySalaryBase > 0 ? { monthlySalaryBase } : {}),
    isSupervisor,
    HOD: isHOD,
    CEO: isCEO,
    canApprove,
    isNotified: false,
  }
}

/**
 * Verify the password supplied by the client against the BC-stored hash.
 *
 * The Laravel app uses `Hash::check()` (bcrypt) but for legacy compatibility
 * the very first login can also accept the literal `Password@123` placeholder
 * value when the BC `Password` field still has it.
 */
async function verifyPassword(employee: BcEmployee, plain: string): Promise<boolean> {
  if (employee.PortalPassword && employee.PortalPassword.startsWith('$2')) {
    return bcrypt.compare(plain, employee.PortalPassword)
  }
  if (employee.PortalPassword && plain === employee.PortalPassword) return true
  if (employee.Password === 'Password@123' && plain === 'Password@123') return true
  return false
}

function soapSucceeded(value: unknown) {
  const normalized = String(value ?? '').trim().toLowerCase()
  return value === true || ['true', 'sent', 'success', '1'].includes(normalized)
}

export function resetTokenIsExpired(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  return ['true', 'yes', '1', 'expired'].includes(String(value ?? '').trim().toLowerCase())
}

export async function authenticateBcUser(staffNo: string, password: string) {
  if (!staffNo || !password) {
    throw Object.assign(new Error('staffNo and password are required'), { status: 422 })
  }

  const employee = await fetchEmployee(staffNo)
  if (!employee) {
    throw Object.assign(new Error('Staff No or password is incorrect'), { status: 401 })
  }

  const isStatusOk = employee.Status === 'Active' || employee.Password === 'Password@123'
  if (!isStatusOk) {
    throw Object.assign(
      new Error('Your account is currently blocked or inactive. Please contact the IT team for help.'),
      { status: 403 },
    )
  }

  if (employee.ChangedPassword === false) {
    throw Object.assign(new Error('You need to reset your password before you can login'), {
      status: 403,
      code: 'PASSWORD_RESET_REQUIRED',
    })
  }

  if (!(await verifyPassword(employee, password))) {
    throw Object.assign(new Error('Staff No or password is incorrect'), { status: 401 })
  }

  const { userSetup } = await resolveUserSetupForEmployee(employee)
  if (!userSetup) {
    throw Object.assign(new Error('User with that employee no not found in the user setup'), {
      status: 403,
    })
  }

  const user = await buildAuthUser(employee, userSetup)
  if (!user.imprestNo) {
    const accountNumber = await fetchEmployeeCustomerAccountNo(user.employeeNo)
    if (accountNumber) {
      return { ...user, accountNumber, imprestNo: accountNumber }
    }
  }
  return user
}

async function fetchEmployeeByAdIdentity(
  rawUsername: string,
  identity: NormalizedAdIdentity,
): Promise<BcEmployee | null> {
  // 1. Direct employee number match (if the employee typed HB0125 / staff no).
  const byNo = await fetchEmployee(rawUsername).catch(() => null)
  if (byNo) return byNo

  // 2. Match HR-Employee."User ID" against AD sAMAccountName or DOMAIN\sAMAccountName.
  const idFilters = identity.userIdCandidates.flatMap((candidate) => [
    `UserID eq '${odataString(candidate.toUpperCase())}'`,
    `UserID eq '${odataString(candidate)}'`,
  ])
  for (const filter of [...new Set(idFilters)]) {
    const rows = (await fetchOData('QyHREmployee', { $filter: filter, $top: 1 }).catch(
      () => [],
    )) as BcEmployee[] | null
    if (Array.isArray(rows) && rows[0]) return rows[0]
  }

  // 3. Fallback: match by work email / company email.
  const emailCandidates = [
    rawUsername.includes('@') ? rawUsername.trim() : '',
    identity.emailCandidate,
  ].filter(Boolean)
  for (const email of [...new Set(emailCandidates)]) {
    const escaped = odataString(email)
    const rows = (await fetchOData('QyHREmployee', {
      $filter: `CompanyEMail eq '${escaped}' or EMail eq '${escaped}'`,
      $top: 1,
    }).catch(() => [])) as BcEmployee[] | null
    if (Array.isArray(rows) && rows[0]) return rows[0]
  }

  // 4. Case-insensitive fallback over active employees matching UserID/email.
  const allRows = (await fetchOData('QyHREmployee', {
    $filter: `Status eq 'Active'`,
    $top: 2000,
  }).catch(() => [])) as BcEmployee[] | null
  if (Array.isArray(allRows) && allRows.length > 0) {
    const targetIds = new Set(identity.userIdCandidates.map((id) => id.trim().toUpperCase()))
    const targetEmails = new Set(emailCandidates.map((e) => e.trim().toLowerCase()))
    const targetSam = identity.sAMAccountName.trim().toUpperCase()
    const matched = allRows.find((emp) => {
      const uid = String(emp.UserID ?? '').trim().toUpperCase()
      const bareUid = uid.includes('\\') ? uid.split('\\').pop() ?? '' : uid
      const email = String(emp.CompanyEMail ?? emp.EMail ?? '').trim().toLowerCase()
      return (
        (uid && targetIds.has(uid)) ||
        (bareUid && bareUid === targetSam) ||
        (email && targetEmails.has(email))
      )
    })
    if (matched) return matched
  }

  return null
}

export async function authenticateAdUser(username: string, password: string) {
  const { identity } = await verifyAdCredentials(username, password)

  const employee = await fetchEmployeeByAdIdentity(username, identity)
  if (!employee || !employee.No) {
    throw Object.assign(
      new Error(
        `Active Directory login succeeded, but no matching HR-Employee record was found in Business Central for "${identity.sAMAccountName}". Check User ID or Company E-Mail on the employee card.`,
      ),
      { status: 403, code: 'AD_EMPLOYEE_NOT_LINKED' },
    )
  }

  if (employee.Status && employee.Status !== 'Active') {
    throw Object.assign(
      new Error('Your account is currently blocked or inactive. Please contact the IT team for help.'),
      { status: 403 },
    )
  }

  const { userSetup } = await resolveUserSetupForEmployee(employee)
  if (!userSetup) {
    throw Object.assign(
      new Error(
        `Employee ${employee.No} was matched from Active Directory, but is missing from Business Central User Setup.`,
      ),
      { status: 403 },
    )
  }

  const user = await buildAuthUser(employee, userSetup)
  if (!user.imprestNo) {
    const accountNumber = await fetchEmployeeCustomerAccountNo(user.employeeNo)
    if (accountNumber) {
      return { ...user, accountNumber, imprestNo: accountNumber }
    }
  }
  return user
}

export function buildAuthRouter() {
  const router = Router()

  router.get('/csrf-token', (req, res) => {
    const token = ensureCsrfToken(req)
    res.json({ token })
  })

  router.get('/auth/providers', (_req, res) => {
    res.json({
      application: true,
      bc365: true,
      ad: isAdAuthConfigured(),
    })
  })

  router.post('/login', async (req, res, next) => {
    try {
      const staffNo = typeof req.body?.staffNo === 'string' ? req.body.staffNo.trim() : ''
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      const provider =
        typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : 'application'
      const authUser =
        provider === 'ad'
          ? await authenticateAdUser(staffNo, password)
          : await authenticateBcUser(staffNo, password)
      req.session.regenerate((regenErr) => {
        if (regenErr) {
          next(regenErr)
          return
        }
        req.session.authUser = authUser
        ensureCsrfToken(req)
        req.session.save((saveErr) => {
          if (saveErr) {
            next(saveErr)
            return
          }
          res.json({ user: authUser })
        })
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/auth/login', async (req, res, next) => {
    try {
      const staffNo = typeof req.body?.staffNo === 'string' ? req.body.staffNo.trim() : ''
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      const provider =
        typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : 'application'
      const user =
        provider === 'ad'
          ? await authenticateAdUser(staffNo, password)
          : await authenticateBcUser(staffNo, password)
      res.json({ token: signAuthToken(user), user })
    } catch (error) {
      next(error)
    }
  })

  router.post('/auth/register', (_req, res) => {
    res.status(501).json({
      message: 'Self-registration is disabled. Staff accounts are managed in Business Central.',
      code: 'BC_MANAGED_USERS',
    })
  })

  router.post('/auth/forgot-password', async (req, res, next) => {
    try {
      const staffNo = normalizeStaffNo(typeof req.body?.staffNo === 'string' ? req.body.staffNo : '')
      if (!staffNo) {
        res.status(422).json({ message: 'Staff No. is required' })
        return
      }

      const employee = await fetchEmployee(staffNo)
      if (!employee) {
        res.status(404).json({ message: 'Invalid Staff No.' })
        return
      }
      const email = String(employee.EMail ?? employee.Email ?? '').trim()
      if (!email) {
        res.status(422).json({
          message: 'Your email is not set in your employee details. Kindly contact the IT office for help.',
        })
        return
      }

      const resetToken = String(randomInt(10000, 100000))
      const tokenResult = await callSoapMethod('UpdatePasswordToken', {
        password_token: resetToken,
        staffNo,
      })
      if (!soapSucceeded(tokenResult.returnValue)) {
        res.status(502).json({ message: 'Business Central could not create a password reset token.' })
        return
      }

      // Cache before dispatching email so the token is valid even if SMTP finishes slowly.
      cachePasswordResetToken(staffNo, resetToken)

      // Fire-and-forget BC SendEmail: BC's SMTP call can block 30s+ even after the email
      // is already sent. Return immediately so the user lands on the Reset Password page.
      void callSoapMethod('SendEmail', {
        receiver: email,
        subject: 'Password Reset Token',
        message: `Your new password reset token is ${resetToken}`,
      })
        .then((emailResult) => {
          if (!soapSucceeded(emailResult.returnValue)) {
            console.error(
              `[auth/forgot-password] BC SendEmail returned non-success for ${staffNo}: ${String(emailResult.returnValue ?? '')}`,
            )
          } else {
            console.info(`[auth/forgot-password] Reset token email dispatched for ${staffNo}`)
          }
        })
        .catch((err) => {
          console.error(
            `[auth/forgot-password] Background SendEmail failed or timed out for ${staffNo}:`,
            err instanceof Error ? err.message : String(err),
          )
        })

      res.json({
        message:
          'A password reset token is being sent to the email address in your employee profile. Please check your inbox and enter the token below.',
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/auth/reset-password', async (req, res, next) => {
    try {
      const staffNo = normalizeStaffNo(typeof req.body?.staffNo === 'string' ? req.body.staffNo : '')
      const resetToken = typeof req.body?.resetToken === 'string' ? req.body.resetToken.trim() : ''
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      const passwordConfirmation =
        typeof req.body?.passwordConfirmation === 'string' ? req.body.passwordConfirmation : ''

      if (!staffNo || !resetToken) {
        res.status(422).json({ message: 'Staff No. and reset token are required' })
        return
      }
      if (password.length < 8) {
        res.status(422).json({ message: 'New password must be at least 8 characters' })
        return
      }
      if (password !== passwordConfirmation) {
        res.status(422).json({ message: 'Password and confirmation do not match' })
        return
      }

      const employee = await fetchEmployee(staffNo)
      if (!employee) {
        res.status(404).json({ message: 'Invalid Staff No.' })
        return
      }
      if (!employeeIsActive(employee)) {
        res.status(403).json({
          message:
            'Your account is currently blocked or inactive. Please contact the IT team for help.',
        })
        return
      }
      const tokenMatchesBc = employeeResetTokenMatches(employee, resetToken)
      const tokenMatchesRecentRequest = cachedPasswordResetTokenMatches(staffNo, resetToken)
      if (!tokenMatchesBc && !tokenMatchesRecentRequest) {
        res.status(422).json({
          message: 'Reset token is wrong or has expired. Kindly use the last token sent to your email.',
        })
        return
      }

      const result = await callSoapMethod('UpdatePassword', {
        staffNo,
        password: await bcrypt.hash(password, 12),
      })
      if (!soapSucceeded(result.returnValue)) {
        res.status(502).json({ message: 'Business Central did not update the password.' })
        return
      }

      clearCachedPasswordResetToken(staffNo)

      res.json({ message: 'Password updated successfully. Kindly sign in using your new password.' })
    } catch (error) {
      next(error)
    }
  })

  router.post('/logout', requireAuth, (req, res, next) => {
    req.session.destroy((err) => {
      if (err) {
        next(err)
        return
      }
      res.clearCookie('connect.sid')
      res.json({ message: 'Logged out' })
    })
  })

  const liveProfileRefreshCache = new Map<string, { user: AuthUser; at: number }>()
  const liveProfileRefreshInFlight = new Map<string, Promise<AuthUser>>()
  const LIVE_PROFILE_REFRESH_TTL_MS = 120_000

  const currentUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = req.session.authUser!
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true'
      const cached = liveProfileRefreshCache.get(existing.employeeNo)

      let refreshed: AuthUser = existing
      if (!forceRefresh && cached && Date.now() - cached.at < LIVE_PROFILE_REFRESH_TTL_MS) {
        refreshed = cached.user
      } else {
        let pending = !forceRefresh ? liveProfileRefreshInFlight.get(existing.employeeNo) : undefined
        if (!pending) {
          pending = (async () => {
            let nextUser: AuthUser = existing
            try {
              const freshEmployee = await fetchEmployee(existing.employeeNo)
              if (freshEmployee) {
                const { userSetup: freshUserSetup } = await resolveUserSetupForEmployee(freshEmployee)
                const rebuilt = await buildAuthUser(
                  freshEmployee,
                  freshUserSetup ?? { UserID: existing.userID, EmployeeNo: existing.employeeNo },
                )
                nextUser = {
                  ...existing,
                  ...rebuilt,
                  isNotified: existing.isNotified,
                }
              }
            } catch {
              // If BC is transiently unreachable, keep existing session user and try lightweight enrichment.
            }
            if (jobTitleNeedsRefresh(nextUser.jobTitle)) {
              nextUser = await refreshAuthUserProfile(nextUser, 'full')
            }
            if (!(Number(nextUser.monthlySalaryBase) > 0)) {
              const monthlySalaryBase = await fetchEmployeeSalaryBaseFast(nextUser.employeeNo, {
                customerNo: nextUser.imprestNo || nextUser.accountNumber,
              })
              if (monthlySalaryBase > 0) nextUser = { ...nextUser, monthlySalaryBase }
            }
            nextUser = withPortalAdminRole(nextUser)
            liveProfileRefreshCache.set(existing.employeeNo, { user: nextUser, at: Date.now() })
            return nextUser
          })().finally(() => {
            liveProfileRefreshInFlight.delete(existing.employeeNo)
          })
          liveProfileRefreshInFlight.set(existing.employeeNo, pending)
        }
        refreshed = await pending
      }

      refreshed = withPortalAdminRole(refreshed)
      req.session.authUser = refreshed
      res.json({ user: refreshed, token: signAuthToken(refreshed) })
    } catch (error) {
      next(error)
    }
  }

  router.get('/me', requireAuth, currentUser)

  router.get('/auth/me', requireAuth, currentUser)

  router.post('/auth/logout', requireAuth, (_req, res) => {
    res.json({ message: 'Logged out' })
  })

  router.post('/auth/change-password', requireAuth, async (req, res, next) => {
    try {
      const user = req.session.authUser!
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : ''
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''
      if (!currentPassword || newPassword.length < 8) {
        res.status(422).json({ message: 'Current password and an 8-character new password are required' })
        return
      }

      const employee = await fetchEmployee(user.employeeNo)
      if (!employee || !(await verifyPassword(employee, currentPassword))) {
        res.status(401).json({ message: 'Invalid current password' })
        return
      }

      const result = await callSoapMethod('UpdatePassword', {
        staffNo: user.employeeNo,
        password: await bcrypt.hash(newPassword, 12),
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        res.status(502).json({ message: 'Business Central did not update the password' })
        return
      }
      res.json({ message: 'Password updated successfully' })
    } catch (error) {
      next(error)
    }
  })

  return router
}
