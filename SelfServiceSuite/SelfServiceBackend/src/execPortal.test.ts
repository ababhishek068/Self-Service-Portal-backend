import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  emptyExecPendingQueue,
  isCooJobTitle,
  parseExecPendingQueueJson,
  parsePvDetailJson,
  returnBcPvToPayables,
} from './execPortal.js'

describe('BC 1.0.3.735 ESSP Executive Portal helpers', () => {
  it('parses PortalExecPendingQueueJson with all 6 live queues and role flags', () => {
    const raw = JSON.stringify({
      actorUserId: 'MENGISTU_TAFESE',
      actorRole: 'CEO',
      execLimitEtb: 5000000,
      paymentVouchers: [
        {
          pvNo: 'PV-000101',
          date: '2026-12-28',
          payee: 'ABC Supplier',
          linkedAdvanceNo: 'IMP-000047',
          payingBankAccount: 'CBE-01',
          payingBankName: 'Commercial Bank of Ethiopia',
          referenceNo: 'REF-001',
          payMode: 'Bank Transfer',
          chequeNo: '',
          paymentReleaseDate: '2026-12-29',
          amountLcy: 30000,
          authority: 'COO (<= 5,000,000 ETB)',
          requiredRole: 'COO',
          status: 'Pending',
          reviewComment: '',
          canActorRelease: false,
        },
      ],
      employeeAdvances: [
        {
          advanceNo: 'IMP-000047',
          date: '2026-12-27',
          payee: 'Abebe',
          purpose: 'Field trip',
          projectNo: 'ABH-PRO00001',
          linkedPvNo: 'PV-000101',
          amountLcy: 30000,
          authority: 'COO',
          requiredRole: 'COO',
          status: 'Approved',
          canActorRelease: false,
        },
      ],
      salaryAdvances: [
        {
          advanceNo: 'SA-00012',
          date: '2026-12-26',
          payee: 'Sara',
          amountLcy: 15000,
          authority: 'COO',
          requiredRole: 'COO',
          status: 'Approved',
          canActorRelease: false,
        },
      ],
      staffClaims: [
        {
          claimNo: 'CLM-00009',
          date: '2026-12-25',
          payee: 'Kebede',
          amountLcy: 6200000,
          authority: 'CEO',
          requiredRole: 'CEO',
          status: 'Approved',
          canActorRelease: true,
        },
      ],
      payrollReviews: [
        {
          payrollKind: 'Internal',
          periodCode: 'DEC-2026',
          projectNo: '',
          region: 'AA',
          regionName: 'Addis Ababa',
          description: 'Monthly HQ Payroll',
          staffCount: 120,
          grossPay: 9000000,
          netPay: 6500000,
          authority: 'CEO',
          requiredRole: 'CEO',
          initialAcknowledged: false,
          canActorRelease: true,
        },
      ],
      perDiemSettlements: [
        {
          surrenderNo: 'SUR-00015',
          date: '2026-12-28',
          payee: 'Dawit',
          linkedPvNos: 'PV-000098',
          amount: 20000,
          actualSpent: 18500,
          requiredRole: 'COO',
          canActorRelease: false,
        },
      ],
    })

    const parsed = parseExecPendingQueueJson(raw)
    assert.equal(parsed.supported, true)
    assert.equal(parsed.actorRole, 'CEO')
    assert.equal(parsed.execLimitEtb, 5000000)
    assert.equal(parsed.paymentVouchers.length, 1)
    assert.equal(parsed.paymentVouchers[0]!.payingBankAccount, 'CBE-01')
    assert.equal(parsed.paymentVouchers[0]!.requiredRole, 'COO')
    assert.equal(parsed.paymentVouchers[0]!.canActorRelease, false)
    assert.equal(parsed.employeeAdvances[0]!.linkedPvNo, 'PV-000101')
    assert.equal(parsed.salaryAdvances[0]!.advanceNo, 'SA-00012')
    assert.equal(parsed.staffClaims[0]!.requiredRole, 'CEO')
    assert.equal(parsed.payrollReviews[0]!.payrollKind, 'Internal')
    assert.equal(parsed.payrollReviews[0]!.regionName, 'Addis Ababa')
    assert.equal(parsed.perDiemSettlements[0]!.surrenderNo, 'SUR-00015')
    assert.equal(parsed.perDiemSettlements[0]!.actualSpent, 18500)
  })

  it('parses PortalPvDetailJson with paying bank, lines, attachments, and stamps', () => {
    const raw = JSON.stringify({
      pvNo: 'PV-000101',
      date: '2026-12-28',
      payee: 'ABC Supplier',
      onBehalfOf: '',
      narration: 'Payment for IMP-000047',
      linkedAdvanceNo: 'IMP-000047',
      payingBankAccount: 'CBE-01',
      payingBankName: 'Commercial Bank of Ethiopia',
      bankBalance: 14500000.5,
      referenceNo: 'REF-001',
      payMode: 'Bank Transfer',
      chequeNo: '',
      paymentReleaseDate: '2026-12-29',
      currencyCode: '',
      currencyFactor: 0,
      dimension1Code: 'HQ',
      dimension2Code: 'FIN',
      dimension1Name: 'Head Office',
      dimension2Name: 'Finance',
      totalAmount: 30000,
      totalAmountLcy: 30000,
      totalVat: 0,
      totalWht: 0,
      totalNetAmount: 30000,
      status: 'Approved',
      posted: false,
      authority: 'COO',
      requiredRole: 'COO',
      execLimitEtb: 5000000,
      reviewComment: '',
      cooInitialAcknowledged: true,
      cooInitialAckBy: 'COO_USER',
      cooInitialAckAt: '2026-12-28T10:00:00Z',
      cooFinalApproved: true,
      cooFinalApprovedBy: 'COO_USER',
      cooFinalApprovedAt: '2026-12-28T10:05:00Z',
      cooReleaseAuthorized: true,
      cooReleaseAuthBy: 'COO_USER',
      cooReleaseAuthAt: '2026-12-28T10:10:00Z',
      ceoInitialAcknowledged: false,
      ceoFinalApproved: false,
      ceoReleaseAuthorized: false,
      readyToPost: true,
      sentToExecReview: true,
      sentToExecBy: 'LIYA_G-EGZIABHER',
      sentToExecAt: '2026-12-29T09:15:00Z',
      lines: [
        {
          lineNo: 10000,
          type: 'ADVANCE',
          accountType: 'Vendor',
          accountNo: 'V-001',
          accountName: 'ABC Supplier',
          amount: 30000,
          vatAmount: 0,
          whtAmount: 0,
          netAmount: 30000,
          dimension1Code: 'HQ',
          dimension2Code: 'FIN',
        },
      ],
      attachments: [
        {
          id: 7,
          fileName: 'Invoice',
          fileExtension: 'pdf',
          attachedDate: '2026-12-28T09:00:00Z',
          user: 'LIYA',
        },
      ],
    })

    const detail = parsePvDetailJson(raw)
    assert.equal(detail.pvNo, 'PV-000101')
    assert.equal(detail.payingBankAccount, 'CBE-01')
    assert.equal(detail.bankBalance, 14500000.5)
    assert.equal(detail.readyToPost, true)
    assert.equal(detail.sentToExecReview, true)
    assert.equal(detail.sentToExecBy, 'LIYA_G-EGZIABHER')
    assert.equal(detail.sentToExecAt, '2026-12-29T09:15:00Z')
    assert.equal(detail.cooReleaseAuthorized, true)
    assert.equal(detail.requiredRole, 'COO')
    assert.equal(detail.lines.length, 1)
    assert.equal(detail.lines[0]!.netAmount, 30000)
    assert.equal(detail.attachments.length, 1)
    assert.equal(detail.attachments[0]!.fileName, 'Invoice')
  })

  it('derives requiredRole from threshold when BC omits it', () => {
    const under = parsePvDetailJson(JSON.stringify({ pvNo: 'PV-1', totalAmountLcy: 5000000 }))
    const over = parsePvDetailJson(JSON.stringify({ pvNo: 'PV-2', totalAmountLcy: 5000001 }))
    assert.equal(under.requiredRole, 'COO')
    assert.equal(over.requiredRole, 'CEO')
    assert.equal(under.sentToExecReview, false)
    assert.equal(under.sentToExecBy, '')
    assert.equal(under.sentToExecAt, '')
  })

  it('returns an unsupported empty queue safely for older BC versions', () => {
    const empty = emptyExecPendingQueue('USER1', 'FAD', false)
    assert.equal(empty.supported, false)
    assert.equal(empty.actorRole, 'FAD')
    assert.equal(empty.paymentVouchers.length, 0)
    assert.equal(empty.payrollReviews.length, 0)
  })

  it('requires a comment before returning a PV to Payables', async () => {
    await assert.rejects(
      () => returnBcPvToPayables('PV-000101', 'COO_USER', '   '),
      /Enter a reason before returning Payment Voucher PV-000101 to Payables/i,
    )
  })

  it('matches COO titles including the BC Employee Card typo "Chief Oprating Officer"', () => {
    assert.equal(isCooJobTitle('Chief Operating Officer'), true)
    assert.equal(isCooJobTitle('Chief Oprating Officer'), true)
    assert.equal(isCooJobTitle('COO'), true)
    assert.equal(isCooJobTitle('Acting COO'), true)
    assert.equal(isCooJobTitle('Chief Executive Officer'), false)
    assert.equal(isCooJobTitle('Accountant'), false)
  })
})
