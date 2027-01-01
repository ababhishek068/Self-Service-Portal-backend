import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Request } from 'express'
import {
  APPROVAL_TABLE_IDS,
  approvalTableFilter,
  approvalTableIdsFor,
  resolveApprovalModuleFromTableId,
} from './approvalTableIds.js'
import {
  findFrontendModuleSpec,
  findModuleSpec,
  gatePassListFilterParts,
  gatePassSourceFromQuery,
  gatePassSourceFromRow,
  isMedicalClaimType,
  passengerTypeCode,
  transportRequestTypeCode,
  approvalDocumentNoCandidates,
  fitUserIdForBcField,
  ownerFilterClause,
  portalApprovalEntryFilter,
  safeOwnerFilterValues,
} from './staffModules.js'
import {
  codeunitSoapNamespace,
  deriveCodeunitSoapUrl,
  soapFaultMessage,
} from './bcClient.js'
import {
  normalizeSequentialApprovalStatuses,
  resolveLeaveApprovalSteps,
} from './leaveApprovalSteps.js'
import { latestLeaveApprovalCycleEntries } from './erpMappings.js'
import {
  isHalfDaySelection,
  halfDayOptionValue,
  formatBcSoapDate,
  normalizeLeaveStartDate,
  parseLeaveDatesReturn,
  computeLeaveDatesFallback,
  leaveDatesArePlausible,
  leaveTypeIsAnnual,
  leaveTypeMatchesGender,
  halfDayRequiresAnnualLeave,
  employeeLeaveMetrics,
  resolveAnnualLeaveBalance,
  resolveAnnualLeaveEntitlement,
} from './staff.js'
import {
  approvalModule,
  attendanceRow,
  enrichGatePassRowDimensions,
  mapApprovalSteps,
  mapModuleLines,
  transportRequestTypeLabel,
  userSetupIdentityCandidates,
} from './portalApi.js'
import {
  cachedPasswordResetTokenMatches,
  cachePasswordResetToken,
  clearCachedPasswordResetToken,
  employeeResetToken,
  employeeResetTokenIsExpired,
  employeeResetTokenMatches,
  jobTitleNeedsRefresh,
  matchUserSetupFallbackRow,
  resetTokenIsExpired,
  type AuthUser,
} from './auth.js'
import { inferEmployeeJobId, resolveEmployeeJobTitle, pickDimensionCodeFromRow } from './employeeProfile.js'
import {
  documentStatusFromBc,
  injectSalaryAdvanceSalaryHint,
  mapRequest,
  resolveLeaveStatus,
  leaveIsPendingInBc,
  resolveSalaryAdvanceAmount,
} from './erpMappings.js'
import {
  bcDocumentStatus,
  canRequestApprovalForSpec,
  requestApprovalBlockedMessage,
} from './requestWorkflow.js'

describe('jobTitleNeedsRefresh', () => {
  it('refreshes missing titles, the STAFF fallback, and raw BC job codes', () => {
    assert.equal(jobTitleNeedsRefresh(''), true)
    assert.equal(jobTitleNeedsRefresh('STAFF'), true)
    assert.equal(jobTitleNeedsRefresh('DHM'), true)
  })

  it('keeps a resolved Business Central job title', () => {
    assert.equal(jobTitleNeedsRefresh('Human Resource Manager'), false)
  })
})

describe('approvalTableIds', () => {
  it('uses canonical ESS table IDs', () => {
    assert.equal(APPROVAL_TABLE_IDS.leave, 50532)
    assert.equal(APPROVAL_TABLE_IDS.gatePass, 50296)
    assert.equal(APPROVAL_TABLE_IDS.transport, 50863)
    assert.equal(APPROVAL_TABLE_IDS.fuel, 50865)
    assert.equal(APPROVAL_TABLE_IDS.transferOrder, 5740)
    assert.equal(APPROVAL_TABLE_IDS.salaryAdvance, 50880)
    assert.equal(APPROVAL_TABLE_IDS.assetTransfer, 50278)
  })

  it('includes legacy imprest IDs in filters', () => {
    assert.deepEqual(approvalTableIdsFor('imprest'), [50891, 52202786])
    assert.match(approvalTableFilter('imprest'), /50891/)
    assert.match(approvalTableFilter('imprest'), /52202786/)
  })

  it('maps approval queue modules from table IDs', () => {
    assert.equal(resolveApprovalModuleFromTableId(50532), 'leave')
    assert.equal(resolveApprovalModuleFromTableId(50296), 'gatePass')
    assert.equal(resolveApprovalModuleFromTableId(61801), 'transport')
    assert.equal(resolveApprovalModuleFromTableId(50865), 'fuelRequest')
    assert.equal(resolveApprovalModuleFromTableId(5740), 'transferOrder')
    assert.equal(resolveApprovalModuleFromTableId(50880), 'salaryAdvance')
    assert.equal(resolveApprovalModuleFromTableId(50278), 'assetTransfer')
    assert.equal(resolveApprovalModuleFromTableId(52202786), 'imprest')
    assert.equal(resolveApprovalModuleFromTableId(0, 'Transport Request'), 'transport')
    assert.equal(resolveApprovalModuleFromTableId(0, 'Training Request'), 'training')
  })
})

describe('passengerTypeCode', () => {
  it('maps internal staff labels to BC Staff', () => {
    assert.equal(passengerTypeCode('internal'), 'Staff')
    assert.equal(passengerTypeCode('Internal'), 'Staff')
    assert.equal(passengerTypeCode('Staff'), 'Staff')
    assert.equal(passengerTypeCode('External'), 'External')
  })
})

describe('transport request type mapping', () => {
  it('preserves City and Field Trip as distinct Business Central option values', () => {
    assert.equal(transportRequestTypeCode('City'), 0)
    assert.equal(transportRequestTypeCode('Field Trip'), 1)
    assert.equal(transportRequestTypeCode('1'), 1)
  })

  it('presents Business Central option values as readable labels', () => {
    assert.equal(transportRequestTypeLabel(0), 'City')
    assert.equal(transportRequestTypeLabel('1'), 'Field Trip')
    assert.equal(transportRequestTypeLabel('Field'), 'Field Trip')
  })
})

describe('gatePassFilters', () => {
  const user = { employeeNo: 'E0083' } as Parameters<typeof gatePassListFilterParts>[1]

  it('matches the four ESS Gate Pass source values', () => {
    assert.equal(gatePassSourceFromQuery('storeIssue'), 'storeIssue')
    assert.equal(gatePassSourceFromQuery('transferOrder'), 'transferOrder')
    assert.equal(gatePassSourceFromQuery('assetTransfer'), 'assetTransfer')
    assert.equal(gatePassSourceFromQuery('maintenance'), 'maintenance')
    assert.equal(gatePassSourceFromRow({ Linkto: 'Store Issue' }), 'storeIssue')
    assert.equal(gatePassSourceFromRow({ LinkTo: 'Transfer Order' }), 'transferOrder')
    assert.equal(gatePassSourceFromRow({ Link_To: 'Asset Transfer' }), 'assetTransfer')
    assert.equal(gatePassSourceFromRow({ Link_To: 'Maintenance' }), 'maintenance')
  })

  it('scopes employee-owned Store Issue and Maintenance gate passes', () => {
    assert.deepEqual(gatePassListFilterParts('storeIssue', user), [
      "EmployeeNo eq 'E0083'",
      "Linkto eq 'Store Issue'",
    ])
    assert.deepEqual(gatePassListFilterParts('transferOrder', user), [
      "Linkto eq 'Transfer Order'",
    ])
    assert.deepEqual(gatePassListFilterParts('assetTransfer', user), [
      "Linkto eq 'Asset Transfer'",
    ])
    assert.deepEqual(gatePassListFilterParts('maintenance', user), [
      "EmployeeNo eq 'E0083'",
      "Linkto eq 'Maintenance'",
    ])
  })
})

