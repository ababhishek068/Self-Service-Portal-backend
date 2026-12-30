import { Router, type NextFunction, type Request, type Response } from 'express'
import { randomUUID } from 'node:crypto'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import type { AuthUser } from './auth.js'
import { config } from './config.js'

/**
 * ESSP module management (SSP Administration), ported from the Hijra portal 1.0.3.314.
 *
 * Portal administrators (PORTAL_ADMIN_EMPNOS) switch whole modules or single features
 * on/off. The state lives in a JSON settings file (with a .bak copy) and every change
 * is appended to a JSONL audit log. API calls into a disabled feature are refused with
 * 403 MODULE_DISABLED, so hiding the menu is not the only protection.
 *
 * Switching a module off hides it and blocks new documents. Approvers keep working
 * documents already in the queue (/approvals and document reads), and the shared
 * workflow helpers (local purchase, store processing, project lookups) stay open so
 * in-flight documents are not stranded.
 */

export interface PortalFeatureDefinition {
  key: string
  label: string
}

export interface PortalModuleDefinition {
  key: string
  label: string
  description: string
  features: PortalFeatureDefinition[]
}

/** Follows the ABH ESSP menu order (config/navigation.ts in the portal). */
export const PORTAL_MODULE_CATALOG: readonly PortalModuleDefinition[] = [
  {
    key: 'hr',
    label: 'HR Services',
    description:
      'Leave, attendance, payslip, performance, training, salary advance, overtime, resignation / exit / transfer and HR letters.',
    features: [
      { key: 'hr.leave', label: 'Leave Requisition' },
      { key: 'hr.leaveStatement', label: 'Leave Statement' },
      { key: 'hr.leavePlanner', label: 'Leave Planner' },
      { key: 'hr.attendance', label: 'Attendance' },
      { key: 'hr.payslip', label: 'Payslip' },
      { key: 'hr.performance', label: 'Performance' },
      { key: 'hr.training', label: 'Training Request' },
      { key: 'hr.salaryAdvance', label: 'Salary Advance Request' },
      { key: 'hr.overtime', label: 'Overtime Request' },
      { key: 'hr.overtimePayment', label: 'Overtime Payment Request' },
      { key: 'hr.employeeExit', label: 'Resignation, Exit & Transfer' },
      { key: 'hr.requestLetters', label: 'Letter Request' },
    ],
  },
  {
    key: 'finance',
    label: 'Finance Services',
    description:
      'Advance request and settlement, staff and medical claims, payment vouchers. Staff Claims and Medical Claim share one Business Central document: each page hides on its own, and a new claim line follows its claim type.',
    features: [
      { key: 'finance.advance', label: 'Advance Request' },
      { key: 'finance.advanceSettlement', label: 'Advance Settlement' },
      { key: 'finance.staffClaims', label: 'Staff Claims' },
      { key: 'finance.medicalClaim', label: 'Medical Claim' },
      { key: 'finance.paymentVouchers', label: 'Payment Vouchers' },
    ],
  },
  {
    key: 'operations',
    label: 'Operation Services',
    description: 'Service & facility requests, store requisitions, fuel and maintenance requests.',
    features: [
      { key: 'operations.serviceFacility', label: 'Service & Facility Request' },
      { key: 'operations.storeRequisition', label: 'Store Requisition' },
      { key: 'operations.fuel', label: 'Fuel Requisition' },
      { key: 'operations.maintenance', label: 'Maintenance Request' },
    ],
  },
  {
    key: 'procurement',
    label: 'Procurement',
    description:
      'Local and foreign purchase requests. Switching Local Purchase off stops new requests; procurement can still finish requests already in progress.',
    features: [
      { key: 'procurement.localPurchase', label: 'Local Purchase' },
      { key: 'procurement.foreignPurchase', label: 'Foreign Purchase' },
    ],
  },
  {
    key: 'orders',
    label: 'Orders and Tickets',
    description: 'Work tickets, transfer orders and asset / vehicle / tool transfers.',
    features: [
      { key: 'orders.workTickets', label: 'Work Tickets' },
      { key: 'orders.transferOrders', label: 'Transfer Orders' },
      { key: 'orders.assetTransfer', label: 'Asset / Vehicle / Tool Transfer' },
    ],
  },
  {
    key: 'gatePass',
    label: 'Gate Pass',
    description:
      'Gate pass requests by source. All gate passes are one Business Central document, so the gate pass API stays open while any gate pass type is on. The Gate Pass Log report stays available to its roles.',
    features: [
      { key: 'gatePass.storeIssue', label: 'Store Issue Gate Pass' },
      { key: 'gatePass.transferOrder', label: 'Transfer Order Gate Pass' },
      { key: 'gatePass.assetTransfer', label: 'Asset Transfer Gate Pass' },
      { key: 'gatePass.maintenance', label: 'Maintained Asset Gate Pass' },
    ],
  },
  {
    key: 'resources',
    label: 'HR Resources',
    description: 'HR policies, forms and the employee policy acknowledgment.',
    features: [{ key: 'resources.policies', label: 'HR Policies & Forms' }],
  },
  {
    key: 'ict',
    label: 'ICT Helpdesk',
    description: 'ICT helpdesk tickets.',
    features: [{ key: 'ict.helpdesk', label: 'ICT Helpdesk' }],
  },
  {
    key: 'approvals',
    label: 'My Approval',
    description:
      'Pending, approved and rejected documents. Dashboard, Change Password, HOD and CEO functions, reports and Administration are never switched off.',
    features: [{ key: 'approvals.queue', label: 'Approval Queue (pending, approved, rejected)' }],
  },
  {
    key: 'profile',
    label: 'My Profile',
    description: 'The My Profile page and profile change requests. Change Password always stays available.',
    features: [{ key: 'profile.employeeProfile', label: 'My Profile' }],
  },
]

