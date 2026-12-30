import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Info, RefreshCw, RotateCcw, ToggleRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  describeModuleAuditChanges,
  fetchAdminPortalModules,
  fetchPortalModuleAudit,
  resetPortalModules,
  updatePortalModules,
  type AdminPortalModulesResponse,
  type ModuleAudience,
  type ModuleAuditEntry,
  type ModuleChangeResponse,
  type PortalModuleState,
  type PortalModulesResponse,
} from '@/api/endpoints/portalModules'
import { useAuth } from '@/hooks/useAuth'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { useToast } from '@/components/feedback/ToastProvider'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { portalModuleIcons } from '@/config/portalModules'
import { cachePortalModules, PORTAL_MODULES_QUERY_KEY } from '@/hooks/usePortalModules'
import { cn } from '@/lib/utils'
import { formatDateTime } from '@/utils/formatters'

const ADMIN_QUERY_KEY = ['admin', 'portal-modules'] as const
const RECENT_AUDIT_QUERY_KEY = ['admin', 'portal-modules', 'audit', 'recent'] as const
const EMPTY_AUDIENCE: ModuleAudience = { mode: 'all', jobTitles: [] }

function sameAudience(left: ModuleAudience, right: ModuleAudience) {
  return (
    left.mode === right.mode &&
    left.jobTitles.map((title) => title.toLowerCase()).join('\n') ===
      right.jobTitles.map((title) => title.toLowerCase()).join('\n')
  )
}

