import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAdvanceSettlementContext } from './advanceSettlement.js'

test('BC 1.0.3.669 settlement option fields are parsed', () => {
  const ctx = parseAdvanceSettlementContext(
    JSON.stringify({
      supportsSettlementOptions: true,
      surrenderNo: 'IMPS-0001',
      totalAdvanceReceived: 10000,
      settlementOption: 'option2',
      receiptedAmount: 7500,
      nonReceiptedAmount: 2500,
      settlementReceiptNo: 'RCPT-1',
    }),
  )
  assert.equal(ctx.supportsSettlementOptions, true)
  assert.equal(ctx.settlementOption, 'option2')
  assert.equal(ctx.receiptedAmount, 7500)
  assert.equal(ctx.nonReceiptedAmount, 2500)
  assert.equal(ctx.settlementReceiptNo, 'RCPT-1')
})

test('older BC context defaults to Option 1 without option support', () => {
  const ctx = parseAdvanceSettlementContext(JSON.stringify({ surrenderNo: 'IMPS-0002' }))
  assert.equal(ctx.supportsSettlementOptions, false)
  assert.equal(ctx.settlementOption, 'option1')
  assert.equal(ctx.receiptedAmount, 0)
})

test('settlement under ETB 5,000 supports Pay Later pending repayment', () => {
  const ctx = parseAdvanceSettlementContext(
    JSON.stringify({
      surrenderNo: 'IMPS-0003',
      totalAdvanceReceived: 45000,
      totalActualExpenses: 42000,
      settlementBalance: 3000,
      settlementOutcome: 'refundDue',
      refundAmount: 3000,
      refundSettlementOption: 'payLater',
      pendingRepaymentAmount: 3000,
      refundPaymentReference: 'PENDING_REPAYMENT',
    }),
  )
  assert.equal(ctx.refundSettlementOption, 'payLater')
  assert.equal(ctx.pendingRepaymentAmount, 3000)
  assert.equal(ctx.refundAmount, 3000)
})

test('legacy or BC reference PENDING_REPAYMENT automatically infers Pay Later', () => {
  const ctx = parseAdvanceSettlementContext(
    JSON.stringify({
      surrenderNo: 'IMPS-0004',
      totalAdvanceReceived: 45000,
      totalActualExpenses: 42000,
      settlementBalance: 3000,
      settlementOutcome: 'refundDue',
      refundAmount: 3000,
      refundPaymentReference: 'PENDING_REPAYMENT',
    }),
  )
  assert.equal(ctx.refundSettlementOption, 'payLater')
  assert.equal(ctx.pendingRepaymentAmount, 3000)
})

test('BC 1.0.3.723 settlement closing fields and financeReview outstanding stage', () => {
  const waitingCtx = parseAdvanceSettlementContext(
    JSON.stringify({
      supportsSettlementClosing: true,
      surrenderNo: 'IMPS-0010',
      status: 'Posted',
      settlementDone: false,
      financeReview: 'waiting',
      financeClosedOn: '',
      outstanding: {
        maxUnsettled: 1,
        settlementDueDays: 7,
        unsettledCount: 1,
        canRequest: false,
        advances: [
          {
            advanceNo: 'IMP-00010',
            amount: 5000,
            status: 'Posted',
            stage: 'financeReview',
            settlementNo: 'IMPS-0010',
            overdue: false,
          },
        ],
      },
    }),
  )
  assert.equal(waitingCtx.supportsSettlementClosing, true)
  assert.equal(waitingCtx.settlementDone, false)
  assert.equal(waitingCtx.financeReview, 'waiting')
  assert.equal(waitingCtx.financeClosedOn, '')
  assert.equal(waitingCtx.outstanding?.advances[0]?.stage, 'financeReview')
  assert.equal(waitingCtx.outstanding?.canRequest, false)

  const sentBackCtx = parseAdvanceSettlementContext(
    JSON.stringify({
      supportsSettlementClosing: true,
      surrenderNo: 'IMPS-0010',
      status: 'Posted',
      settlementDone: false,
      financeReview: 'sentBack',
    }),
  )
  assert.equal(sentBackCtx.financeReview, 'sentBack')
  assert.equal(sentBackCtx.settlementDone, false)

  const closedCtx = parseAdvanceSettlementContext(
    JSON.stringify({
      supportsSettlementClosing: true,
      surrenderNo: 'IMPS-0010',
      status: 'Posted',
      settlementDone: true,
      financeReview: 'closed',
      financeClosedOn: '2026-12-18T11:30:00Z',
      outstanding: { maxUnsettled: 1, unsettledCount: 0, canRequest: true, advances: [] },
    }),
  )
  assert.equal(closedCtx.settlementDone, true)
  assert.equal(closedCtx.financeReview, 'closed')
  assert.equal(closedCtx.financeClosedOn, '2026-12-18T11:30:00Z')
  assert.equal(closedCtx.outstanding?.canRequest, true)

  const legacyCtx = parseAdvanceSettlementContext(JSON.stringify({ surrenderNo: 'IMPS-0009', status: 'Posted' }))
  assert.equal(legacyCtx.supportsSettlementClosing, false)
  assert.equal(legacyCtx.settlementDone, false)
  assert.equal(legacyCtx.financeReview, '')

  const returnedCtx = parseAdvanceSettlementContext(
    JSON.stringify({
      surrenderNo: 'IMPS-0011',
      status: 'Pending',
      returnedForCorrection: true,
      returnComment: 'Attach stamped hotel receipt and TIN.',
      returnedBy: 'LIYA',
      returnedAt: '2026-12-20T12:00:00',
    }),
  )
  assert.equal(returnedCtx.returnedForCorrection, true)
  assert.equal(returnedCtx.returnComment, 'Attach stamped hotel receipt and TIN.')
  assert.equal(returnedCtx.returnedBy, 'LIYA')

  // BC 1.0.3.728: V2 flowStage, linkedAdvancesTotal, linkedPvNos, and per-line tax/VAT fields
  const v2Ctx = parseAdvanceSettlementContext(
    JSON.stringify({
      surrenderNo: 'IMPS-0012',
      status: 'Pending Approval',
      flowStage: 'Pending OD',
      linkedAdvancesTotal: 45000,
      linkedPvNos: ['IMP-00021', 'IMP-00025'],
      lines: [
        {
          lineNo: 10000,
          actualSpent: 23000,
          receiptType: 'Receipt with TIN No',
          vatPercent: 15,
          purchaseCategory: 'services',
        },
        {
          lineNo: 20000,
          actualSpent: 9000,
          receiptType: 'Per Diem',
          vatPercent: 0,
        },
      ],
    }),
  )
  assert.equal(v2Ctx.flowStage, 'Pending OD')
  assert.equal(v2Ctx.linkedAdvancesTotal, 45000)
  assert.deepEqual(v2Ctx.linkedPvNos, ['IMP-00021', 'IMP-00025'])
  assert.equal(v2Ctx.lines[0]?.receiptType, 'Receipt with TIN No')
  assert.equal(v2Ctx.lines[0]?.beforeVatAmount, 20000)
  assert.equal(v2Ctx.lines[0]?.vatAmount, 3000)
  assert.equal(v2Ctx.lines[0]?.includingTotal, 23000)
  assert.equal(v2Ctx.lines[1]?.receiptType, 'Per Diem')
  assert.equal(v2Ctx.lines[1]?.vatAmount, 0)
})
