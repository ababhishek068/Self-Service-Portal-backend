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
import { join, resolve } from 'node:path'
import { z } from 'zod'
import type { AuthUser } from './auth.js'
import { config } from './config.js'

/**
 * SSP module management (SRS "Self Service Portal Administration" v1.1).
 *
 * Admins switch whole modules or individual features on/off. The state lives in
 * a JSON settings file (with a .bak copy) and every change is appended to a
 * JSONL audit log. API calls into a disabled feature are refused with 403
 * MODULE_DISABLED, so hiding the menu is not the only protection.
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

export const PORTAL_MODULE_CATALOG: readonly PortalModuleDefinition[] = [
  {
    key: 'hr',
    label: 'HR Services',
    description:
      'Leave, attendance, performance, training, payroll and HR service requests. Medical Claim uses the staff-claim document and hides independently of Finance → Staff Claims.',
    features: [
      { key: 'hr.leave', label: 'Leave Requisition' },
      { key: 'hr.leaveStatement', label: 'Leave Statement' },
      { key: 'hr.attendance', label: 'Attendance' },
      { key: 'hr.performance', label: 'Performance' },
      { key: 'hr.training', label: 'Training Request' },
      { key: 'hr.payslip', label: 'Payslip' },
      { key: 'hr.salaryAdvance', label: 'Salary Advance' },
      { key: 'hr.medicalClaim', label: 'Medical Claim' },
      { key: 'hr.emergencyStaffLoan', label: 'Emergency Staff Loan' },
      { key: 'hr.requestLetters', label: 'Request Letters' },
      { key: 'hr.employeeExit', label: 'Employee Exit' },
    ],
  },
  {
    key: 'finance',
    label: 'Finance Services',
    description:
      'Imprest, staff claims and petty cash. Staff Claims and Medical Claim share one Business Central document: each page hides on its own, and creating a line follows that line’s claim type.',
    features: [
      { key: 'finance.imprest', label: 'Imprest Requisition' },
      { key: 'finance.imprestSurrender', label: 'Imprest Surrender' },
      { key: 'finance.staffClaims', label: 'Staff Claims' },
      { key: 'finance.pettyCash', label: 'Petty Cash Settlement' },
      { key: 'finance.pettyCashRequest', label: 'Petty Cash Request' },
    ],
  },
  {
    key: 'facilities',
    label: 'Facilities',
    description:
      'The Facilities menu: gate pass, transport, fuel, maintenance, work tickets, asset transfers, purchase and store requisitions, procurement budget and transfer orders. Purchase and store stay here with the menu staff already use.',
    features: [
      { key: 'general.gatePass', label: 'Gate Pass' },
      { key: 'general.transport', label: 'Transport Requisition' },
      { key: 'general.fuel', label: 'Fuel Requisition' },
      { key: 'general.maintenance', label: 'Maintenance Request' },
      { key: 'general.workTickets', label: 'Work Tickets' },
      { key: 'general.assetTransfer', label: 'Asset / Vehicle / Tool Transfer' },
      { key: 'store.purchaseRequisition', label: 'Purchase Requisition' },
      { key: 'store.storeRequisition', label: 'Store Requisition' },
      { key: 'store.procurementPlan', label: 'Individual Procurement Budget' },
      { key: 'store.transferOrder', label: 'Transfer Orders' },
    ],
  },
  {
    key: 'profile',
    label: 'Employee Profile & Management',
    description: 'Employee profile details and HR document downloads.',
    features: [
      { key: 'profile.employeeProfile', label: 'Employee Profile' },
      { key: 'profile.documentDownloads', label: 'HR Document Downloads' },
    ],
  },
  {
    key: 'approvals',
    label: 'Approvals & Requests',
    description:
      'Pending, approved and rejected documents. Approvers can still open a document from the queue after its module is switched off. They cannot create a new one. HOD, CEO, reports, Dashboard, Change Password and Administration stay available.',
    features: [
      { key: 'approvals.queue', label: 'Approval Queue (pending, approved, rejected)' },
    ],
  },
]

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

/** `all` = every employee. `jobTitle` = only people whose Business Central job title matches. */
export type AudienceMode = 'all' | 'jobTitle'

export interface ModuleAudience {
  mode: AudienceMode
  jobTitles: string[]
}

export type ModuleAudiences = Record<string, ModuleAudience>

/** Modules an administrator can limit to selected job titles. */
export const AUDIENCE_MODULE_KEYS = ['facilities'] as const

