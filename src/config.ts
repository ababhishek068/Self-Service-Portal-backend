import 'dotenv/config'
import { z } from 'zod'

const csvList = z
  .string()
  .optional()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )

const jobTitleMap = z
  .string()
  .optional()
  .default('')
  .transform((value) => {
    const map = new Map<string, string>()
    for (const part of value.split(',')) {
      const separator = part.indexOf(':')
      if (separator <= 0) continue
      const code = part.slice(0, separator).trim().toUpperCase()
      const title = part.slice(separator + 1).trim()
      if (code && title) map.set(code, title)
    }
    return map
  })

const jobTitleByEmpNoMap = z
  .string()
  .optional()
  .default('')
  .transform((value) => {
    const map = new Map<string, string>()
    for (const part of value.split(',')) {
      const separator = part.indexOf(':')
      if (separator <= 0) continue
      const empNo = part.slice(0, separator).trim().toUpperCase()
      const title = part.slice(separator + 1).trim()
      if (empNo && title) map.set(empNo, title)
    }
    return map
  })

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  PORTAL_STATIC_DIR: z.string().default('public'),
  BC_ODATA_BASE_URL: z.string().url(),
  BC_SOAP_CODEUNIT_URL: z.string().url(),
  BC_SOAP_PAGE_BASE_URL: z
    .string()
    .url()
    .optional()
    .default("http://erp-app-uat:2447/BC240/ODataV4/Company('HIJRA%20BANK')/"),
  /** Optional WS/Page OData base (Employee Card). Auto-derived from BC_SOAP_CODEUNIT_URL when empty. */
  BC_ODATA_PAGE_BASE_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_NAMESPACE: z.string().default('urn:microsoft-dynamics-schemas/codeunit/CuStaffPortal'),
  BC_SOAP_EXIT_CODEUNIT_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_EXIT_NAMESPACE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  BC_SOAP_LETTERS_CODEUNIT_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_LETTERS_NAMESPACE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  /** Employee figures (card leave balance) codeunit — CuPortalEmployeeData.GetLeaveBalance. */
  BC_SOAP_EMPLOYEE_DATA_CODEUNIT_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_EMPLOYEE_DATA_NAMESPACE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  BC_SOAP_ATTACHMENTS_CODEUNIT_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_ATTACHMENTS_NAMESPACE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  BC_SOAP_ASSET_TRANSFER_CODEUNIT_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().url().optional(),
  ),
  BC_SOAP_ASSET_TRANSFER_NAMESPACE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  BC_AUTH_MODE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : 'ntlm'),
    z.enum(['none', 'basic', 'ntlm', 'windows', 'negotiate']),
  ),
  BC_DOMAIN: z.string().optional().default(''),
  /** Service account username (for Windows/NTLM/Negotiate, use DOMAIN\\user or set BC_DOMAIN + user). */
  BC_NAV_USER: z.string().optional().default(''),
  BC_NAV_PASSWORD: z.string().optional().default(''),
  /** IANA timezone for attendance clocks (HIJRA Ethiopia = Africa/Addis_Ababa, UTC+3). */
  BC_COMPANY_TIMEZONE: z.string().optional().default('Africa/Addis_Ababa'),

  /** Active Directory / OpenLDAP user sign-in (disabled by default until AD_LDAP_URL is set). */
  AD_AUTH_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value.toLowerCase() === 'true'),
  AD_LDAP_URL: z.string().optional().default(''),
  AD_DOMAIN: z.string().optional().default(''),
  AD_UPN_SUFFIX: z.string().optional().default(''),
  AD_TLS_REJECT_UNAUTHORIZED: z
    .string()
    .optional()
    .default('true')
    .transform((value) => value.toLowerCase() !== 'false'),
  AD_BIND_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),

  SESSION_SECRET: z.string().min(1).default('hijra-self-service-dev-secret-change-me'),
  JWT_SECRET: z.string().min(32).default('hijra-self-service-jwt-dev-secret-change-me'),
  // 2-hour hard token expiry; the portal also enforces 10-min idle auto-logout.
  JWT_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 2),
  LOG_API_REQUESTS: z
    .string()
    .optional()
    .default('true')
    .transform((value) => value.toLowerCase() === 'true'),
  LOG_BC_REQUESTS: z
    .string()
    .optional()
    .default('true')
    .transform((value) => value.toLowerCase() === 'true'),
  /** Verbose per-leave status diagnostics on the leave list. Off by default. */
  LOG_LEAVE_STATUS: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value.toLowerCase() === 'true'),
  BC_LOG_FILE: z.string().optional().default('bc-integration.log'),
  SESSION_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SESSION_COOKIE_SECURE: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value.toLowerCase() === 'true'),

  HOD_OVERRIDE_EMPNOS: csvList,
  CEO_OVERRIDE_EMPNOS: csvList,
  /** Employee Nos allowed to open the SSP Administration area (module toggles + audit log). */
  PORTAL_ADMIN_EMPNOS: csvList,
  /**
   * Folder for module settings and the module audit log. Blank uses
   * %ProgramData%\HijraSSP\port-<PORT> on Windows (survives suite upgrades) or ./data elsewhere.
   */
  PORTAL_DATA_DIR: z.string().optional().default(''),
  /** How often open portal sessions re-read module visibility (seconds). */
  PORTAL_MODULES_REFRESH_SECONDS: z.coerce.number().int().min(5).max(3600).default(30),
  /**
   * Optional allow-list of HR employee Nos who can be assigned as maintenance technicians
   * even when Job Title does not match technician/mechanic/facilities patterns.
   * Example: 018,002,E0083
   */
  BC_MAINTENANCE_TECHNICIAN_EMPNOS: csvList,
  /** Extra BC OData page names for employee/job title resolution (comma-separated). */
  BC_EMPLOYEE_ODATA_EXTRA_SERVICES: csvList,
  BC_JOB_ODATA_EXTRA_SERVICES: csvList,
  /** Fallback job titles when BC OData does not expose them, e.g. ITM:IT Manger */
  BC_JOB_TITLE_BY_CODE: jobTitleMap,
  /** Fallback job titles by employee number when BC/job-code lookup fails, e.g. ABH-029:Finance and Admin Director */
  BC_JOB_TITLE_BY_EMPNO: jobTitleByEmpNoMap,
  /** Probe BC $metadata to discover extra OData pages (slow — off by default). */
  BC_DISCOVER_ODATA_SERVICES: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value.toLowerCase() === 'true'),
  /** Optional BC employee/payroll OData field name for monthly basic salary (HIJRA-specific). */
  BC_SALARY_BASE_FIELD: z.string().optional().default(''),
  /** Optional comma-separated OData service names to try first for employee salary lookup. */
  BC_SALARY_LOOKUP_SERVICE: csvList,
  /** Per-request timeout for Business Central HTTP calls (milliseconds). */
  BC_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  /** UAT parity with legacy ESS login where HOD menu is visible to all staff. */
  HOD_GRANT_ALL_AUTHENTICATED: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value.toLowerCase() === 'true'),
  /**
   * Allow verified Active employees to sign in even when BC User Setup is missing
   * or has a blank Employee No. Disable with ALLOW_LOGIN_WITHOUT_USER_SETUP=false.
   */
  ALLOW_LOGIN_WITHOUT_USER_SETUP: z
    .string()
    .optional()
    .default('true')
    .transform((value) => value.toLowerCase() !== 'false'),
})

export const config = envSchema.parse(process.env)

export function publicConfig() {
  return {
    port: config.PORT,
    host: config.HOST,
    corsOrigin: config.CORS_ORIGIN,
    odataBaseUrl: config.BC_ODATA_BASE_URL,
    soapCodeunitUrl: config.BC_SOAP_CODEUNIT_URL,
    soapPageBaseUrl: config.BC_SOAP_PAGE_BASE_URL,
    soapNamespace: config.BC_SOAP_NAMESPACE,
    authMode: config.BC_AUTH_MODE,
  }
}
