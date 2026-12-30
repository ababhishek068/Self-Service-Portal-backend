import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  createModuleSettingsStore,
  defaultModuleToggles,
  featuresForApiRequest,
  withPortalAdminRole,
} from './portalModules.js'

const admin = { employeeNo: 'EMP0001', name: 'Portal Admin' }
const GATE_PASS = ['gatePass.storeIssue', 'gatePass.transferOrder', 'gatePass.assetTransfer', 'gatePass.maintenance']

describe('featuresForApiRequest', () => {
  it('maps generic request calls by module name and by request id', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests', query: { module: 'imprest' } }), [
      'finance.advance',
    ])
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests', body: { module: 'imprestSurrender' } }),
      ['finance.advanceSettlement'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests/imprestSurrender-ADS0001/submit' }),
      ['finance.advanceSettlement'],
    )
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests/leave-LV0042' }), [
      'hr.leave',
      'approvals.queue',
    ])
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests', body: { module: 'purchaseRequisition' } }),
      ['procurement.localPurchase'],
    )
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests', query: { module: 'gatePass' } }), GATE_PASS)
  })

  it('splits the leave pages', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/leave/types' }), ['hr.leave', 'hr.leaveStatement'])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/leave/statement' }), ['hr.leaveStatement'])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/leave/schedule' }), ['hr.leavePlanner'])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/leave' }), ['hr.leave'])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/staff/leave/types' }), [
      'hr.leave',
      'hr.leaveStatement',
    ])
  })

  it('lets the Overtime Payment page read Stage 1 requests but only the Stage 1 page write them', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/hr/overtime-work' }), [
      'hr.overtime',
      'hr.overtimePayment',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/hr/overtime/context' }), [
      'hr.overtime',
      'hr.overtimePayment',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/hr/overtime-work' }), ['hr.overtime'])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/hr/overtime-payments' }), ['hr.overtimePayment'])
  })

  it('maps legacy /staff routes and leaves shared endpoints ungated', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/staff/store-requisition' }), [
      'operations.storeRequisition',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/staff/gate-pass' }), GATE_PASS)
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/approvals/decide' }), ['approvals.queue'])
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/dashboard/summary' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/lookups/departments' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/auth/me' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/portal-modules' }), null)
    assert.equal(featuresForApiRequest({ method: 'PUT', path: '/admin/portal-modules' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/hod/team-requests' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/payroll/master-roll' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/reports/gate-pass-log' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/reports/leave-balance' }), null)
    assert.equal(featuresForApiRequest({ method: 'POST', path: '/auth/change-password' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/portal-build' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/profile/details' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/profile/medical-dependants' }), null)
  })

  it('keeps in-flight workflow helpers open', () => {
    // Overtime Payment and store manager screens use the project lookup; the dashboard reads store roles.
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/local-purchase/projects' }), null)
    assert.equal(featuresForApiRequest({ method: 'POST', path: '/local-purchase/LPR0001/action' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/store-requisition/my-roles' }), null)
    assert.equal(featuresForApiRequest({ method: 'GET', path: '/store-requisition/options' }), null)
    assert.equal(
      featuresForApiRequest({ method: 'POST', path: '/requests/purchaseRequisition-LPR0001/local-purchase' }),
      null,
    )
    assert.equal(
      featuresForApiRequest({ method: 'PUT', path: '/requests/storeRequisition-SR0001/store-process' }),
      null,
    )
    assert.equal(
      featuresForApiRequest({ method: 'POST', path: '/requests/storeRequisition-SR0001/lines/10000/receive' }),
      null,
    )
    // Owner actions on the same documents still need the module.
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests/purchaseRequisition-LPR0001/submit' }),
      ['procurement.localPurchase'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests/storeRequisition-SR0001/lines' }),
      ['operations.storeRequisition'],
    )
  })

  it('maps the remaining ABH pages', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/advance-payment/ADV0001' }), [
      'finance.advance',
      'finance.advanceSettlement',
    ])
    assert.equal(featuresForApiRequest({ method: 'POST', path: '/advance-payment/ADV0001/create-pv' }), null)
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/advance-settlement/save' }), [
      'finance.advanceSettlement',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/finance/payment-vouchers' }), [
      'finance.paymentVouchers',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/service-facility-requests' }), [
      'operations.serviceFacility',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/documents/acknowledgment' }), [
      'resources.policies',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/ict/helpdesk/tickets' }), ['ict.helpdesk'])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/profile/changes' }), ['profile.employeeProfile'])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/payroll/payslip/pdf' }), ['hr.payslip'])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/hr/service-letters' }), ['hr.requestLetters'])
  })

  it('keeps the shared staff-claim document readable when either claim switch is on', () => {
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests', query: { module: 'staffClaim' } }), [
      'finance.staffClaims',
      'finance.medicalClaim',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'GET', path: '/requests/staffClaim-1522' }), [
      'finance.staffClaims',
      'finance.medicalClaim',
      'approvals.queue',
    ])
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/requests/staffClaim-1522/submit' }), [
      'finance.staffClaims',
      'finance.medicalClaim',
    ])
  })

  it('sends a medical write to Medical Claim and any other claim line to Staff Claims', () => {
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/requests',
        body: { module: 'staffClaim', purpose: 'Medical Claim', claimDescription: 'Medical Claim', title: 'Medical Claim' },
      }),
      ['finance.medicalClaim'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'POST', path: '/requests/staffClaim-1522/lines', body: { claimType: 'MEDICAL' } }),
      ['finance.medicalClaim'],
    )
    assert.deepEqual(
      featuresForApiRequest({ method: 'PATCH', path: '/requests/staffClaim-1522', body: { IsMedicalClaim: true } }),
      ['finance.medicalClaim'],
    )
    assert.deepEqual(
      featuresForApiRequest({
        method: 'POST',
        path: '/requests',
        body: { module: 'staffClaim', lines: [{ claimType: 'PER & ACC' }] },
      }),
      ['finance.staffClaims'],
    )
    assert.deepEqual(featuresForApiRequest({ method: 'POST', path: '/staff/claim', body: { claimType: 'ACC' } }), [
      'finance.staffClaims',
    ])
  })
})

