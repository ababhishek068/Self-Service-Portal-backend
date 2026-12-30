import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  createModuleSettingsStore,
  defaultModuleAudiences,
  defaultModuleToggles,
  featuresForApiRequest,
  jobTitleMatchesList,
  withPortalAdminRole,
} from './portalModules.js'

const admin = { employeeNo: 'HB0001', name: 'Portal Admin' }

describe('featuresForApiRequest', () => {
  it('maps generic request calls by module name and by request id', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests', query: { module: 'imprest' } }), [
      'finance.imprest',
    ])
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests', body: { module: 'imprestSurrender' } }),
      ['finance.imprestSurrender'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests/imprestSurrender-IS0001/submit' }),
      ['finance.imprestSurrender'],
    )
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests/leave-LA0042' }), [
      'hr.leave',
      'approvals.queue',
    ])
  })

  it('keeps leave types and balances open for either leave feature', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/leave/types' }), ['hr.leave', 'hr.leaveStatement'])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/leave/statement' }), ['hr.leaveStatement'])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/leave' }), ['hr.leave'])
  })

  it('splits emergency staff loans from other HR letters on create', () => {
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/hr/service-letters',
        body: { letterType: 'emergency-staff-loan' },
      }),
      ['hr.emergencyStaffLoan'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/hr/service-letters', body: { letterType: 'embassy' } }),
      ['hr.requestLetters'],
    )
  })

  it('maps legacy /staff routes and leaves shared endpoints ungated', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/staff/store-requisition' }), [
      'store.storeRequisition',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/staff/approvals/decide' }), ['approvals.queue'])
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/dashboard/summary' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/lookups/departments' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/me' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/admin/portal-modules' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/hod/team-requests' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/ceo/master-roll' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/reports/gate-pass-log' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/reports/leave-balance' }), null)
    assert.equal(featuresForApiRequest({ method: 'POST', path: '/auth/change-password' }), null)
  })

  it('keeps the shared staff-claim document readable when either claim switch is on', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests', query: { module: 'staffClaim' } }), [
      'finance.staffClaims',
      'hr.medicalClaim',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests/staffClaim-1522' }), [
      'finance.staffClaims',
      'hr.medicalClaim',
      'approvals.queue',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/requests/staffClaim-1522/submit' }), [
      'finance.staffClaims',
      'hr.medicalClaim',
    ])
  })

  it('sends a medical write to Medical Claim and any other claim line to Staff Claims', () => {
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/requests',
        body: { module: 'staffClaim', purpose: 'Medical Claim', title: 'Medical Claim' },
      }),
      ['hr.medicalClaim'],
    )
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/requests/staffClaim-1522/lines',
        body: { claimType: 'MEDICAL' },
      }),
      ['hr.medicalClaim'],
    )
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/requests',
        body: { module: 'staffClaim', lines: [{ claimType: 'PER & ACC' }] },
      }),
      ['finance.staffClaims'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/staff/claim', body: { claimType: 'ACC' } }),
      ['finance.staffClaims'],
    )
  })
})