const MAX_JOB_TITLES = 40
const MAX_JOB_TITLE_LENGTH = 80
/** Login placeholders, not a real Business Central job title. */
const PLACEHOLDER_JOB_TITLES = new Set(['staff', 'dhm'])

export function defaultModuleAudiences(): ModuleAudiences {
  return { facilities: { mode: 'all', jobTitles: [] } }
}

export function normaliseJobTitleList(values: readonly string[]) {
  const seen = new Set<string>()
  const titles: string[] = []
  for (const raw of values) {
    const title = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_JOB_TITLE_LENGTH)
    if (!title) continue
    const key = title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    titles.push(title)
    if (titles.length >= MAX_JOB_TITLES) break
  }
  return titles
}

/** True when the employee's job title equals a listed title, or contains it as a whole phrase. */
export function jobTitleMatchesList(jobTitle: string, allowed: readonly string[]) {
  const title = String(jobTitle ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  if (!title || PLACEHOLDER_JOB_TITLES.has(title)) return false
  return allowed.some((raw) => {
    const needle = String(raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
    if (!needle) return false
    if (title === needle) return true
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(title)
  })
}

export function viewerSeesModule(audience: ModuleAudience | undefined, jobTitle: string) {
  if (!audience || audience.mode !== 'jobTitle') return true
  return jobTitleMatchesList(jobTitle, audience.jobTitles)
}

export function audienceSummary(audience: ModuleAudience | undefined) {
  if (!audience || audience.mode !== 'jobTitle') return 'Everyone'
  if (audience.jobTitles.length === 0) return 'No job titles (hidden from everyone)'
  return `Job titles: ${audience.jobTitles.join(', ')}`
}

export interface ModuleActor {
  employeeNo: string
  name: string
}

export interface ModuleAuditChange {
  key: string
  label: string
  from: boolean | string
  to: boolean | string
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
  audiences: ModuleAudiences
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
const audienceSchema = z.object({
  mode: z.enum(['all', 'jobTitle']),
  jobTitles: z.array(z.string()).default([]),
})
const storedSettingsSchema = z.object({
  toggles: z.record(z.string(), z.boolean()).default({}),
  audiences: z.record(z.string(), audienceSchema).optional(),
  updatedAt: z.string().nullable().optional(),
  updatedBy: actorSchema.nullable().optional(),
})

function normaliseAudiences(raw: Record<string, { mode?: string; jobTitles?: string[] }> | undefined): ModuleAudiences {
  const audiences = defaultModuleAudiences()
  if (!raw) return audiences
  for (const key of AUDIENCE_MODULE_KEYS) {
    const entry = raw[key]
    if (!entry) continue
    audiences[key] = {
      mode: entry.mode === 'jobTitle' ? 'jobTitle' : 'all',
      jobTitles: normaliseJobTitleList(entry.jobTitles ?? []),
    }
  }
  return audiences
}

function diffAudiences(from: ModuleAudiences, to: ModuleAudiences): ModuleAuditChange[] {
  return AUDIENCE_MODULE_KEYS.flatMap((key) => {
    const left = audienceSummary(from[key])
    const right = audienceSummary(to[key])
    if (left === right) return []
    const label = PORTAL_MODULE_CATALOG.find((module) => module.key === key)?.label ?? key
    return [{ key: `${key}.audience`, label: `${label} visibility`, from: left, to: right }]
  })
}

/** Earlier builds stored Facilities as two modules. Fold those into `facilities`. */
const LEGACY_PARENT_FEATURES: Record<string, readonly string[]> = {
  general: [
    'general.gatePass',
    'general.transport',
    'general.fuel',
    'general.maintenance',
    'general.workTickets',
    'general.assetTransfer',
  ],
  store: [
    'store.purchaseRequisition',
    'store.storeRequisition',
    'store.procurementPlan',
    'store.transferOrder',
  ],
}

function normaliseToggles(raw: Record<string, boolean>): ModuleToggles {
  const toggles = defaultModuleToggles()
  for (const [key, value] of Object.entries(raw)) {
    if (isKnownToggleKey(key)) toggles[key] = value
  }
  // A parent that was off overrode its features even when those keys were stored as on.
  if (!Object.prototype.hasOwnProperty.call(raw, 'facilities')) {
    for (const [parent, features] of Object.entries(LEGACY_PARENT_FEATURES)) {
      if (raw[parent] === false) {
        for (const feature of features) toggles[feature] = false
      }
    }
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
      audiences: normaliseAudiences(parsed.audiences),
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
    return {
      schemaVersion: 1,
      toggles: defaultModuleToggles(),
      audiences: defaultModuleAudiences(),
      updatedAt: null,
      updatedBy: null,
    }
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
    nextAudiences: ModuleAudiences,
    actor: ModuleActor,
    note: string,
  ) {
    const changes = [...diffToggles(state.toggles, nextToggles), ...diffAudiences(state.audiences, nextAudiences)]
    if (changes.length === 0) return { entry: null, auditSaved: true }

    const at = new Date().toISOString()
    const next: StoredModuleSettings = {
      schemaVersion: 1,
      toggles: nextToggles,
      audiences: nextAudiences,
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
    /** Switch is on, and this viewer's job title is allowed to see the module. */
    isOpenFor(jobTitle: string, featureKey: string) {
      if (!this.isEnabled(featureKey)) return false
      const moduleKey = FEATURE_MODULE.get(featureKey)
      if (!moduleKey) return true
      return viewerSeesModule(state.audiences[moduleKey], jobTitle)
    },
    update(changes: ModuleToggles, actor: ModuleActor, note = '') {
      return this.save({ toggles: changes }, actor, note)
    },
    save(
      input: { toggles?: ModuleToggles; audiences?: Record<string, ModuleAudience> },
      actor: ModuleActor,
      note = '',
    ) {
      const toggleChanges = input.toggles ?? {}
      const unknownToggles = Object.keys(toggleChanges).filter((key) => !isKnownToggleKey(key))
      if (unknownToggles.length) {
        throw Object.assign(new Error(`Unknown module or feature: ${unknownToggles.join(', ')}`), {
          status: 422,
          code: 'UNKNOWN_MODULE_KEY',
        })
      }
      const audienceChanges = input.audiences ?? {}
      const unknownAudiences = Object.keys(audienceChanges).filter(
        (key) => !(AUDIENCE_MODULE_KEYS as readonly string[]).includes(key),
      )
      if (unknownAudiences.length) {
        throw Object.assign(new Error(`Job titles can only be set for: ${AUDIENCE_MODULE_KEYS.join(', ')}`), {
          status: 422,
          code: 'UNKNOWN_MODULE_KEY',
        })
      }
      const nextAudiences = input.audiences
        ? normaliseAudiences({ ...state.audiences, ...audienceChanges })
        : state.audiences
      return commit('update', { ...state.toggles, ...toggleChanges }, nextAudiences, actor, note)
    },
    reset(actor: ModuleActor, note = '') {
      return commit('reset', defaultModuleToggles(), defaultModuleAudiences(), actor, note)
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

export function resolvePortalDataDir() {
  const configured = config.PORTAL_DATA_DIR.trim()
  if (configured) return resolve(configured)
  // UAT and prod run side by side from per-version folders, so key by port
  // and keep the data outside the extracted suite.
  if (process.platform === 'win32' && process.env.ProgramData) {
    return join(process.env.ProgramData, 'HijraSSP', `port-${config.PORT}`)
  }
  return resolve('data')
}

let defaultStore: ModuleSettingsStore | null = null

export function moduleSettings() {
  defaultStore ??= createModuleSettingsStore(resolvePortalDataDir())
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

const REQUEST_MODULE_FEATURES: Record<string, string[]> = {
  leave: ['hr.leave'],
  training: ['hr.training'],
  salaryAdvance: ['hr.salaryAdvance'],
  // Medical Claim is the Staff Claim document filtered to medical claim types.
  staffClaim: ['finance.staffClaims', 'hr.medicalClaim'],
  imprest: ['finance.imprest'],
  imprestSurrender: ['finance.imprestSurrender'],
  pettyCash: ['finance.pettyCash'],
  pettyCashReplenishment: ['finance.pettyCashRequest'],
  gatePass: ['general.gatePass'],
  transport: ['general.transport'],
  fuelRequest: ['general.fuel'],
  maintenance: ['general.maintenance'],
  workTickets: ['general.workTickets'],
  assetTransfer: ['general.assetTransfer'],
  vehicleTransfer: ['general.assetTransfer'],
  purchaseRequisition: ['store.purchaseRequisition'],
  storeRequisition: ['store.storeRequisition'],
  transferOrder: ['store.transferOrder'],
  procurementPlan: ['store.procurementPlan'],
}

const REQUEST_MODULES_LONGEST_FIRST = Object.keys(REQUEST_MODULE_FEATURES).sort(
  (left, right) => right.length - left.length,
)

/** Slugs served by buildModulesRouter() under /api/staff/<slug>. */
const LEGACY_STAFF_SLUG_FEATURES: Record<string, string[]> = {
  imprest: ['finance.imprest'],
  'imprest-surrender': ['finance.imprestSurrender'],
  claim: ['finance.staffClaims', 'hr.medicalClaim'],
  'petty-cash': ['finance.pettyCash'],
  'inter-bank-transfer': ['finance.pettyCashRequest'],
  'store-requisition': ['store.storeRequisition'],
  'purchase-requisition': ['store.purchaseRequisition'],
  'transfer-order': ['store.transferOrder'],
  fuel: ['general.fuel'],
  maintenance: ['general.maintenance'],
  transport: ['general.transport'],
  'gate-pass': ['general.gatePass'],
  'asset-transfer': ['general.assetTransfer'],
  'work-tickets': ['general.workTickets'],
  'salary-advance': ['hr.salaryAdvance'],
  training: ['hr.training'],
}

/** First matching prefix wins; a rule with several features is open while any of them is on. */
const API_PATH_RULES: ReadonlyArray<{ prefix: string; features: string[] }> = [
  { prefix: '/leave/statement', features: ['hr.leaveStatement'] },
  { prefix: '/leave/types', features: ['hr.leave', 'hr.leaveStatement'] },
  { prefix: '/leave/balance', features: ['hr.leave', 'hr.leaveStatement'] },
  { prefix: '/leave', features: ['hr.leave'] },
  { prefix: '/attendance', features: ['hr.attendance'] },
  { prefix: '/performance', features: ['hr.performance'] },
  { prefix: '/payroll/payslip', features: ['hr.payslip'] },
  { prefix: '/hr/employee-exit', features: ['hr.employeeExit'] },
  { prefix: '/hr/service-letters', features: ['hr.requestLetters', 'hr.emergencyStaffLoan'] },
  { prefix: '/claims', features: ['hr.medicalClaim', 'finance.staffClaims'] },
  { prefix: '/imprest/surrender-preview', features: ['finance.imprestSurrender'] },
  { prefix: '/imprest', features: ['finance.imprest'] },
  { prefix: '/petty-cash', features: ['finance.pettyCash', 'finance.pettyCashRequest'] },
  { prefix: '/work-tickets', features: ['general.workTickets'] },
  { prefix: '/procurement-plans', features: ['store.procurementPlan'] },
  { prefix: '/profile', features: ['profile.employeeProfile'] },
  { prefix: '/documents', features: ['profile.documentDownloads'] },
  { prefix: '/approvals', features: ['approvals.queue'] },
]

const STAFF_CLAIM_FEATURES = ['finance.staffClaims', 'hr.medicalClaim'] as const

function isMedicalClaimToken(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return false
  const base = (raw.split(' - ')[0] ?? raw).trim().toUpperCase()
  return base.includes('MEDICAL') || base.startsWith('MED')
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
    for (const key of ['purpose', 'title', 'Purpose', 'ClaimDescription', 'Claim_Description']) {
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

function staffClaimFeaturesForWrite(body: unknown) {
  const kind = claimWriteKind(body)
  if (kind === 'medical') return ['hr.medicalClaim']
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
  return match ? REQUEST_MODULE_FEATURES[match]! : null
}

function requestModuleFeaturesFromId(rawId: string) {
  let id = rawId
  try {
    id = decodeURIComponent(rawId)
  } catch {
    // keep the raw segment
  }
  const lower = id.trim().toLowerCase()
  const match = REQUEST_MODULES_LONGEST_FIRST.find((candidate) =>
    lower.startsWith(`${candidate.toLowerCase()}-`),
  )
  return match ? REQUEST_MODULE_FEATURES[match]! : null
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
  let normalised = (path.split('?')[0] ?? '').replace(/\/+$/, '') || '/'

  const staffMatch = normalised.match(/^\/staff\/([^/]+)/)
  if (staffMatch) {
    const slug = staffMatch[1]!.toLowerCase()
    const legacy = LEGACY_STAFF_SLUG_FEATURES[slug]
    if (legacy) {
      if (slug === 'claim' && verb !== 'GET' && verb !== 'HEAD') return staffClaimFeaturesForWrite(body)
      return legacy
    }
    normalised = normalised.slice('/staff'.length)
  }

  if (normalised === '/requests') {
    const module =
      verb === 'GET' || verb === 'HEAD' ? query?.module : (body as { module?: unknown } | undefined)?.module
    if (String(module ?? '').trim().toLowerCase() === 'staffclaim' && verb !== 'GET' && verb !== 'HEAD') {
      return staffClaimFeaturesForWrite(body)
    }
    return requestModuleFeatures(module)
  }
  const requestIdMatch = normalised.match(/^\/requests\/([^/]+)/)
  if (requestIdMatch) {
    const features = requestModuleFeaturesFromId(requestIdMatch[1]!)
    if (!features) return null
    let id = requestIdMatch[1]!
    try {
      id = decodeURIComponent(id)
    } catch {
      // keep the raw segment
    }
    const isStaffClaim = id.trim().toLowerCase().startsWith('staffclaim-')
    if (isStaffClaim && verb !== 'GET' && verb !== 'HEAD' && claimWriteKind(body) !== 'either') {
      return staffClaimFeaturesForWrite(body)
    }
    // Approvers still open (read) a document from a switched-off module.
    // Creating or changing it still needs that module.
    return verb === 'GET' || verb === 'HEAD' ? [...features, 'approvals.queue'] : features
  }

  if (verb === 'POST' && normalised === '/hr/service-letters') {
    const letterType = String((body as { letterType?: unknown } | undefined)?.letterType ?? '')
    return letterType === 'emergency-staff-loan' ? ['hr.emergencyStaffLoan'] : ['hr.requestLetters']
  }

  const lower = normalised.toLowerCase()
  const rule = API_PATH_RULES.find((candidate) => pathHasPrefix(lower, candidate.prefix))
  return rule ? rule.features : null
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
  const jobTitle = req.session.authUser.jobTitle ?? ''
  if (!features || features.some((feature) => store.isOpenFor(jobTitle, feature))) {
    next()
    return
  }
  const feature = features.find((candidate) => !store.isOpenFor(jobTitle, candidate)) ?? features[0]!
  const switchedOff = !store.isEnabled(feature)
  res.status(403).json({
    message: switchedOff
      ? `${toggleLabel(feature)} is currently disabled by the portal administrator.`
      : `${toggleLabel(feature)} is only available to the job titles selected in Administration.`,
    code: switchedOff ? 'MODULE_DISABLED' : 'MODULE_RESTRICTED',
    feature,
  })
}

// ---------------------------------------------------------------------------
// HTTP API
// ---------------------------------------------------------------------------

function describeModules(store: ModuleSettingsStore, viewerJobTitle: string | null) {
  const { toggles, audiences } = store.snapshot()
  return PORTAL_MODULE_CATALOG.map((module) => {
    const visible = viewerJobTitle === null || viewerSeesModule(audiences[module.key], viewerJobTitle)
    return {
      key: module.key,
      label: module.label,
      description: module.description,
      enabled: toggles[module.key] !== false,
      features: module.features.map((feature) => {
        const switchedOn = store.isEnabled(feature.key)
        const effectiveEnabled = switchedOn && visible
        const unavailableReason = switchedOn ? (visible ? null : 'jobTitle') : 'disabled'
        return {
          key: feature.key,
          label: feature.label,
          enabled: toggles[feature.key] !== false,
          effectiveEnabled,
          unavailableReason: effectiveEnabled ? null : unavailableReason,
        }
      }),
    }
  })
}

function moduleStateResponse(store: ModuleSettingsStore, user: AuthUser, forAdmin = false) {
  const snapshot = store.snapshot()
  return {
    modules: describeModules(store, forAdmin ? null : (user.jobTitle ?? '')),
    ...(forAdmin ? { audiences: snapshot.audiences } : {}),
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
  toggles: z.record(z.string(), z.boolean()).optional().default({}),
  audiences: z
    .record(
      z.string(),
      z.object({
        mode: z.enum(['all', 'jobTitle']),
        jobTitles: z.array(z.string().max(MAX_JOB_TITLE_LENGTH)).max(MAX_JOB_TITLES),
      }),
    )
    .optional(),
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
        message: 'Only portal administrators can manage SSP modules.',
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
      ...moduleStateResponse(current, req.session.authUser!, true),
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
    const result = current.save(
      { toggles: parsed.data.toggles, audiences: parsed.data.audiences },
      actorFromUser(user),
      parsed.data.note.trim(),
    )
    res.json({ ...moduleStateResponse(current, user, true), change: result.entry, auditSaved: result.auditSaved })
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
    res.json({ ...moduleStateResponse(current, user, true), change: result.entry, auditSaved: result.auditSaved })
  })

  router.get('/admin/portal-modules/audit', requireAdmin, (req, res) => {
    const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 200))
    res.json({ entries: store().readAudit(limit) })
  })

  return router
}