describe('gate pass employee dimensions', () => {
  it('uses each gate-pass owner employee card for department and sector', () => {
    const row = enrichGatePassRowDimensions(
      {
        GatePassNo: 'IS000015',
        EmployeeNo: 'E0021',
        EmployeeName: 'Meseret Awoke Admassie',
        Linkto: 'Asset Transfer',
      },
      {
        No: 'E0021',
        GlobalDimension1Code: 'TRR',
        DepartmentName: 'Total Reward and Recognition',
        GlobalDimension2Code: 'CS',
        BranchName: 'Corporate Services',
      },
    )

    assert.equal(row.DistrictDepartmentName, 'Total Reward and Recognition')
    assert.equal(row.SectorName, 'Corporate Services')
  })

  it('preserves dimensions already supplied by QyGatePass', () => {
    const row = enrichGatePassRowDimensions(
      {
        GatePassNo: 'IS000016',
        EmployeeNo: 'E0083',
        DistrictDepartmentName: 'Learning and Development',
        SectorName: 'Human Capital',
      },
      {
        DepartmentName: 'Wrong fallback',
        BranchName: 'Wrong fallback',
      },
    )

    assert.equal(row.DistrictDepartmentName, 'Learning and Development')
    assert.equal(row.SectorName, 'Human Capital')
  })
})

describe('portalApprovalEntryFilter', () => {
  it('accepts canonical and legacy table IDs for imprest', () => {
    const spec = findFrontendModuleSpec('imprest')
    assert.ok(spec)
    const filter = portalApprovalEntryFilter(spec, 'IMP/001')
    assert.match(filter, /50891/)
    assert.match(filter, /52202786/)
  })

  it('uses document number only when ESS does not declare a table ID', () => {
    const spec = findFrontendModuleSpec('training')
    assert.ok(spec)
    assert.equal(portalApprovalEntryFilter(spec, 'TRN/001'), "DocumentNo eq 'TRN/001'")
  })

  it('includes transport table ID in the primary filter', () => {
    const spec = findFrontendModuleSpec('transport')
    assert.ok(spec)
    const filter = portalApprovalEntryFilter(spec, 'TRN-001')
    assert.match(filter, /61801/)
    assert.match(filter, /DocumentNo eq 'TRN-001'/)
  })
})

describe('soapFaultMessage', () => {
  it('extracts a readable Business Central fault without returning the envelope', () => {
    const xml = '<s:Fault><faultstring xml:lang="en-US">The value &quot;0&quot; cannot be evaluated.</faultstring></s:Fault>'
    assert.equal(soapFaultMessage(xml), 'The value "0" cannot be evaluated.')
  })
})

describe('dedicated codeunit SOAP endpoints', () => {
  it('replaces only the final service and preserves tenant parameters', () => {
    assert.equal(
      deriveCodeunitSoapUrl(
        'http://erp-app:2447/BC240/WS/HIJRA%20BANK/Codeunit/CuStaffPortal/?tenant=uat',
        'CuPortalAssetTransfer',
      ),
      'http://erp-app:2447/BC240/WS/HIJRA%20BANK/Codeunit/CuPortalAssetTransfer?tenant=uat',
    )
    assert.equal(
      codeunitSoapNamespace('CuPortalAssetTransfer'),
      'urn:microsoft-dynamics-schemas/codeunit/CuPortalAssetTransfer',
    )
  })
})

describe('isHalfDaySelection', () => {
  it('maps the portal selection to the Boolean required by Business Central', () => {
    assert.equal(isHalfDaySelection('0'), false)
    assert.equal(isHalfDaySelection('1'), true)
    assert.equal(isHalfDaySelection('2'), true)
  })
})

describe('halfDayOptionValue', () => {
  it('maps the portal selection to the integer required by GetLeaveDates', () => {
    assert.equal(halfDayOptionValue('0'), 0)
    assert.equal(halfDayOptionValue('1'), 1)
    assert.equal(halfDayOptionValue('2'), 2)
  })
})

describe('leaveTypeIsAnnual', () => {
  it('detects annual leave types from BC metadata', () => {
    assert.equal(leaveTypeIsAnnual({ Code: '0001' }), true)
    assert.equal(leaveTypeIsAnnual({ Code: 'LWOP', Annual: true }), true)
    assert.equal(leaveTypeIsAnnual({ Code: 'LWOP', Annual: 'Yes' }), true)
    assert.equal(leaveTypeIsAnnual({ Code: 'LWOP', Annual: false }), false)
  })
})

describe('halfDayRequiresAnnualLeave', () => {
  it('requires annual leave only for half-day selections', () => {
    assert.equal(halfDayRequiresAnnualLeave('0'), false)
    assert.equal(halfDayRequiresAnnualLeave('1'), true)
    assert.equal(halfDayRequiresAnnualLeave('2'), true)
  })
})

describe('employeeLeaveMetrics', () => {
  const user = { leaveBalance: 0 } as Parameters<typeof employeeLeaveMetrics>[1]

  it('reads earned leave and annual balance fields from BC employee OData', () => {
    const metrics = employeeLeaveMetrics(
      {
        EarnedLeaveDays: 16,
        Annual_Leave_balance: 16,
      },
      user,
    )
    assert.equal(metrics.earnedLeaveDays, 16)
    assert.equal(metrics.annualLeaveBalance, 16)
  })

  it('does not treat missing leave fields as zero', () => {
    const metrics = employeeLeaveMetrics({ No: 'ABH-114', FirstName: 'Hermon' }, user)
    assert.equal(metrics.earnedLeaveDays, null)
    assert.equal(metrics.leaveBalance, null)
  })
})

describe('resolveAnnualLeaveBalance', () => {
  it('prefers the employee card annual balance over the ledger when BC exposes it', () => {
    const metrics = { annualLeaveBalance: 16, earnedLeaveDays: 16 }
    assert.equal(resolveAnnualLeaveBalance(metrics, 0, 0), 16)
  })

  it('falls back to ledger when employee card fields are absent', () => {
    const metrics = { annualLeaveBalance: null, earnedLeaveDays: null }
    assert.equal(resolveAnnualLeaveBalance(metrics, 12, 0), 12)
  })
})