describe('module settings store', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'essp-modules-'))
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
    assert.equal(store.isEnabled('finance.advance'), false)
    assert.equal(store.isEnabled('finance.medicalClaim'), false)
    assert.equal(store.isEnabled('hr.leave'), true)
    store.update({ gatePass: false }, admin)
    assert.equal(store.isEnabled('gatePass.storeIssue'), false)

    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('finance.advance'), false)
    assert.equal(reloaded.snapshot().updatedBy?.employeeNo, 'EMP0001')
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
        ['hr.payslip', false, true],
        ['hr.performance', true, false],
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
    store.update({ approvals: false, 'orders.transferOrders': false }, admin)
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

  it('drops keys from another catalog when loading', () => {
    const store = createModuleSettingsStore(dir)
    writeFileSync(
      store.paths.settingsFile,
      `${JSON.stringify({ toggles: { facilities: false, 'general.fuel': false, 'hr.attendance': false } })}\n`,
    )
    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('hr.attendance'), false)
    assert.equal('facilities' in reloaded.snapshot().toggles, false)
    assert.equal(reloaded.isEnabled('operations.fuel'), true)
  })

  it('falls back to the backup when the settings file is corrupt', () => {
    const store = createModuleSettingsStore(dir)
    store.update({ operations: false }, admin)
    store.update({ 'operations.fuel': false }, admin)
    writeFileSync(store.paths.settingsFile, '{ not json')
    const reloaded = createModuleSettingsStore(dir)
    assert.equal(reloaded.isEnabled('operations.maintenance'), false)
    assert.equal(reloaded.snapshot().toggles['operations.fuel'], true)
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
    const user = withPortalAdminRole({ employeeNo: 'EMP9999', roles: ['staff', 'portalAdmin'] })
    assert.deepEqual(user.roles, ['staff'])
  })
})
