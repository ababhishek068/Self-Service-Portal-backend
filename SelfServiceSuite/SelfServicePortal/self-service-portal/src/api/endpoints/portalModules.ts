import { authGet, authHttp, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'

export interface PortalFeatureState {
  key: string
  label: string
  /** The feature's own switch. */
  enabled: boolean
  /** Feature switch, its module switch, and this viewer's job title — what this user actually gets. */
  effectiveEnabled: boolean
  /** Why the feature is hidden from this user. Null when they can open it. */
  unavailableReason?: 'disabled' | 'jobTitle' | null
}

export type AudienceMode = 'all' | 'jobTitle'

export interface ModuleAudience {
  mode: AudienceMode
  jobTitles: string[]
}

export interface PortalModuleState {
  key: string
  label: string
  description: string
  enabled: boolean
  features: PortalFeatureState[]
}

export interface ModuleActor {
  employeeNo: string
  name: string
}

export interface PortalModulesResponse {
  modules: PortalModuleState[]
  updatedAt: string | null
  updatedBy: ModuleActor | null
  refreshSeconds: number
  isAdmin: boolean
}

export interface AdminPortalModulesResponse extends PortalModulesResponse {
  audiences: Record<string, ModuleAudience>
  storage: { dataDir: string; settingsFile: string; auditFile: string }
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

export interface ModuleChangeResponse extends PortalModulesResponse {
  audiences?: Record<string, ModuleAudience>
  change: ModuleAuditEntry | null
  auditSaved: boolean
}

export function formatModuleAuditValue(value: boolean | string) {
  if (typeof value === 'string') return value
  return value ? 'On' : 'Off'
}

/** One readable line per change, e.g. "Payslip: On → Off". */
export function describeModuleAuditChanges(entry: ModuleAuditEntry) {
  return entry.changes.map(
    (change) => `${change.label}: ${formatModuleAuditValue(change.from)} → ${formatModuleAuditValue(change.to)}`,
  )
}

export async function fetchPortalModules() {
  requireAuthApiUrl()
  return authGet<PortalModulesResponse>('/api/portal-modules')
}

export async function fetchAdminPortalModules() {
  requireAuthApiUrl()
  return authGet<AdminPortalModulesResponse>('/api/admin/portal-modules')
}

export async function updatePortalModules(
  toggles: Record<string, boolean>,
  note: string,
  audiences?: Record<string, ModuleAudience>,
) {
  requireAuthApiUrl()
  return authHttp
    .put<ModuleChangeResponse>('/api/admin/portal-modules', { toggles, note, ...(audiences ? { audiences } : {}) })
    .then((response) => response.data)
}

export async function resetPortalModules(note: string) {
  requireAuthApiUrl()
  return authPost<ModuleChangeResponse>('/api/admin/portal-modules/reset', { note })
}

export async function fetchPortalModuleAudit(limit = 200) {
  requireAuthApiUrl()
  const { entries } = await authGet<{ entries: ModuleAuditEntry[] }>('/api/admin/portal-modules/audit', {
    params: { limit },
  })
  return entries
}