describe('latestLeaveApprovalCycleEntries', () => {
  it('keeps every approver in the current workflow, including steps sent at different times', () => {
    const entries = latestLeaveApprovalCycleEntries([
      {
        EntryNo: 10,
        ApproverID: 'SUPERVISOR',
        Status: 'Open',
        SequenceNo: 1,
        DateTimeSentforApproval: '2026-11-26T08:00:00Z',
      },
      {
        EntryNo: 11,
        ApproverID: 'HR',
        Status: 'Created',
        SequenceNo: 2,
        DateTimeSentforApproval: '2026-11-26T08:00:05Z',
      },
    ])
    assert.deepEqual(
      entries.map((entry) => entry.ApproverID),
      ['SUPERVISOR', 'HR'],
    )
  })

  it('drops a cancelled cycle and keeps the workflow from the new send', () => {
    const entries = latestLeaveApprovalCycleEntries([
      { EntryNo: 4, ApproverID: 'OLD', Status: 'Canceled', SequenceNo: 1 },
      { EntryNo: 8, ApproverID: 'SUPERVISOR', Status: 'Open', SequenceNo: 1 },
      { EntryNo: 9, ApproverID: 'HR', Status: 'Created', SequenceNo: 2 },
    ])
    assert.deepEqual(
      entries.map((entry) => entry.ApproverID),
      ['SUPERVISOR', 'HR'],
    )
  })
})

describe('resolveLeaveStatus pending direct approver', () => {
  it('stays pending when the leave header is pending even if Approval Status says Approved', () => {
    assert.equal(
      resolveLeaveStatus(
        { Status: 'Pending Approval', ApprovalStatus: 'Approved', ApplicationCode: 'LV00045' },
        [{ EntryNo: 1, DocumentNo: 'LV00045', Status: 'Approved', SequenceNo: 1, TableID: 50532 }],
      ),
      'Pending Approval',
    )
  })
})

describe('resolveLeaveApprovalSteps', () => {
  it('shows a pending placeholder when BC header is pending but entries are not ready yet', () => {
    const steps = resolveLeaveApprovalSteps(
      { ApplicationCode: 'LV00116', Status: 'Open', ApprovalStatus: 'Pending Approval' },
      [],
      'LV00116',
    )
    assert.equal(steps[0]?.actorName, 'Awaiting approver assignment')
  })

  it('maps BC approval entries to approver names after the leave is sent for approval', () => {
    const steps = resolveLeaveApprovalSteps(
      {
        ApplicationCode: 'LV00116',
        Status: 'Open',
        ApprovalStatus: 'Pending Approval',
      },
      [{ EntryNo: 10, ApproverID: 'HOD01', ApproverName: 'Jane Manager', Status: 'Open', SequenceNo: 1 }],
      'LV00116',
    )
    assert.equal(steps[0]?.actorName, 'Jane Manager')
    assert.equal(steps[0]?.status, 'Pending Approval')
  })

  it('discovers approver fields from leave header OData aliases', () => {
    const pendingSteps = resolveLeaveApprovalSteps(
      {
        ApplicationCode: 'LV00116',
        Status: 'Open',
        ApprovalStatus: 'Pending Approval',
        Current_Approver_ID: 'ABH-050',
        Current_Approver_Name: 'Finance Director',
      },
      [],
      'LV00116',
    )
    assert.equal(pendingSteps[0]?.actorName, 'Finance Director')
  })
})

describe('normalizeLeaveStartDate', () => {
  it('converts portal dates to yyyy-mm-dd for Business Central SOAP', () => {
    assert.equal(normalizeLeaveStartDate('2026-06-22'), '2026-06-22')
    assert.equal(normalizeLeaveStartDate('2026_06_22'), '2026-06-22')
    assert.equal(formatBcSoapDate('6/23/2026'), '2026-06-23')
    assert.equal(formatBcSoapDate('6/22/26'), '2026-06-22')
  })
})

describe('parseLeaveDatesReturn', () => {
  it('parses the Business Central GetLeaveDates payload', () => {
    assert.deepEqual(
      parseLeaveDatesReturn('EndDate=6/22/2026#ReturnDate=6/23/2026'),
      { endDate: '6/22/2026', returnDate: '6/23/2026' },
    )
  })

  it('parses a single ISO date when BC returns only the end date', () => {
    assert.deepEqual(parseLeaveDatesReturn('2026-07-17'), {
      endDate: '2026-07-17',
      returnDate: '',
    })
  })
})

describe('computeLeaveDatesFallback', () => {
  it('uses the same day for half-day leave and the next working day as return', () => {
    // Evening half-day on Friday returns Saturday (Hijra working day).
    assert.deepEqual(computeLeaveDatesFallback('2026-07-17', 0.5, '2'), {
      endDate: '2026-07-17',
      returnDate: '2026-07-18',
    })
  })

  it('spans full days for normal leave', () => {
    assert.deepEqual(computeLeaveDatesFallback('2026-07-17', 2, '0'), {
      endDate: '2026-07-18',
      returnDate: '2026-07-20',
    })
  })

  it('allows Saturday as a working start/end day (Hijra)', () => {
    // 2026-04-11 is a Saturday. Return should skip only Sunday → Monday.
    assert.deepEqual(computeLeaveDatesFallback('2026-04-11', 1, '0'), {
      endDate: '2026-04-11',
      returnDate: '2026-04-13',
    })
  })
})

describe('leaveDatesArePlausible', () => {
  it('accepts a 1-day leave that returns the next working day', () => {
    assert.equal(
      leaveDatesArePlausible('2026-04-11', 1, '2026-04-11', '2026-04-13', '0'),
      true,
    )
  })

  it('rejects BC calendar jumps that move return by a month for 1 applied day', () => {
    assert.equal(
      leaveDatesArePlausible('2026-04-11', 1, '2026-04-11', '2026-05-11', '0'),
      false,
    )
  })
})

describe('leaveTypeMatchesGender', () => {
  it('hides maternity from male employees and paternity from female employees', () => {
    assert.equal(
      leaveTypeMatchesGender({ Code: 'MAT', Description: 'Postnatal Leave/Maternity' }, 'Male'),
      false,
    )
    assert.equal(
      leaveTypeMatchesGender({ Code: 'PAT', Description: 'Paternity Leave' }, 'Female'),
      false,
    )
    assert.equal(
      leaveTypeMatchesGender({ Code: '0001', Description: 'Annual Leave' }, 'Male'),
      true,
    )
  })
})

describe('isMedicalClaimType', () => {
  it('matches ESS medical claim code only', () => {
    assert.equal(isMedicalClaimType('MEDICAL'), true)
    assert.equal(isMedicalClaimType('Medical Claim'), true)
    assert.equal(isMedicalClaimType('ACC'), false)
    assert.equal(isMedicalClaimType('ACC - Accommodation'), false)
  })
})