/** Same rule as the backend: the title equals the phrase, or contains it as whole words. */
function jobTitleMatches(jobTitle: string | undefined, allowed: string[]) {
  const title = (jobTitle ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  if (!title || title === 'staff' || title === 'dhm') return false
  return allowed.some((raw) => {
    const needle = raw.trim().replace(/\s+/g, ' ').toLowerCase()
    if (!needle) return false
    if (title === needle) return true
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(title)
  })
}

function savedToggles(data: AdminPortalModulesResponse | undefined) {
  const toggles: Record<string, boolean> = {}
  for (const module of data?.modules ?? []) {
    toggles[module.key] = module.enabled
    for (const feature of module.features) toggles[feature.key] = feature.enabled
  }
  return toggles
}

function ModuleStatusBadge({ moduleOn, featuresOn, total }: { moduleOn: boolean; featuresOn: number; total: number }) {
  if (!moduleOn) return <Badge variant="gray">Disabled</Badge>
  if (featuresOn === 0) return <Badge variant="red">All features off</Badge>
  if (featuresOn < total) return <Badge variant="yellow">Partially enabled</Badge>
  return <Badge variant="green">Enabled</Badge>
}

export function ModuleManagement() {
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const { employee } = useAuth()
  const [draft, setDraft] = useState<Record<string, boolean>>({})
  const [audienceDraft, setAudienceDraft] = useState<ModuleAudience | null>(null)
  const [note, setNote] = useState('')

  const adminQuery = useQuery({ queryKey: ADMIN_QUERY_KEY, queryFn: fetchAdminPortalModules })
  const recentAudit = useQuery({
    queryKey: RECENT_AUDIT_QUERY_KEY,
    queryFn: () => fetchPortalModuleAudit(5),
  })

  const data = adminQuery.data
  const saved = useMemo(() => savedToggles(data), [data])
  const savedAudience = data?.audiences?.facilities ?? EMPTY_AUDIENCE
  const audience = audienceDraft ?? savedAudience
  const audienceDirty = audienceDraft !== null && !sameAudience(audienceDraft, savedAudience)
  const valueOf = (key: string) => draft[key] ?? saved[key] ?? true
  const pending = Object.entries(draft)
  const unsavedCount = pending.length + (audienceDirty ? 1 : 0)
  const turningOff = pending.filter(([, value]) => !value).length
  const restrictingFacilities = audienceDirty && audience.mode === 'jobTitle'

  const setToggle = (key: string, next: boolean) => {
    setDraft((current) => {
      const updated = { ...current }
      if (saved[key] === next) delete updated[key]
      else updated[key] = next
      return updated
    })
  }

  const applyResult = (result: ModuleChangeResponse) => {
    const state: PortalModulesResponse = {
      modules: result.modules,
      updatedAt: result.updatedAt,
      updatedBy: result.updatedBy,
      refreshSeconds: result.refreshSeconds,
      isAdmin: result.isAdmin,
    }
    queryClient.setQueryData<AdminPortalModulesResponse>(ADMIN_QUERY_KEY, (current) =>
      current ? { ...current, ...state, audiences: result.audiences ?? current.audiences } : current,
    )
    queryClient.setQueryData(PORTAL_MODULES_QUERY_KEY, state)
    cachePortalModules(state)
    void queryClient.invalidateQueries({ queryKey: ['admin', 'portal-modules', 'audit'] })
    setDraft({})
    setAudienceDraft(null)
    setNote('')
  }

  const reportResult = (result: ModuleChangeResponse, successTitle: string) => {
    if (!result.change) {
      toast.info('Nothing to change — the portal already matches these settings.')
      return
    }
    toast.success(`${result.change.changes.length} setting(s) updated. Staff see the change on their next refresh.`, successTitle)
    if (!result.auditSaved) {
      toast.warning('Settings were saved, but the audit log could not be written. Check the server log.')
    }
  }

  const saveMutation = useMutation({
    mutationFn: (payload: { toggles: Record<string, boolean>; note: string; audiences?: { facilities: ModuleAudience } }) =>
      updatePortalModules(payload.toggles, payload.note, payload.audiences),
    onSuccess: (result) => {
      applyResult(result)
      reportResult(result, 'Modules updated')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Please try again.', 'Save failed'),
  })

  const resetMutation = useMutation({
    mutationFn: () => resetPortalModules(note.trim()),
    onSuccess: (result) => {
      applyResult(result)
      reportResult(result, 'Defaults restored')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Please try again.', 'Reset failed'),
  })

  const busy = saveMutation.isPending || resetMutation.isPending

  const save = async () => {
    if (turningOff > 0 || restrictingFacilities) {
      const title = restrictingFacilities
        ? 'Limit Facilities to the selected job titles?'
        : `Turn off ${turningOff} item${turningOff === 1 ? '' : 's'}?`
      const message = restrictingFacilities
        ? audience.jobTitles.length === 0
          ? 'Facilities will be hidden from every employee until you add a job title. Approvers can still open an existing facility document from Approvals.'
          : `Facilities will show only for: ${audience.jobTitles.join(', ')}. Other employees lose the menu straight away. Approvers can still open an existing facility document from Approvals.`
        : 'Staff lose access to the switched-off modules straight away, including pages they already have open.'
      const ok = await confirm({
        title,
        message,
        confirmLabel: 'Apply changes',
        tone: 'danger',
      })
      if (!ok) return
    }
    saveMutation.mutate({
      toggles: draft,
      note: note.trim(),
      ...(audienceDirty ? { audiences: { facilities: audience } } : {}),
    })
  }

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset to default settings?',
      message: 'Every module and feature will be switched back on. Unsaved changes on this page are discarded.',
      confirmLabel: 'Reset to defaults',
      tone: 'danger',
    })
    if (ok) resetMutation.mutate()
  }

  const modules = data?.modules ?? []
  const totalFeatures = modules.reduce((sum, module) => sum + module.features.length, 0)
  const liveFeatures = modules.reduce(
    (sum, module) => sum + module.features.filter((feature) => feature.effectiveEnabled).length,
    0,
  )
  const modulesOn = modules.filter((module) => module.enabled).length

  return (
    <PageWrapper
      title="Module Management"
      description="Turn SSP modules and features on or off. Facilities can be limited to selected job titles. Changes are logged."
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void adminQuery.refetch()
              void recentAudit.refetch()
            }}
            disabled={adminQuery.isFetching}
          >
            <RefreshCw className={cn('h-4 w-4', adminQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void reset()} disabled={busy || !data}>
            <RotateCcw className="h-4 w-4" />
            Reset to defaults
          </Button>
          <Button asChild variant="default" size="sm">
            <Link to="/admin/audit-log">
              <History className="h-4 w-4" />
              Audit log
            </Link>
          </Button>
        </>
      }
    >
      {adminQuery.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {adminQuery.error instanceof Error ? adminQuery.error.message : 'Module settings could not be loaded.'}
        </div>
      ) : adminQuery.isLoading || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryTile label="Modules enabled" value={`${modulesOn} / ${modules.length}`} />
            <SummaryTile label="Features available to staff" value={`${liveFeatures} / ${totalFeatures}`} />
            <SummaryTile
              label="Last change"
              value={data.updatedAt ? formatDateTime(data.updatedAt) : 'Defaults (never changed)'}
              detail={data.updatedBy ? `by ${data.updatedBy.name} (${data.updatedBy.employeeNo})` : undefined}
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-4">
              {modules.map((module) => (
                <ModuleCard
                  key={module.key}
                  module={module}
                  valueOf={valueOf}
                  draft={draft}
                  onToggle={setToggle}
                  disabled={busy}
                  audience={
                    module.key === 'facilities'
                      ? {
                          value: audience,
                          dirty: audienceDirty,
                          jobTitle: employee?.jobTitle,
                          onChange: (next) => setAudienceDraft(sameAudience(next, savedAudience) ? null : next),
                        }
                      : undefined
                  }
                />
              ))}
            </div>

            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[var(--portal-navy)]" />
                    Recent changes
                  </CardTitle>
                  <CardDescription>Latest five entries from the module audit log.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {recentAudit.isLoading ? (
                    <Skeleton className="h-24 w-full" />
                  ) : (recentAudit.data ?? []).length === 0 ? (
                    <p className="text-sm text-slate-500">No changes yet. All modules are on their defaults.</p>
                  ) : (
                    (recentAudit.data ?? []).map((entry) => <RecentChange key={entry.id} entry={entry} />)
                  )}
                  <Link to="/admin/audit-log" className="inline-block text-sm font-semibold text-[var(--portal-navy)] hover:text-[var(--portal-orange)]">
                    View full audit log →
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-[var(--portal-navy)]" />
                    How it works
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-slate-600">
                  <p>Switching a module off hides its menu items and dashboard links and blocks its pages and API calls.</p>
                  <p>Turning a module off overrides its features. Their own switches are kept for when the module is turned back on.</p>
                  <p>
                    Facilities can stay on for everyone, or only for the job titles you list. Facility matches Facility Officer. Other staff do not see the menu. An approver can still open a facility document from Approvals.
                  </p>
                  <p>
                    Medical Claim and Staff Claims share one Business Central document. Each page hides on its own. A medical line needs Medical Claim; any other claim line needs Staff Claims. Opening an existing claim stays available while either switch is on.
                  </p>
                  <p>
                    Approvers can still open a document from the approval queue after its module is switched off. They cannot raise a new one.
                  </p>
                  <p>
                    Dashboard, Change Password, HOD, CEO, reports (including the gate pass log) and Administration stay available.
                  </p>
                  <p>
                    Open sessions pick up a change within {data.refreshSeconds} seconds. Settings are kept outside the suite folder, so a new version and a second port do not wipe them.
                  </p>
                  <p className="break-all text-xs text-slate-500">Stored in {data.storage.settingsFile}</p>
                </CardContent>
              </Card>
            </div>
          </div>

          {unsavedCount > 0 ? (
            <div className="portal-panel sticky bottom-3 z-20 border-amber-300/80 p-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <p className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900">
                  <ToggleRight className="h-4 w-4 text-[var(--portal-orange)]" />
                  {unsavedCount} unsaved change{unsavedCount === 1 ? '' : 's'}
                </p>
                <Input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                  placeholder="Reason for change (optional, saved in the audit log)"
                  className="lg:flex-1"
                />
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setDraft({})
                      setAudienceDraft(null)
                    }}
                    disabled={busy}
                  >
                    Discard
                  </Button>
                  <Button type="button" variant="accent" onClick={() => void save()} disabled={busy}>
                    {saveMutation.isPending ? 'Applying…' : 'Apply changes'}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </PageWrapper>
  )
}

function SummaryTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="portal-panel p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-[var(--portal-navy)]">{value}</p>
      {detail ? <p className="mt-0.5 text-xs text-slate-500">{detail}</p> : null}
    </div>
  )
}

function ModuleCard({
  module,
  valueOf,
  draft,
  onToggle,
  disabled,
  audience,
}: {
  module: PortalModuleState
  valueOf: (key: string) => boolean
  draft: Record<string, boolean>
  onToggle: (key: string, next: boolean) => void
  disabled: boolean
  audience?: {
    value: ModuleAudience
    dirty: boolean
    jobTitle?: string
    onChange: (next: ModuleAudience) => void
  }
}) {
  const Icon = portalModuleIcons[module.key] ?? ToggleRight
  const moduleOn = valueOf(module.key)
  const featuresOn = module.features.filter((feature) => valueOf(feature.key)).length

  return (
    <Card className={cn('portal-panel overflow-hidden', !moduleOn && 'opacity-80')}>
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            moduleOn ? 'bg-[var(--portal-navy)] text-white' : 'bg-slate-200 text-slate-500',
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">{module.label}</h2>
            <ModuleStatusBadge moduleOn={moduleOn} featuresOn={featuresOn} total={module.features.length} />
            {module.key in draft ? <UnsavedMark /> : null}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{module.description}</p>
        </div>
        <Switch
          checked={moduleOn}
          onCheckedChange={(next) => onToggle(module.key, next)}
          disabled={disabled}
          aria-label={`${module.label} module`}
        />
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {module.features.map((feature) => {
          const featureOn = valueOf(feature.key)
          const live = moduleOn && featureOn
          return (
            <li key={feature.key} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className={cn('text-sm', live ? 'text-slate-800' : 'text-slate-400')}>
                  {feature.label}
                </span>
                {feature.key in draft ? <UnsavedMark /> : null}
              </div>
              <Switch
                checked={featureOn}
                onCheckedChange={(next) => onToggle(feature.key, next)}
                disabled={disabled}
                aria-label={feature.label}
                className="scale-90"
              />
            </li>
          )
        })}
      </ul>
      {audience ? (
        <FacilitiesAudience
          value={audience.value}
          dirty={audience.dirty}
          jobTitle={audience.jobTitle}
          disabled={disabled || !moduleOn}
          onChange={audience.onChange}
        />
      ) : null}
      {!moduleOn ? (
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500 sm:px-5">
          Module is off — all of its features are hidden from staff whatever their own switch says.
        </p>
      ) : null}
    </Card>
  )
}