describe('module settings store', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ssp-modules-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('starts with every module enabled', () => {
    const store = createModuleSettingsStore(dir)
    assert.deepEqual(store.snapshot().toggles, defaultModuleToggles())
    assert.equal(store.isEnabled('hr.leave'), true)
  })

  it('disables a feature when its module is switched off and persists across restarts', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ finance: false }, admin, 'Month-end freeze')
    assert.equal(store.isEnabled('finance.imprest'), false)
    assert.equal(store.isEnabled('finance.staffClaims'), false)
    assert.equal(store.isEnabled('hr.medicalClaim'), true)
    assert.equal(store.isEnabled('hr.leave'), true)
    store.update({ facilities: false }, admin)
    assert.equal(store.isEnabled('store.purchaseRequisition'), false)
    assert.equal(store.isEnabled('general.gatePass'), false)

    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('finance.imprest'), false)
    assert.equal(reloaded.snapshot().updatedBy?.employeeNo, 'HB0001')
  })

  it('records who changed what in the audit log, newest first', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ 'hr.payslip': false }, admin, 'Payroll run')
    store.update({ 'hr.payslip': true, 'hr.performance': false }, admin)
    const entries = store.readAudit()
    assert.equal(entries.length, 2)
    assert.deepEqual(
      entries[0]!.changes.map((change) => [change.key, change.from, change.to]),
      [
        ['hr.performance', true, false],
        ['hr.payslip', false, true],
      ],
    )
    assert.equal(entries[1]!.note, 'Payroll run')
    assert.equal(entries[1]!.actor.name, 'Portal Admin')
  })

  it('does not log a change when nothing changed', () => {
    const store = createModuleSettingsStore(dir)
    const result = store.update({ hr: true }, admin)
    assert.equal(result.entry, null)
    assert.deepEqual(store.readAudit(), [])
  })

  it('resets to defaults and logs the reset', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ approvals: false, 'store.transferOrder': false }, admin)
    store.reset(admin, 'Back to normal')
    assert.deepEqual(store.snapshot().toggles, defaultModuleToggles())
    const [latest] = store.readAudit()
    assert.equal(latest!.action, 'reset')
    assert.equal(latest!.changes.length, 2)
  })

  it('rejects unknown keys without changing state', () => {
    const store = createModuleSettingsStore(dir)
    assert.throws(() => store.update({ 'hr.unknown': false }, admin), /Unknown module or feature/)
    assert.deepEqual(store.snapshot().toggles, defaultModuleToggles())
  })

  it('falls back to the backup when the settings file is corrupt', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ facilities: false }, admin)
    store.update({ 'general.fuel': false }, admin)
    writeFileSync(store.paths.settingsFile, '{ not json')
    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('general.transport'), false)
    assert.equal(reloaded.snapshot().toggles['general.fuel'], true)
  })

  it('folds an older General/Store split into Facilities without turning the rest off', () => {
    const store = createModuleSettingsStore(dir)
    const toggles = { ...defaultModuleToggles(), general: false, store: true, 'general.fuel': true }
    delete (toggles as Record<string, unknown>).facilities
    writeFileSync(store.paths.settingsFile, `${JSON.stringify({ toggles })}\n`)
    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('facilities'), true)
    assert.equal(reloaded.isEnabled('general.fuel'), false)
    assert.equal(reloaded.isEnabled('general.transport'), false)
    assert.equal(reloaded.isEnabled('store.purchaseRequisition'), true)
    assert.equal(reloaded.isEnabled('approvals.hodTeam'), true)
  })

  it('limits Facilities to matching job titles and still lets an approver open the document', () => {
    const store = createModuleSettingsStore(dir)
    store.save(
      { audiences: { facilities: { mode: 'jobTitle', jobTitles: ['Facility', 'Store Keeper'] } } },
      admin,
      'Facilities staff only',
    )
    assert.equal(store.isOpenFor('Facility Officer', 'general.gatePass'), true)
    assert.equal(store.isOpenFor('Senior Store Keeper', 'store.purchaseRequisition'), true)
    assert.equal(store.isOpenFor('Human Resource Manager', 'general.transport'), false)
    assert.equal(store.isOpenFor('STAFF', 'general.fuel'), false)
    assert.equal(store.isOpenFor('', 'store.storeRequisition'), false)
    assert.equal(store.isEnabled('general.gatePass'), true)
    assert.equal(store.isOpenFor('Human Resource Manager', 'approvals.queue'), true)
    assert.equal(store.isOpenFor('Human Resource Manager', 'hr.leave'), true)

    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isOpenFor('Facility Supervisor', 'general.maintenance'), true)
    assert.deepEqual(reloaded.snapshot().audiences.facilities?.jobTitles, ['Facility', 'Store Keeper'])
    const [latest] = reloaded.readAudit()
    assert.equal(latest?.changes[0]?.key, 'facilities.audience')
    assert.equal(latest?.changes[0]?.from, 'Everyone')
    assert.equal(latest?.changes[0]?.to, 'Job titles: Facility, Store Keeper')
  })

  it('treats an empty job-title list as hidden, and reset restores everyone', () => {
    const store = createModuleSettingsStore(dir)
    store.save({ audiences: { facilities: { mode: 'jobTitle', jobTitles: [] } } }, admin)
    assert.equal(store.isOpenFor('Facility Officer', 'general.gatePass'), false)
    store.reset(admin, 'Open facilities again')
    assert.deepEqual(store.snapshot().audiences, defaultModuleAudiences())
    assert.equal(store.isOpenFor('Human Resource Manager', 'store.transferOrder'), true)
  })

  it('rejects a job-title rule on a module that stays open to every employee', () => {
    const store = createModuleSettingsStore(dir)
    assert.throws(
      () => store.save({ audiences: { hr: { mode: 'jobTitle', jobTitles: ['HR Officer'] } } }, admin),
      /Job titles can only be set for: facilities/,
    )
  })

  it('matches a job title as the whole title or as a phrase inside it', () => {
    assert.equal(jobTitleMatchesList('Facility Officer', ['facility']), true)
    assert.equal(jobTitleMatchesList('Head of Facility', ['Facility']), true)
    assert.equal(jobTitleMatchesList('Facilities Manager', ['Facility']), false)
    assert.equal(jobTitleMatchesList('IT Officer', ['Officer']), true)
    assert.equal(jobTitleMatchesList('STAFF', ['Staff']), false)
  })

  it('skips a torn last audit line', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ profile: false }, admin)
    writeFileSync(store.paths.auditFile, `${readFileSync(store.paths.auditFile, 'utf8')}{"id":`)
    assert.equal(store.readAudit().length, 1)
  })
})

describe('withPortalAdminRole', () => {
  it('removes a stale portalAdmin role when the employee is not configured as admin', () => {
    const user = withPortalAdminRole({ employeeNo: 'HB9999', roles: ['staff', 'portalAdmin'] })
    assert.deepEqual(user.roles, ['staff'])
  })
})