describe('staffClaim saveLine params', () => {
  it('maps long department names to dimension codes', () => {
    assert.equal(
      pickDimensionCodeFromRow(
        { Code: 'TRR', Name: 'Total Reward and Recognition' },
        'Total Reward and Recognition',
      ),
      'TRR',
    )
  })

  it('builds claim header SOAP params with formatted date and department', async () => {
    const spec = findModuleSpec('claim')
    assert.ok(spec?.params?.saveHeader)
    const today = formatBcSoapDate(new Date().toISOString())
    const payload = (await spec!.params!.saveHeader!({
      req: {
        body: { purpose: 'Travel refund', claimDate: today },
      },
      user: {
        employeeNo: 'E001',
        userID: 'BEZA',
        department: 'TRR',
        branchCode: 'ADDIS',
      },
      no: '',
    } as never)) as Record<string, unknown>
    assert.equal(payload.claimDescription, 'Travel refund')
    assert.equal(payload.claimDate, today)
    assert.equal(payload.staffNo, 'E001')
    assert.equal(payload.myUserID, 'BEZA')
    assert.equal(payload.department, 'TRR')
  })

  it('sends hospital category 0 for non-medical claim types', async () => {
    const spec = findModuleSpec('claim')
    assert.ok(spec?.params?.saveLine)
    const payload = (await spec!.params!.saveLine!({
      req: {
        body: {
          claimType: 'ACC',
          accountNo: '11',
          hospitalCategory: '2',
          amount: 4,
          expenditureDate: '2026-06-21',
          expenditureDescription: 'test',
        },
      },
      no: '1237',
    } as never)) as Record<string, unknown>
    assert.equal('hospitalCategory' in payload, true)
    assert.equal(payload.hospitalCategory, 0)
    assert.equal(payload.medicalAmount, 0)
  })

  it('includes hospital category for medical claim types', async () => {
    const spec = findModuleSpec('claim')
    assert.ok(spec?.params?.saveLine)
    const payload = (await spec!.params!.saveLine!({
      req: {
        body: {
          claimType: 'MEDICAL',
          accountNo: '11',
          hospitalCategory: '2',
          medicalAmount: 100,
          amount: 50,
          expenditureDate: '2026-06-21',
          expenditureDescription: 'test',
        },
      },
      no: '1237',
    } as never)) as Record<string, unknown>
    assert.equal(payload.hospitalCategory, 2)
    assert.equal(payload.medicalAmount, 100)
    assert.equal(payload.expenditureDate, '2026-06-21')
  })
})

describe('approvalDocumentNoCandidates', () => {
  it('includes transfer-order gate pass and padded document numbers', () => {
    const spec = findFrontendModuleSpec('transferOrder')
    assert.ok(spec)
    assert.deepEqual(
      approvalDocumentNoCandidates(spec, { No: '1055', GatePassNo: 'GP-100' }, '1055'),
      ['1055', 'GP-100', '0000001055'],
    )
  })
})

describe('mapApprovalSteps', () => {
  it('returns Business Central approval entries in sequence order', () => {
    const steps = mapApprovalSteps([
      { EntryNo: 20, ApproverID: 'SECOND', Status: 'Open', SequenceNo: 2 },
      { EntryNo: 10, ApproverID: 'FIRST', Status: 'Approved', SequenceNo: 1 },
    ])

    assert.deepEqual(steps.map((step) => step.actorEmployeeNo), ['FIRST', 'SECOND'])
    assert.deepEqual(steps.map((step) => step.sequenceNo), [1, 2])
  })

  it('maps pending placeholder rows for submitted transfer orders', () => {
    const steps = mapApprovalSteps([
      {
        Status: 'Pending Approval',
        SequenceNo: 1,
        ApproverName: 'Awaiting approver assignment',
        Comment: 'Submitted for approval in Business Central',
      },
    ])
    assert.equal(steps[0]?.actorName, 'Awaiting approver assignment')
    assert.equal(steps[0]?.status, 'Pending Approval')
  })

  it('does not show a later step as approved while an earlier step is still pending', () => {
    const steps = normalizeSequentialApprovalStatuses(
      mapApprovalSteps([
        { EntryNo: 10, ApproverID: 'FIRST', ApproverName: 'Muhammed abdi', Status: 'Pending Approval', SequenceNo: 1 },
        { EntryNo: 20, ApproverID: 'SECOND', ApproverName: 'Tekiya Ali Hassen', Status: 'Approved', SequenceNo: 2 },
      ]),
    )
    assert.equal(steps[0]?.status, 'Pending Approval')
    assert.equal(steps[1]?.status, 'Pending Approval')
  })

  it('never displays the requester name as the approver when BC leaves ApproverID blank', () => {
    const steps = mapApprovalSteps([
      {
        EntryNo: 42,
        SenderID: 'JEMILA.MEHDI',
        SenderName: 'Jemila Mehdi Turaga',
        ApproverID: '',
        Status: 'Open',
        SequenceNo: 1,
      },
    ])
    assert.equal(steps[0]?.actorEmployeeNo, '')
    assert.equal(steps[0]?.actorName, 'No approver assigned in Business Central')
    assert.equal(steps[0]?.role, 'Awaiting BC workflow approver')
  })
})

describe('userSetupIdentityCandidates', () => {
  it('collects UserID and SalespersonCode without leaking the supervisor ApproverID', () => {
    const ids = userSetupIdentityCandidates([
      {
        UserID: 'TESFALEM.GIRMA',
        SalespersonCode: 'TA-01',
        ApproverID: 'MUHAMMED.MUSTEFA',
      },
    ])
    assert.deepEqual(ids, ['TESFALEM.GIRMA', 'TA-01'])
    assert.equal(ids.includes('MUHAMMED.MUSTEFA'), false)
  })
})

describe('approvalModule', () => {
  it('separates maintenance approvals from fuel approvals on their shared BC table', () => {
    assert.equal(approvalModule({ TableID: 50865, DocumentType: 'Fuel Request' }), 'fuelRequest')
    assert.equal(approvalModule({ TableID: 50865, DocumentType: 'Fixed Asset Maintenance' }), 'maintenance')
    assert.equal(approvalModule({ TableID: 50865, DocumentType: 'Vehicle Service' }), 'maintenance')
  })
})

describe('salaryAdvance saveHeader params', () => {
  it('never sends the document number as recId on create or edit', async () => {
    const spec = findModuleSpec('salary-advance')
    assert.ok(spec?.params?.saveHeader)
    const createParams = await spec!.params!.saveHeader!({
      req: { body: { purpose: 'travel', percentageSalary: 50 } } as Request,
      user: {
        employeeNo: 'E001',
        userID: 'USER1',
        imprestNo: 'CUST-1001',
        accountNumber: 'CUST-1001',
      } as AuthUser,
      no: '',
    })
    assert.equal(createParams.recId, '')
    assert.equal(createParams.myAction, 'create')
    assert.equal(createParams.customerNo, undefined)
    assert.equal(createParams.staffNo, 'E001')

    const editParams = await spec!.params!.saveHeader!({
      req: {
        body: {
          purpose: 'travel',
          percentageSalary: 50,
          recId: '00000000-0000-0000-0000-000000000001',
        },
      } as Request,
      user: {
        employeeNo: 'E001',
        userID: 'USER1',
        imprestNo: 'CUST-1001',
        accountNumber: 'CUST-1001',
      } as AuthUser,
      no: 'A00523',
    })
    assert.equal(editParams.recId, '00000000-0000-0000-0000-000000000001')
    assert.equal(editParams.customerNo, undefined)
    assert.equal(editParams.myAction, 'edit')
    assert.notEqual(editParams.recId, 'A00523')
  })
})