function FacilitiesAudience({
  value,
  dirty,
  jobTitle,
  disabled,
  onChange,
}: {
  value: ModuleAudience
  dirty: boolean
  jobTitle?: string
  disabled: boolean
  onChange: (next: ModuleAudience) => void
}) {
  const [text, setText] = useState('')
  const add = () => {
    const title = text.trim().replace(/\s+/g, ' ')
    if (!title) return
    const exists = value.jobTitles.some((current) => current.toLowerCase() === title.toLowerCase())
    if (!exists) onChange({ ...value, jobTitles: [...value.jobTitles, title].slice(0, 40) })
    setText('')
  }
  const seesFacilities = value.mode === 'all' || jobTitleMatches(jobTitle, value.jobTitles)

  return (
    <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-slate-900">Who can see Facilities</p>
        {dirty ? <UnsavedMark /> : null}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        Use the job title from Business Central. A shorter phrase matches a longer title: Facility matches Facility Officer. Approvers who are not on this list can still open a facility document from Approvals.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={value.mode === 'all' ? 'default' : 'outline'}
          onClick={() => onChange({ ...value, mode: 'all' })}
          disabled={disabled}
        >
          All employees
        </Button>
        <Button
          type="button"
          size="sm"
          variant={value.mode === 'jobTitle' ? 'accent' : 'outline'}
          onClick={() => onChange({ ...value, mode: 'jobTitle' })}
          disabled={disabled}
        >
          Selected job titles
        </Button>
      </div>
      {value.mode === 'jobTitle' ? (
        <div className="mt-3 space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  add()
                }
              }}
              maxLength={80}
              placeholder="Job title, for example Facility Officer"
              disabled={disabled}
            />
            <Button type="button" variant="outline" onClick={add} disabled={disabled || !text.trim()}>
              Add
            </Button>
          </div>
          {value.jobTitles.length === 0 ? (
            <p className="text-xs font-medium text-amber-700">
              No job titles yet. Facilities stays hidden from everyone until you add one.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {value.jobTitles.map((title) => (
                <li key={title}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange({ ...value, jobTitles: value.jobTitles.filter((current) => current !== title) })}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[var(--portal-orange)] hover:text-[var(--portal-orange)] disabled:opacity-50"
                  >
                    {title} ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-slate-500">
            Your job title: {jobTitle?.trim() || 'not on your profile'}.{' '}
            {seesFacilities ? 'You would see Facilities.' : 'You would not see Facilities.'}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">Every employee sees Facilities while the module switch is on.</p>
      )}
    </div>
  )
}

function UnsavedMark() {
  return (
    <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--portal-orange)]">
      Unsaved
    </span>
  )
}

function RecentChange({ entry }: { entry: ModuleAuditEntry }) {
  const lines = describeModuleAuditChanges(entry)
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
      <p className="text-xs text-slate-500">
        {formatDateTime(entry.at)} · {entry.actor.name}
      </p>
      {entry.action === 'reset' ? <p className="mt-1 text-xs font-semibold text-slate-700">Reset to defaults</p> : null}
      <ul className="mt-1 space-y-0.5 text-sm text-slate-800">
        {lines.slice(0, 3).map((line) => (
          <li key={line}>{line}</li>
        ))}
        {lines.length > 3 ? <li className="text-xs text-slate-500">+{lines.length - 3} more</li> : null}
      </ul>
      {entry.note ? <p className="mt-1 text-xs italic text-slate-500">“{entry.note}”</p> : null}
    </div>
  )
}