const GATE_PASS_FEATURES = [
  'gatePass.storeIssue',
  'gatePass.transferOrder',
  'gatePass.assetTransfer',
  'gatePass.maintenance',
] as const

const MODULE_KEYS = new Set(PORTAL_MODULE_CATALOG.map((module) => module.key))
const FEATURE_MODULE = new Map(
  PORTAL_MODULE_CATALOG.flatMap((module) =>
    module.features.map((feature) => [feature.key, module.key] as const),
  ),
)
const TOGGLE_LABELS = new Map<string, string>([
  ...PORTAL_MODULE_CATALOG.map((module) => [module.key, `${module.label} (module)`] as const),
  ...PORTAL_MODULE_CATALOG.flatMap((module) =>
    module.features.map((feature) => [feature.key, feature.label] as const),
  ),
])
const ALL_TOGGLE_KEYS = [...TOGGLE_LABELS.keys()]

export type ModuleToggles = Record<string, boolean>

export interface ModuleActor {
  employeeNo: string
  name: string
}

export interface ModuleAuditChange {
  key: string
  label: string
  from: boolean
  to: boolean
}

export interface ModuleAuditEntry {
  id: string
  at: string
  action: 'update' | 'reset'
  actor: ModuleActor
  changes: ModuleAuditChange[]
  note: string
}

interface StoredModuleSettings {
  schemaVersion: 1
  toggles: ModuleToggles
  updatedAt: string | null
  updatedBy: ModuleActor | null
}

export function isKnownToggleKey(key: string) {
  return TOGGLE_LABELS.has(key)
}

export function toggleLabel(key: string) {
  return TOGGLE_LABELS.get(key) ?? key
}

export function defaultModuleToggles(): ModuleToggles {
  return Object.fromEntries(ALL_TOGGLE_KEYS.map((key) => [key, true]))
}