describe('ESS request mutation contracts', () => {
  it('wires header edit and approval actions for every editable ESS module', () => {
    const modules = [
      'imprest',
      'imprest-surrender',
      'claim',
      'petty-cash',
      'inter-bank-transfer',
      'store-requisition',
      'purchase-requisition',
      'transport',
      'fuel',
      'maintenance',
      'transfer-order',
      'training',
      'salary-advance',
    ]
    for (const module of modules) {
      const spec = findModuleSpec(module)
      assert.ok(spec, `${module} spec`)
      assert.ok(spec.soap.saveHeader, `${module} header edit`)
      assert.ok(spec.soap.submit, `${module} request approval`)
      assert.ok(spec.soap.cancel, `${module} cancel approval`)
    }
  })

  it('uses the dedicated Asset Transfer controller and readback query', () => {
    const spec = findFrontendModuleSpec('assetTransfer')
    assert.ok(spec)
    assert.equal(spec.headerService, 'QyAssetTransfer')
    assert.equal(spec.headerTableId, 50278)
    assert.equal(spec.soap.saveHeader, 'CreateAssetTransfer')
    assert.equal(spec.soap.editHeader, 'UpdateAssetTransfer')
    assert.equal(spec.soap.submit, 'AssetTransferApprovalAction')
    assert.match(spec.soapEndpoint?.url ?? '', /CuPortalAssetTransfer/)
  })

  it('wires create and delete methods for ESS line modules', () => {
    for (const module of ['imprest', 'claim', 'petty-cash', 'store-requisition', 'purchase-requisition', 'transport', 'transfer-order']) {
      const spec = findModuleSpec(module)
      assert.ok(spec?.soap.saveLine, `${module} line save`)
      assert.ok(spec?.soap.deleteLine, `${module} line delete`)
    }
  })
})

describe('mapModuleLines', () => {
  it('normalizes imprest fields and preserves the BC line number for actions', () => {
    const [line] = mapModuleLines('imprest', {}, [{
      Line_No: 10000,
      Advance_Type: 'TRAVEL',
      Destination_Code: 'ADD',
      Account_No: '6000',
      Account_Name: 'Travel',
      Amount: 1200,
      No_of_Days: 2,
    }])
    assert.deepEqual(line, {
      id: '10000',
      lineNo: '10000',
      advanceType: 'TRAVEL',
      destination: 'ADD',
      dutyArea: '',
      accountNo: '6000',
      accountName: 'Travel',
      amount: 1200,
      noOfDays: 2,
      dailyRate: 600,
    })
  })

  it('uses transport passenger SystemId for delete actions', () => {
    const [line] = mapModuleLines('transport', {}, [{
      PassengerType: 'External',
      PassengerName: 'Visitor',
      PassengerOrganization: 'Partner',
      RecId: 'passenger-guid',
    }])
    const passenger = line as Record<string, unknown>
    assert.equal(passenger.id, 'passenger-guid')
    assert.equal(passenger.passengerName, 'Visitor')
    assert.equal(passenger.passengerOrganization, 'Partner')
    assert.equal(passenger.externalPassName, 'Visitor')
  })

  it('shows the Business Central name for an internal staff passenger', () => {
    const [line] = mapModuleLines('transport', {}, [{
      PassengerType: 'Staff',
      EmployeeNo: '010',
      PassengerName: 'Beza Yoseff Abrehamm',
      PassengerOrganization: 'District Director',
      RecId: 'staff-passenger-guid',
    }])
    const passenger = line as Record<string, unknown>
    assert.equal(passenger.employeeNo, '010')
    assert.equal(passenger.passengerName, 'Beza Yoseff Abrehamm')
    assert.equal(passenger.passengerOrganization, 'District Director')
    assert.equal(passenger.externalPassName, '')
  })
})

describe('mapRequest status', () => {
  it('uses the real transport requisition number in list rows and routes', () => {
    const mapped = mapRequest(
      {
        No: 'A00052',
        Transport_Requisition_No: 'TR0023',
        Date_of_Request: '2026-07-28',
        Purpose_of_Trip: 'District visit',
        Status: 'Open',
      },
      'transport',
    )
    assert.equal(mapped.requestNo, 'TR0023')
    assert.equal(mapped.id, 'transport-TR0023')
    assert.equal(mapped.createdAt, '2026-07-28')
    assert.equal(mapped.title, 'District visit')
  })

  it('prefers ApprovalStatus for transfer orders', () => {
    const mapped = mapRequest(
      {
        No: '1001',
        Status: 'Open',
        ApprovalStatus: 'Pending Approval',
      },
      'transferOrder',
    )
    assert.equal(mapped.status, 'Pending Approval')
    assert.equal(
      documentStatusFromBc({ Status: 'Open', ApprovalStatus: 'Pending Approval' }, 'transferOrder'),
      'Pending Approval',
    )
  })

  it('prefers ApprovalStatus for leave applications', () => {
    const mapped = mapRequest(
      {
        ApplicationCode: 'LV00018',
        Status: 'Open',
        ApprovalStatus: 'Pending Approval',
      },
      'leave',
    )
    assert.equal(mapped.status, 'Pending Approval')
    assert.equal(
      documentStatusFromBc({ Status: 'Open', ApprovalStatus: 'Pending Approval' }, 'leave'),
      'Pending Approval',
    )
    assert.equal(
      resolveLeaveStatus({ Status: 'Open', ApprovalStatus: 'Pending' }),
      'Pending Approval',
    )
    assert.equal(
      resolveLeaveStatus(
        { Status: 'Open', ApprovalStatus: '' },
        [{ Status: 'Open', DocumentNo: 'LV00018' }],
      ),
      'Open',
    )
    assert.equal(
      resolveLeaveStatus({ Status: 'Open', ApprovalStatus: '', Sent_for_Approval: true }),
      'Open',
    )
  })

  it('maps staff claim BC Pending to Draft before approval is requested', () => {
    const mapped = mapRequest(
      {
        No: '1522',
        Status: 'Pending',
        ClaimDescription: 'Travel reimbursement',
      },
      'staffClaim',
    )
    assert.equal(mapped.status, 'Draft')
    assert.equal(
      mapRequest({ No: '1522', Status: 'Pending Approval' }, 'staffClaim').status,
      'Pending Approval',
    )
  })

  it('derives salary advance amount from percentage and basic salary when BC amount is zero', () => {
    assert.equal(
      resolveSalaryAdvanceAmount(
        { PercentageofSalary: 2, Amount: 0 },
        { Basic_Salary: 50000 },
      ),
      1000,
    )
    assert.equal(
      resolveSalaryAdvanceAmount({ Amount: 1500, PercentageofSalary: 2 }),
      1500,
    )
  })

  it('ignores zero BC salary fields and uses injected payroll salary instead', () => {
    const header = injectSalaryAdvanceSalaryHint({ Basic_Salary: 0, MonthlySalary: 0 }, 48000)
    assert.equal(
      resolveSalaryAdvanceAmount({ PercentageofSalary: 2, Amount: 0 }, header),
      960,
    )
  })

  it('applies computed advance amount from salary base and percentage', async () => {
    const { applySalaryAdvanceComputedAmount } = await import('./salaryAdvanceAmount.js')
    const lines = applySalaryAdvanceComputedAmount(
      [{ PercentageofSalary: 2, Amount: 0 }],
      { Basic_Salary: 48000 },
      48000,
    )
    assert.equal(lines[0]?.resolvedAmount, 960)
  })
})

