import { authGet, authHttp, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'

export interface PortalFeatureState {
  key: string
  label: string
  /** The feature's own switch. */
  enabled: boolean
  /** Feature switch and its module switch together: what staff actually get. */
  effectiveEnabled: boolean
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
  storage: { dataDir: string; settingsFile: string; auditFile: string }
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

export interface ModuleChangeResponse extends PortalModulesResponse {
  change: ModuleAuditEntry | null
  auditSaved: boolean
}

export function formatModuleAuditValue(value: boolean) {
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

export async function updatePortalModules(toggles: Record<string, boolean>, note: string) {
  requireAuthApiUrl()
  return authHttp
    .put<ModuleChangeResponse>('/api/admin/portal-modules', { toggles, note })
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