const actorSchema = z.object({ employeeNo: z.string(), name: z.string() })
const storedSettingsSchema = z.object({
  toggles: z.record(z.string(), z.boolean()).default({}),
  updatedAt: z.string().nullable().optional(),
  updatedBy: actorSchema.nullable().optional(),
})

/** Unknown keys (from an older or newer catalog) are dropped; missing keys default to on. */
function normaliseToggles(raw: Record<string, boolean>): ModuleToggles {
  const toggles = defaultModuleToggles()
  for (const [key, value] of Object.entries(raw)) {
    if (isKnownToggleKey(key)) toggles[key] = value
  }
  return toggles
}

function diffToggles(from: ModuleToggles, to: ModuleToggles): ModuleAuditChange[] {
  return ALL_TOGGLE_KEYS.filter((key) => from[key] !== to[key]).map((key) => ({
    key,
    label: toggleLabel(key),
    from: from[key]!,
    to: to[key]!,
  }))
}

export function createModuleSettingsStore(dataDir: string) {
  const settingsFile = join(dataDir, 'portal-modules.json')
  const backupFile = `${settingsFile}.bak`
  const auditFile = join(dataDir, 'portal-modules-audit.jsonl')

  function readSettingsFile(file: string): StoredModuleSettings {
    const parsed = storedSettingsSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    return {
      schemaVersion: 1,
      toggles: normaliseToggles(parsed.toggles),
      updatedAt: parsed.updatedAt ?? null,
      updatedBy: parsed.updatedBy ?? null,
    }
  }

  function load(): StoredModuleSettings {
    for (const file of [settingsFile, backupFile]) {
      if (!existsSync(file)) continue
      try {
        return readSettingsFile(file)
      } catch (error) {
        console.warn(
          `[portal-modules] Ignoring unreadable settings file ${file}: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    return { schemaVersion: 1, toggles: defaultModuleToggles(), updatedAt: null, updatedBy: null }
  }

  function persist(next: StoredModuleSettings) {
    mkdirSync(dataDir, { recursive: true })
    const tmpFile = `${settingsFile}.${process.pid}.tmp`
    writeFileSync(tmpFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    if (existsSync(settingsFile)) copyFileSync(settingsFile, backupFile)
    renameSync(tmpFile, settingsFile)
  }

  let state = load()

  function commit(
    action: ModuleAuditEntry['action'],
    nextToggles: ModuleToggles,
    actor: ModuleActor,
    note: string,
  ) {
    const changes = diffToggles(state.toggles, nextToggles)
    if (changes.length === 0) return { entry: null, auditSaved: true }

    const at = new Date().toISOString()
    const next: StoredModuleSettings = {
      schemaVersion: 1,
      toggles: nextToggles,
      updatedAt: at,
      updatedBy: actor,
    }
    try {
      persist(next)
    } catch (error) {
      throw Object.assign(
        new Error(
          `Module settings could not be saved to ${settingsFile}: ${error instanceof Error ? error.message : String(error)}`,
        ),
        { status: 500, code: 'MODULE_SETTINGS_WRITE_FAILED' },
      )
    }
    state = next

    const entry: ModuleAuditEntry = { id: randomUUID(), at, action, actor, changes, note }
    let auditSaved = true
    try {
      mkdirSync(dataDir, { recursive: true })
      appendFileSync(auditFile, `${JSON.stringify(entry)}\n`, 'utf8')
    } catch (error) {
      auditSaved = false
      console.error(`[portal-modules] Audit log write failed (${auditFile}):`, error)
    }
    return { entry, auditSaved }
  }

  return {
    paths: { dataDir, settingsFile, auditFile },
    snapshot: () => state,
    /** Feature keys need their module on as well; module keys check only the module. */
    isEnabled(key: string) {
      const moduleKey = FEATURE_MODULE.get(key)
      if (moduleKey) return state.toggles[moduleKey] !== false && state.toggles[key] !== false
      if (MODULE_KEYS.has(key)) return state.toggles[key] !== false
      return true
    },
    update(changes: ModuleToggles, actor: ModuleActor, note = '') {
      const unknown = Object.keys(changes).filter((key) => !isKnownToggleKey(key))
      if (unknown.length) {
        throw Object.assign(new Error(`Unknown module or feature: ${unknown.join(', ')}`), {
          status: 422,
          code: 'UNKNOWN_MODULE_KEY',
        })
      }
      return commit('update', { ...state.toggles, ...changes }, actor, note)
    },
    reset(actor: ModuleActor, note = '') {
      return commit('reset', defaultModuleToggles(), actor, note)
    },
    readAudit(limit = 200): ModuleAuditEntry[] {
      if (!existsSync(auditFile)) return []
      const entries: ModuleAuditEntry[] = []
      for (const line of readFileSync(auditFile, 'utf8').split(/\r?\n/)) {
        if (!line.trim()) continue
        try {
          entries.push(JSON.parse(line) as ModuleAuditEntry)
        } catch {
          // A torn final line (crash mid-append) must not hide the rest of the log.
        }
      }
      return entries.slice(-Math.max(1, limit)).reverse()
    },
  }
}

export type ModuleSettingsStore = ReturnType<typeof createModuleSettingsStore>

/**
 * PORTAL_DATA_DIR when set (used as-is). Otherwise %ProgramData%\ABH-Portal\port-<PORT> on
 * Windows, outside the release folder so a new suite version keeps the settings, and keyed by
 * port so a UAT instance on the same server cannot switch production modules off.
 * Elsewhere (development, tests) <backend>/data.
 */
export function resolvePortalModulesDataDir() {
  const configured = config.PORTAL_DATA_DIR.trim()
  if (configured) return resolve(configured)
  if (process.platform === 'win32') {
    return join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal', `port-${config.PORT}`)
  }
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data')
}

let defaultStore: ModuleSettingsStore | null = null

export function moduleSettings() {
  defaultStore ??= createModuleSettingsStore(resolvePortalModulesDataDir())
  return defaultStore
}

export function isPortalAdmin(user: Pick<AuthUser, 'employeeNo'> | undefined | null) {
  const employeeNo = String(user?.employeeNo ?? '').trim().toUpperCase()
  if (!employeeNo) return false
  return config.PORTAL_ADMIN_EMPNOS.some((value) => value.trim().toUpperCase() === employeeNo)
}

/** Keeps the `portalAdmin` role in step with PORTAL_ADMIN_EMPNOS on every login / session refresh. */
export function withPortalAdminRole<T extends Pick<AuthUser, 'employeeNo' | 'roles'>>(user: T): T {
  const roles = (user.roles ?? []).filter((role) => role !== 'portalAdmin')
  if (isPortalAdmin(user)) roles.push('portalAdmin')
  return { ...user, roles }
}

// ---------------------------------------------------------------------------
// API path → feature mapping (server-side enforcement)
// ---------------------------------------------------------------------------

/** `module` of /api/requests and the `<module>-<no>` prefix of /api/requests/:id. */
const REQUEST_MODULE_FEATURES: Record<string, readonly string[]> = {
  leave: ['hr.leave'],
  training: ['hr.training'],
  salaryAdvance: ['hr.salaryAdvance'],
  overtime: ['hr.overtime'],
  imprest: ['finance.advance'],
  imprestSurrender: ['finance.advanceSettlement'],
  // Medical Claim is the Staff Claim document with a medical claim type.
  staffClaim: ['finance.staffClaims', 'finance.medicalClaim'],
  storeRequisition: ['operations.storeRequisition'],
  fuelRequest: ['operations.fuel'],
  maintenance: ['operations.maintenance'],
  purchaseRequisition: ['procurement.localPurchase'],
  transferOrder: ['orders.transferOrders'],
  vehicleTransfer: ['orders.assetTransfer'],
  assetTransfer: ['orders.assetTransfer'],
  gatePass: GATE_PASS_FEATURES,
}

const REQUEST_MODULES_LONGEST_FIRST = Object.keys(REQUEST_MODULE_FEATURES).sort(
  (left, right) => right.length - left.length,
)

/** Slugs served by buildModulesRouter() under /api/staff/<slug>. */
const LEGACY_STAFF_SLUG_FEATURES: Record<string, readonly string[]> = {
  imprest: ['finance.advance'],
  'imprest-surrender': ['finance.advanceSettlement'],
  claim: ['finance.staffClaims', 'finance.medicalClaim'],
  'store-requisition': ['operations.storeRequisition'],
  'purchase-requisition': ['procurement.localPurchase'],
  'transfer-order': ['orders.transferOrders'],
  fuel: ['operations.fuel'],
  maintenance: ['operations.maintenance'],
  'gate-pass': GATE_PASS_FEATURES,
  'work-tickets': ['orders.workTickets'],
  'salary-advance': ['hr.salaryAdvance'],
  training: ['hr.training'],
  overtime: ['hr.overtime'],
}

interface ApiPathRule {
  prefix: string
  /** Null = never gated (shared lookups and in-flight workflow helpers). */
  features: readonly string[] | null
  /** GET/HEAD use these instead, e.g. a page that only reads another stage's documents. */
  readFeatures?: readonly string[]
}

const OVERTIME_READERS = ['hr.overtime', 'hr.overtimePayment'] as const

/**
 * Prefixes are lowercase and relative to /api. First matching prefix wins; a rule with
 * several features is open while any of them is on. Paths without a rule are never gated:
 * auth, dashboard, notifications, lookups, items, HOD / CEO, reports, payroll periods,
 * profile reads used by other pages, and this module's own admin API.
 */
const API_PATH_RULES: readonly ApiPathRule[] = [
  { prefix: '/leave/statement', features: ['hr.leaveStatement'] },
  { prefix: '/leave/schedule', features: ['hr.leavePlanner'] },
  { prefix: '/leave/types', features: ['hr.leave', 'hr.leaveStatement'] },
  { prefix: '/leave/balance', features: ['hr.leave', 'hr.leaveStatement'] },
  { prefix: '/leave', features: ['hr.leave'] },
  { prefix: '/attendance', features: ['hr.attendance'] },
  { prefix: '/payroll/payslip', features: ['hr.payslip'] },
  { prefix: '/performance', features: ['hr.performance'] },
  { prefix: '/salary-advance', features: ['hr.salaryAdvance'] },
  { prefix: '/hr/overtime-payments', features: ['hr.overtimePayment'] },
  // The Overtime Payment page reads approved Stage 1 requests; only the Stage 1 page writes them.
  { prefix: '/hr/overtime-work', features: ['hr.overtime'], readFeatures: OVERTIME_READERS },
  { prefix: '/hr/overtime', features: ['hr.overtime'], readFeatures: OVERTIME_READERS },
  { prefix: '/hr/employee-exit', features: ['hr.employeeExit'] },
  { prefix: '/hr/service-letters', features: ['hr.requestLetters'] },
  { prefix: '/hr/monthly-salary-base', features: ['hr.requestLetters'] },
  { prefix: '/advance-settlement/queue', features: null },
  { prefix: '/advance-settlement/od-send-summary', features: null },
  { prefix: '/advance-settlement/approve-step', features: null },
  { prefix: '/advance-settlement/link-advance', features: null },
  { prefix: '/advance-settlement/generate-per-diem', features: null },
  { prefix: '/advance-settlement/return', features: null },
  {
    prefix: '/advance-settlement',
    features: ['finance.advanceSettlement'],
    readFeatures: ['finance.advanceSettlement', 'finance.paymentVouchers', 'approvals.queue'],
  },
  // The settlement page reads the advance it settles.
  { prefix: '/advance-payment', features: ['finance.advance', 'finance.advanceSettlement'] },
  { prefix: '/advance/projects', features: ['finance.advance', 'finance.advanceSettlement'] },
  { prefix: '/imprest/fetch-line-amount', features: ['finance.advance', 'finance.advanceSettlement'] },
  { prefix: '/claims', features: ['finance.staffClaims', 'finance.medicalClaim'] },
  { prefix: '/finance/exec-inbox', features: null },
  { prefix: '/finance/exec-payment-gate', features: null },
  { prefix: '/finance/payment-vouchers', features: ['finance.paymentVouchers'] },
  { prefix: '/service-facility-requests', features: ['operations.serviceFacility'] },
  // Store processing and local purchase helpers carry documents already in the workflow.
  { prefix: '/store-requisition', features: null },
  { prefix: '/local-purchase', features: null },
  { prefix: '/work-tickets', features: ['orders.workTickets'] },
  { prefix: '/documents', features: ['resources.policies'] },
  { prefix: '/ict/helpdesk', features: ['ict.helpdesk'] },
  { prefix: '/approvals', features: ['approvals.queue'] },
  { prefix: '/profile/changes', features: ['profile.employeeProfile'] },
  { prefix: '/profile/edit-context', features: ['profile.employeeProfile'] },
]

/**
 * Processing steps on a document that is already in the workflow: store issue, local purchase
 * (quotes, PO, store hand-over), receipt and voucher / form downloads. They have their own role
 * checks and stay open so switching a module off does not strand documents mid-workflow.
 * Owner actions (create, edit, lines, submit, cancel, attachments) still need the module.
 */
const IN_FLIGHT_REQUEST_ACTION =
  /^\/(local-purchase|vendor-quotes|procurement-process|store-process|store-offer-items|store-issue-voucher|requisition-voucher|borrowing-form|post-receipt)(\/|$)|^\/lines\/[^/]+\/receive$/

const STAFF_CLAIM_FEATURES = ['finance.staffClaims', 'finance.medicalClaim'] as const

function isMedicalClaimToken(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return false
  const base = (raw.split(' - ')[0] ?? raw).trim().toUpperCase()
  return base.includes('MEDICAL') || base.startsWith('MED')
}

function isTruthyFlag(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  return ['true', 'yes', '1'].includes(String(value ?? '').trim().toLowerCase())
}

/**
 * Medical Claim and Staff Claims are one Business Central document.
 * Reads stay open while either switch is on. A write that names a claim type
 * follows that type, so a medical-only document cannot be filed while Medical
 * Claim is off, and a non-medical line cannot be filed while Staff Claims is off.
 * A write with no claim type (submit, cancel, blank header) stays open for either.
 */
function claimWriteKind(body: unknown): 'medical' | 'other' | 'either' {
  let medical = false
  let other = false
  const visit = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 6) return
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1)
      return
    }
    const record = node as Record<string, unknown>
    for (const key of ['claimType', 'ClaimType', 'AdvanceType', 'Advance_Type']) {
      if (!(key in record)) continue
      const raw = String(record[key] ?? '').trim()
      if (!raw) continue
      if (isMedicalClaimToken(raw)) medical = true
      else other = true
    }
    for (const key of ['IsMedicalClaim', 'Is_Medical_Claim', 'isMedicalClaim']) {
      if (key in record && isTruthyFlag(record[key])) medical = true
    }
    for (const key of ['purpose', 'title', 'claimDescription', 'Purpose', 'ClaimDescription', 'Claim_Description']) {
      const text = String(record[key] ?? '').trim()
      if (/^medical claim\b/i.test(text)) medical = true
    }
    if ('lines' in record) visit(record.lines, depth + 1)
    if ('line' in record) visit(record.line, depth + 1)
    if ('payload' in record) visit(record.payload, depth + 1)
  }
  visit(body, 0)
  if (other) return 'other'
  if (medical) return 'medical'
  return 'either'
}

function staffClaimFeaturesForWrite(body: unknown): string[] {
  const kind = claimWriteKind(body)
  if (kind === 'medical') return ['finance.medicalClaim']
  if (kind === 'other') return ['finance.staffClaims']
  return [...STAFF_CLAIM_FEATURES]
}

function pathHasPrefix(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`)
}

function requestModuleFeatures(module: unknown) {
  const key = String(module ?? '').trim().toLowerCase()
  if (!key) return null
  const match = REQUEST_MODULES_LONGEST_FIRST.find((candidate) => candidate.toLowerCase() === key)
  return match ? [...REQUEST_MODULE_FEATURES[match]!] : null
}

function decodeSegment(raw: string) {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function requestModuleFeaturesFromId(rawId: string) {
  const lower = decodeSegment(rawId).trim().toLowerCase()
  const match = REQUEST_MODULES_LONGEST_FIRST.find((candidate) =>
    lower.startsWith(`${candidate.toLowerCase()}-`),
  )
  return match ? [...REQUEST_MODULE_FEATURES[match]!] : null
}

export interface ApiRequestShape {
  method: string
  /** Path relative to /api, e.g. "/leave/types" or "/staff/imprest". */
  path: string
  query?: Record<string, unknown>
  body?: unknown
}

/** Feature keys that gate an API call, or null when the call is not module-specific. */
export function featuresForApiRequest({ method, path, query, body }: ApiRequestShape): string[] | null {
  const verb = method.toUpperCase()
  const isRead = verb === 'GET' || verb === 'HEAD'
  let normalised = (path.split('?')[0] ?? '').replace(/\/+$/, '') || '/'
  if (/^\/advance-payment\/[^/]+\/create-pv$/i.test(normalised)) return null

  const staffMatch = normalised.match(/^\/staff\/([^/]+)/)
  if (staffMatch) {
    const slug = staffMatch[1]!.toLowerCase()
    const legacy = LEGACY_STAFF_SLUG_FEATURES[slug]
    if (legacy) {
      if (slug === 'claim' && !isRead) return staffClaimFeaturesForWrite(body)
      return [...legacy]
    }
    // buildStaffRouter() is mounted under /api and /api/staff: same rules either way.
    normalised = normalised.slice('/staff'.length)
  }

  if (normalised === '/requests') {
    const module = isRead ? query?.module : (body as { module?: unknown } | undefined)?.module
    if (String(module ?? '').trim().toLowerCase() === 'staffclaim' && !isRead) {
      return staffClaimFeaturesForWrite(body)
    }
    return requestModuleFeatures(module)
  }
  const requestIdMatch = normalised.match(/^\/requests\/([^/]+)/)
  if (requestIdMatch) {
    const features = requestModuleFeaturesFromId(requestIdMatch[1]!)
    if (!features) return null
    if (IN_FLIGHT_REQUEST_ACTION.test(normalised.slice(requestIdMatch[0].length))) return null
    const isStaffClaim = decodeSegment(requestIdMatch[1]!).trim().toLowerCase().startsWith('staffclaim-')
    if (isStaffClaim && !isRead && claimWriteKind(body) !== 'either') {
      return staffClaimFeaturesForWrite(body)
    }
    // Approvers still open (read) a document from a switched-off module.
    // Creating or changing it still needs that module.
    return isRead ? [...features, 'approvals.queue'] : features
  }

  const lower = normalised.toLowerCase()
  const rule = API_PATH_RULES.find((candidate) => pathHasPrefix(lower, candidate.prefix))
  if (!rule) return null
  const features = isRead && rule.readFeatures ? rule.readFeatures : rule.features
  return features ? [...features] : null
}

export function portalModuleGuard(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.authUser) {
    next()
    return
  }
  const features = featuresForApiRequest({
    method: req.method,
    path: req.path,
    query: req.query as Record<string, unknown>,
    body: req.body,
  })
  const store = moduleSettings()
  if (!features || features.some((feature) => store.isEnabled(feature))) {
    next()
    return
  }
  const feature = features[0]!
  res.status(403).json({
    message: `${toggleLabel(feature)} is currently disabled by the portal administrator.`,
    code: 'MODULE_DISABLED',
    feature,
  })
}

// ---------------------------------------------------------------------------
// HTTP API
// ---------------------------------------------------------------------------

function describeModules(store: ModuleSettingsStore) {
  const { toggles } = store.snapshot()
  return PORTAL_MODULE_CATALOG.map((module) => ({
    key: module.key,
    label: module.label,
    description: module.description,
    enabled: toggles[module.key] !== false,
    features: module.features.map((feature) => ({
      key: feature.key,
      label: feature.label,
      enabled: toggles[feature.key] !== false,
      effectiveEnabled: store.isEnabled(feature.key),
    })),
  }))
}

function moduleStateResponse(store: ModuleSettingsStore, user: AuthUser) {
  const snapshot = store.snapshot()
  return {
    modules: describeModules(store),
    updatedAt: snapshot.updatedAt,
    updatedBy: snapshot.updatedBy,
    refreshSeconds: config.PORTAL_MODULES_REFRESH_SECONDS,
    isAdmin: isPortalAdmin(user),
  }
}

function actorFromUser(user: AuthUser): ModuleActor {
  return { employeeNo: user.employeeNo, name: user.displayName || user.name || user.employeeNo }
}

const updateBodySchema = z.object({
  toggles: z.record(z.string(), z.boolean()),
  note: z.string().max(500).optional().default(''),
})
const resetBodySchema = z.object({ note: z.string().max(500).optional().default('') })

function sendValidationError(res: Response, error: z.ZodError) {
  res.status(422).json({
    message: error.issues[0]?.message ?? 'Invalid request',
    code: 'VALIDATION_FAILED',
  })
}

export function buildPortalModulesRouter(store: () => ModuleSettingsStore = moduleSettings) {
  const router = Router()

  const requireUser = (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.authUser) {
      res.status(401).json({ message: 'Unauthenticated' })
      return
    }
    next()
  }

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const user = req.session.authUser
    if (!user) {
      res.status(401).json({ message: 'Unauthenticated' })
      return
    }
    if (!isPortalAdmin(user)) {
      res.status(403).json({
        message: 'Only portal administrators can manage ESSP modules.',
        code: 'ADMIN_REQUIRED',
      })
      return
    }
    next()
  }

  router.get('/portal-modules', requireUser, (req, res) => {
    res.json(moduleStateResponse(store(), req.session.authUser!))
  })

  router.get('/admin/portal-modules', requireAdmin, (req, res) => {
    const current = store()
    res.json({
      ...moduleStateResponse(current, req.session.authUser!),
      storage: current.paths,
    })
  })

  router.put('/admin/portal-modules', requireAdmin, (req, res) => {
    const parsed = updateBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      sendValidationError(res, parsed.error)
      return
    }
    const user = req.session.authUser!
    const current = store()
    const result = current.update(parsed.data.toggles, actorFromUser(user), parsed.data.note.trim())
    res.json({ ...moduleStateResponse(current, user), change: result.entry, auditSaved: result.auditSaved })
  })

  router.post('/admin/portal-modules/reset', requireAdmin, (req, res) => {
    const parsed = resetBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      sendValidationError(res, parsed.error)
      return
    }
    const user = req.session.authUser!
    const current = store()
    const result = current.reset(actorFromUser(user), parsed.data.note.trim())
    res.json({ ...moduleStateResponse(current, user), change: result.entry, auditSaved: result.auditSaved })
  })

  router.get('/admin/portal-modules/audit', requireAdmin, (req, res) => {
    const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 200))
    res.json({ entries: store().readAudit(limit) })
  })

  return router
}