describe('leave status is driven only by Business Central', () => {
  it('does not invent Pending when BC shows Open (nothing stored locally)', () => {
    assert.equal(
      resolveLeaveStatus({ ApplicationCode: 'LV00300', Status: 'Open', ApprovalStatus: '' }),
      'Open',
    )
  })

  it('shows the final BC status without any local override', () => {
    assert.equal(
      resolveLeaveStatus({ ApplicationCode: 'LV00302', Status: 'Approved', ApprovalStatus: '' }),
      'Approved',
    )
  })

  it('leaveIsPendingInBc reflects only Business Central data', () => {
    assert.equal(leaveIsPendingInBc({ Status: 'Open', ApprovalStatus: '' }, []), false)
    assert.equal(
      leaveIsPendingInBc({ Status: 'Open', ApprovalStatus: 'Pending Approval' }, []),
      true,
    )
    assert.equal(
      leaveIsPendingInBc({ Status: 'Open' }, [{ Status: 'Open', DocumentNo: 'LV00303' }]),
      false,
    )
    assert.equal(
      leaveIsPendingInBc(
        { Status: 'Open', ApprovalStatus: 'Pending Approval' },
        [{ Status: 'Open', DocumentNo: 'LV00303' }],
      ),
      true,
    )
  })
})

describe('requestWorkflow', () => {
  it('matches ESS pre-submission statuses for request approval', () => {
    assert.equal(
      canRequestApprovalForSpec('inter-bank-transfer', { Status: 'Pending' }),
      true,
    )
    assert.equal(
      canRequestApprovalForSpec('inter-bank-transfer', { Status: 'Open' }),
      false,
    )
    assert.equal(
      canRequestApprovalForSpec('salary-advance', { Status: 'Pending' }),
      true,
    )
    assert.equal(
      canRequestApprovalForSpec('salary-advance', { Status: 'Pending Approval' }),
      false,
    )
    assert.equal(
      canRequestApprovalForSpec('store-requisition', { Status: 'Open' }),
      true,
    )
    assert.equal(
      canRequestApprovalForSpec('store-requisition', { Status: 'Pending' }),
      false,
    )
    assert.equal(
      canRequestApprovalForSpec('transfer-order', { ApprovalStatus: 'Open' }),
      true,
    )
    assert.equal(bcDocumentStatus('transfer-order', { Approval_Status: 'Open' }), 'Open')
    assert.match(
      requestApprovalBlockedMessage('inter-bank-transfer', { Status: 'Open' }),
      /Pending/,
    )
  })
})

describe('forgot-password token state', () => {
  it('accepts only non-expired Business Central reset tokens', () => {
    assert.equal(resetTokenIsExpired(false), false)
    assert.equal(resetTokenIsExpired('false'), false)
    assert.equal(resetTokenIsExpired(0), false)
    assert.equal(resetTokenIsExpired(true), true)
    assert.equal(resetTokenIsExpired('1'), true)
  })

  it('reads reset token aliases exposed by different BC employee pages', () => {
    assert.equal(employeeResetToken({ PasswordResetToken: 39084 } as never), '39084')
    assert.equal(employeeResetToken({ Password_Token: '77889' } as never), '77889')
    assert.equal(employeeResetToken({ Reset_Code: '12345' } as never), '12345')
    assert.equal(employeeResetToken({ 'Reset Token': 42327 } as never), '42327')
    assert.equal(employeeResetToken({ PortalResetToken: 23234 } as never), '23234')
    assert.equal(employeeResetToken({ Portal_Reset_Token: '23234' } as never), '23234')
    assert.equal(employeeResetToken({ Actual_Portal_Reset_Token_Value: '54321' } as never), '54321')
  })

  it('reads reset-token expiry aliases exposed by different BC employee pages', () => {
    assert.equal(employeeResetTokenIsExpired({ 'Token Expired?': 'No' } as never), false)
    assert.equal(employeeResetTokenIsExpired({ PortalResetTokenExpired: 'No' } as never), false)
    assert.equal(employeeResetTokenIsExpired({ Portal_Reset_Token_Expired: 'No' } as never), false)
    assert.equal(employeeResetTokenIsExpired({ Portal_Reset_Token_Expired: 'Yes' } as never), true)
    assert.equal(employeeResetTokenIsExpired({ Actual_Portal_Reset_Token_Expired: 'Yes' } as never), true)
  })

  it('accepts a matching token from either reset-token field family', () => {
    assert.equal(
      employeeResetTokenMatches({
        No: 'ABH-114',
        'Reset Token': '42327',
        'Token Expired?': 'No',
        PortalResetToken: '',
      } as never, '42327'),
      true,
    )
    assert.equal(
      employeeResetTokenMatches({ ResetToken: '39084', PortalResetToken: '23234' } as never, '39084'),
      true,
    )
    assert.equal(
      employeeResetTokenMatches({ ResetToken: '39084', PortalResetToken: '23234' } as never, '23234'),
      true,
    )
    assert.equal(
      employeeResetTokenMatches({ Reset_Token: '39084', Portal_Reset_Token: '23234' } as never, '11111'),
      false,
    )
    assert.equal(
      employeeResetTokenMatches({
        No: 'ABH-114',
        Actual_Portal_Reset_Token_Value: '16062',
        Actual_Portal_Reset_Token_Expired: 'No',
      } as never, '16062'),
      true,
    )
  })

  it('accepts a recently generated backend reset token even when BC does not expose it', () => {
    clearCachedPasswordResetToken('ABH-114')
    cachePasswordResetToken('ABH-114', '90514', 1_000)
    assert.equal(cachedPasswordResetTokenMatches('ABH-114', '90514', 1_001), true)
    assert.equal(cachedPasswordResetTokenMatches('ABH-114', '11111', 1_002), false)
    assert.equal(cachedPasswordResetTokenMatches('ABH-114', '90514', 1_000 + 31 * 60 * 1000), false)
  })
})

describe('resolveEmployeeJobTitle', () => {
  it('reads Job_Title from Business Central employee payloads', async () => {
    const title = await resolveEmployeeJobTitle(
      {
        No: 'HB-001',
        Job_Title: 'Finance and Admin Director',
        JobID: 'FAD',
      },
      'HB-001',
    )
    assert.equal(title, 'Finance and Admin Director')
  })

  it('discovers job title fields exposed with alternate OData names', async () => {
    const title = await resolveEmployeeJobTitle(
      {
        No: 'ABH-114',
        Job_ID: 'ITM',
        Job_Title_Description: 'IT Manger',
      },
      'ABH-114',
    )
    assert.equal(title, 'IT Manger')
  })

  it('reads ABH-style Job description field on employee OData', async () => {
    const title = await resolveEmployeeJobTitle(
      {
        No: 'ABH-114',
        Job_ID: 'ITM',
        Job: 'IT Manger',
      },
      'ABH-114',
    )
    assert.equal(title, 'IT Manger')
  })

  it('infers ABH job code from corporate email local-part', () => {
    assert.equal(inferEmployeeJobId({ EMail: 'itm@abhpartners.com' }), 'ITM')
  })

  it('derives WS/Page OData base from the SOAP codeunit URL', async () => {
    const { derivePageODataBaseFromSoapCodeunit } = await import('./employeeProfile.js')
    assert.equal(
      derivePageODataBaseFromSoapCodeunit(
        'http://146.161.102.7:7047/BC240/WS/ABH_UAT_LIVE/Codeunit/CuStaffPortal',
      ),
      'http://146.161.102.7:7047/BC240/WS/ABH_UAT_LIVE/Page/',
    )
  })

  it('maps ABH job code FAD to Finance and Admin Director', async () => {
    const title = await resolveEmployeeJobTitle(
      { No: 'ABH-029', Job_ID: 'FAD', Job: 'Finance and Admin Director' },
      'ABH-029',
    )
    assert.equal(title, 'Finance and Admin Director')
  })

  it('maps ABH employee number ABH-029 when BC returns no job fields', async () => {
    const title = await resolveEmployeeJobTitle({ No: 'ABH-029' }, 'ABH-029')
    assert.equal(title, 'Finance and Admin Director')
  })

  it('maps FAD from ABH Job field when Job_ID is absent on OData', async () => {
    assert.equal(inferEmployeeJobId({ No: 'ABH-029', Job: 'FAD' }), 'FAD')
    const title = await resolveEmployeeJobTitle({ No: 'ABH-029', Job: 'FAD' }, 'ABH-029')
    assert.equal(title, 'Finance and Admin Director')
  })

  it('does not treat long email local-parts as job codes', () => {
    assert.equal(inferEmployeeJobId({ EMail: 'tesfaye@abhpartners.com' }), '')
    assert.equal(inferEmployeeJobId({ EMail: 'itm@abhpartners.com' }), 'ITM')
  })
})

describe('HO Saturday half-day leave dates and posted status', () => {
  it('returns 14 Dec afternoon for 5 days starting Tue 8 Dec 2026 for Head Office staff', () => {
    const result = computeLeaveDatesFallback('2026-12-08', 5, '0', { isHeadOffice: true })
    assert.deepEqual(result, {
      endDate: '2026-12-14',
      returnDate: '2026-12-14',
      returnSession: 'Afternoon',
    })
  })

  it('returns Monday morning when a Head Office employee takes Half Day Morning on Saturday 12 Dec 2026', () => {
    const result = computeLeaveDatesFallback('2026-12-12', 0.5, '1', { isHeadOffice: true })
    assert.deepEqual(result, {
      endDate: '2026-12-12',
      returnDate: '2026-12-14',
      returnSession: 'Morning',
    })
  })

  it('returns Monday 4 Jan 2027 morning when an HO/HQ employee takes Half Day Morning on Saturday 2 Jan 2027', async () => {
    const { isHeadOfficeDesignation, isHeadOfficeEmployee, isHeadOfficeFromEmployeeRecord } =
      await import('./employeeProfile.js')
    assert.equal(isHeadOfficeDesignation('HO'), true)
    assert.equal(isHeadOfficeDesignation('hq'), true)
    assert.equal(isHeadOfficeDesignation('Head Office'), true)
    assert.equal(isHeadOfficeDesignation('HEADOFFICE'), true)
    assert.equal(isHeadOfficeDesignation('BOLE'), false)

    assert.equal(isHeadOfficeEmployee({ branchCode: 'HO', branchName: 'Head Office', branchEntryNo: 1 }), true)
    assert.equal(isHeadOfficeEmployee({ branchCode: 'HQ', branchName: '' }), true)
    assert.equal(isHeadOfficeEmployee({ branchCode: '', branchName: 'Head Office' }), true)
    assert.equal(isHeadOfficeEmployee({ branchCode: '', branchName: '', branchEntryNo: 0 }), true)
    assert.equal(isHeadOfficeEmployee({ branchCode: 'BOLE', branchName: 'Bole Branch', branchEntryNo: 5 }), false)
    assert.equal(
      isHeadOfficeFromEmployeeRecord({ GlobalDimension3Code: 'HO', Branch_Name: 'Head Office', BranchEntryNo: 2 }),
      true,
    )
    assert.equal(
      isHeadOfficeFromEmployeeRecord({ GlobalDimension3Code: 'ADAMA', Branch_Name: 'Adama Branch', BranchEntryNo: 9 }),
      false,
    )

    const result = computeLeaveDatesFallback('2027-01-02', 0.5, '1', {
      isHeadOffice: isHeadOfficeEmployee({ branchCode: 'HO', branchName: 'Head Office' }),
    })
    assert.deepEqual(result, {
      endDate: '2027-01-02',
      returnDate: '2027-01-04',
      returnSession: 'Morning',
    })
  })

  it('returns Saturday afternoon when a Branch employee takes Half Day Morning on Saturday 12 Dec 2026', () => {
    const result = computeLeaveDatesFallback('2026-12-12', 0.5, '1', { isHeadOffice: false })
    assert.deepEqual(result, {
      endDate: '2026-12-12',
      returnDate: '2026-12-12',
      returnSession: 'Afternoon',
    })
  })

  it('treats Saturday as a full day for Branch staff', () => {
    const result = computeLeaveDatesFallback('2026-12-08', 5, '0', { isHeadOffice: false })
    assert.deepEqual(result, {
      endDate: '2026-12-12',
      returnDate: '2026-12-14',
      returnSession: 'Morning',
    })
  })

  it('parses ReturnSession from BC GetLeaveDates output', () => {
    assert.deepEqual(
      parseLeaveDatesReturn('EndDate=2026-12-14#ReturnDate=2026-12-14#ReturnSession=Afternoon'),
      {
        endDate: '2026-12-14',
        returnDate: '2026-12-14',
        returnSession: 'Afternoon',
      },
    )
  })

  it('maps Posted leave headers to Approved terminal status', () => {
    assert.equal(resolveLeaveStatus({ Status: 'Posted' }, []), 'Approved')
  })

  it('prefers configured leave entitlement over remaining annual balance', () => {
    assert.equal(
      resolveAnnualLeaveEntitlement({ annualLeaveBalance: 22.5, earnedLeaveDays: 14.07 }, 26),
      26,
    )
    assert.equal(
      resolveAnnualLeaveEntitlement({ annualLeaveBalance: 22.5, earnedLeaveDays: 14.07 }, 0),
      22.5,
    )
  })
})

describe('interBankSubmitValidationValues', () => {
  it('accepts Amount_2 / Amount / Request_Amt_LCY when Source_Amount is missing on OData', async () => {
    const { interBankSubmitValidationValues } = await import('./staffModules.js')
    assert.deepEqual(
      interBankSubmitValidationValues({
        Receiving_Account: 'BNK00001',
        Amount_2: 50,
      }),
      { sourceAmount: 50, receivingAccount: 'BNK00001' },
    )
    assert.deepEqual(
      interBankSubmitValidationValues({
        ReceivingAccount: 'BNK00001',
        Source_Amount: 0,
        Request_Amt_LCY: 125.5,
      }),
      { sourceAmount: 125.5, receivingAccount: 'BNK00001' },
    )
    assert.deepEqual(
      interBankSubmitValidationValues({
        Receiving_Account: ' ',
        Amount: 0,
      }),
      { sourceAmount: 0, receivingAccount: '' },
    )
  })
})

describe('Windows auth mode helpers', () => {
  it('supports ntlm, windows, and negotiate and avoids double-domain prefixes', async () => {
    const { formatWindowsAuthUsername, usesWindowsCurlAuth } = await import('./bcClient.js')
    assert.equal(usesWindowsCurlAuth('ntlm'), true)
    assert.equal(usesWindowsCurlAuth('windows'), true)
    assert.equal(usesWindowsCurlAuth('negotiate'), true)
    assert.equal(usesWindowsCurlAuth('basic'), false)
    assert.equal(usesWindowsCurlAuth('none'), false)

    assert.equal(formatWindowsAuthUsername('HIJRA', 'svc_portal'), 'HIJRA\\svc_portal')
    assert.equal(formatWindowsAuthUsername('HIJRA', 'HIJRA\\svc_portal'), 'HIJRA\\svc_portal')
    assert.equal(formatWindowsAuthUsername('HIJRA', 'svc_portal@hijrabank.com'), 'svc_portal@hijrabank.com')
    assert.equal(formatWindowsAuthUsername('', 'HIJRA\\svc_portal'), 'HIJRA\\svc_portal')
  })
})

describe('attendance late sign-out and overnight checkout mapping', () => {
  const userFixture = {
    employeeNo: 'EMP-001',
    userID: 'EMP001',
    displayName: 'Test Staff',
    isHeadOffice: true,
  } as AuthUser

  it('maps LateDeparture and LateDepartureMin from BC ledger fields', () => {
    const mapped = attendanceRow(
      {
        EntryNo: 42,
        Date: '2026-12-14',
        CheckOutDate: '2026-12-14',
        StaffNo: 'EMP-001',
        TimeIn: '08:00:00',
        Timeout: '18:05:00',
        LateDeparture: true,
        LateDepartureMin: 65,
        SignoutComments: 'Signed out late by 65 minutes',
      },
      userFixture,
    )
    assert.equal(mapped.lateDeparture, true)
    assert.equal(mapped.lateDepartureMin, 65)
    assert.equal(mapped.earlyDeparture, false)
    assert.equal(mapped.checkOutDate, '2026-12-14')
    assert.equal(mapped.status, 'Signed Out')
  })

  it('derives late sign-out minutes from SignoutComments when OData omits LateDepartureMin', () => {
    const mapped = attendanceRow(
      {
        EntryNo: 43,
        Date: '2026-12-14',
        CheckOutDate: '2026-12-15',
        StaffNo: 'EMP-001',
        TimeIn: '22:00:00',
        Timeout: '01:15:00',
        SignoutComments: 'Signed out late by 45 minutes',
      },
      userFixture,
    )
    assert.equal(mapped.lateDeparture, true)
    assert.equal(mapped.lateDepartureMin, 45)
    assert.equal(mapped.checkOutDate, '2026-12-15')
  })

  it('maps EarlyDeparture without marking lateDeparture', () => {
    const mapped = attendanceRow(
      {
        EntryNo: 44,
        Date: '2026-12-14',
        StaffNo: 'EMP-001',
        TimeIn: '08:00:00',
        Timeout: '16:30:00',
        EarlyDeparture: true,
        EarlyDepartureMin: 30,
        SignoutComments: 'Signed out early by 30 minutes',
      },
      userFixture,
    )
    assert.equal(mapped.earlyDeparture, true)
    assert.equal(mapped.earlyDepartureMin, 30)
    assert.equal(mapped.lateDeparture, false)
    assert.equal(mapped.lateDepartureMin, 0)
  })
})

describe('safeOwnerFilterValues', () => {
  it('keeps all filter candidates within BC Code[20] for long Windows DOMAIN\\user IDs', () => {
    const values = safeOwnerFilterValues('HIJRABANK\\ALEHEGN.ABETIE', 'HB1289', 20)
    assert.ok(values.length >= 2)
    assert.ok(values.every((v) => v.length <= 20))
    assert.equal(values.includes('HIJRABANK\\ALEHEGN.ABETIE'), false)
    assert.equal(values.includes('ALEHEGN.ABETIE'), true)
    assert.equal(values.includes('HB1289'), true)
    assert.equal(
      ownerFilterClause('UserID', values),
      "(UserID eq 'ALEHEGN.ABETIE' or UserID eq 'HIJRABANK\\ALEHEGN.AB' or UserID eq 'HB1289')",
    )
    assert.equal(fitUserIdForBcField('HIJRABANK\\ALEHEGN.ABETIE', 20), 'ALEHEGN.ABETIE')
  })

  it('truncates long usernames even after stripping the domain', () => {
    const values = safeOwnerFilterValues(
      'HIJRABANK\\VERYLONGFIRSTNAME.VERYLONGSECONDNAME',
      'HB1289',
      20,
    )
    assert.ok(values.every((v) => v.length <= 20))
    assert.equal(values.includes('VERYLONGFIRSTNAME.VE'), true)
    assert.equal(values.includes('HB1289'), true)
    assert.equal(fitUserIdForBcField('HIJRABANK\\VERYLONGFIRSTNAME.VERYLONGSECONDNAME', 20), 'VERYLONGFIRSTNAME.VE')
  })

  it('preserves full DOMAIN\\user when it fits within maxLen', () => {
    const values = safeOwnerFilterValues('HIJRABANK\\ALEHEGN.ABETIE', 'HB1289', 30)
    assert.deepEqual(values, ['HIJRABANK\\ALEHEGN.ABETIE', 'ALEHEGN.ABETIE'])
    assert.equal(ownerFilterClause('UserID', ['ALEHEGN.ABETIE']), "UserID eq 'ALEHEGN.ABETIE'")
  })
})

describe('matchUserSetupFallbackRow', () => {
  it('matches blank-EmployeeNo User Setup rows by domain-stripped UserID', () => {
    const matched = matchUserSetupFallbackRow(
      { No: 'HB1904', UserID: 'hayat.mohammed' },
      [
        { UserID: 'HIJRABANK\\HAYAT.MOHAMMED', EmployeeNo: '', ApproverID: 'HIJRABANK\\MGR' },
        { UserID: 'HIJRABANK\\OTHER', EmployeeNo: 'HB9999', ApproverID: 'HIJRABANK\\MGR' },
      ],
    )
    assert.equal(matched?.UserID, 'HIJRABANK\\HAYAT.MOHAMMED')
    assert.equal(matched?.ApproverID, 'HIJRABANK\\MGR')
  })

  it('never steals a User Setup row linked to a different employee number', () => {
    const matched = matchUserSetupFallbackRow(
      { No: 'HB1904', UserID: 'HIJRABANK\\HAYAT' },
      [{ UserID: 'HIJRABANK\\HAYAT', EmployeeNo: 'HB0001' }],
    )
    assert.equal(matched, null)
  })

  it('matches blank-EmployeeNo User Setup rows by email when UserID is empty', () => {
    const matched = matchUserSetupFallbackRow(
      { No: 'HB2000', UserID: '', CompanyEMail: 'habib@hijrabank.com' },
      [{ UserID: 'HIJRABANK\\HABIB', EmployeeNo: '', EMail: 'HABIB@HIJRABANK.COM' }],
    )
    assert.equal(matched?.UserID, 'HIJRABANK\\HABIB')
  })
})
