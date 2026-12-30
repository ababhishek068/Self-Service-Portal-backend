import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  allocateLandedCostsAcrossLines,
  assertForeignProcActionAllowed,
  computeRealizedFxGainLoss,
  computeThreeWayMatch,
  computeWeightedQuoteScore,
  foreignProcNextActionsForStatus,
  isTechnicalOnlyForeignViewer,
  redactForeignDetailForRole,
} from './foreignProcurementFlow.js'
import { getForeignDetailStore, getForeignWorkspaceStore, runForeignActionStore } from './foreignProcurementStore.js'

describe('Foreign Procurement domain rules & math', () => {
  it('enforces role-based access and mandatory comments on return/reject/winner/amend', () => {
    assert.throws(
      () => assertForeignProcActionAllowed(['operations'], 'APPROVE_FAD'),
      /does not permit/i,
    )
    assert.throws(
      () => assertForeignProcActionAllowed(['fad'], 'RETURN_FPR', ''),
      /comment \/ reason is required/i,
    )
    assert.equal(assertForeignProcActionAllowed(['fad'], 'APPROVE_FAD'), 'APPROVE_FAD')
    assert.equal(
      assertForeignProcActionAllowed(['operationsManager'], 'REJECT_FPR', 'Out of spec'),
      'REJECT_FPR',
    )
  })

  it('computes weighted quote evaluation scores, 3-way match, and realized FX gain/loss', () => {
    assert.equal(computeWeightedQuoteScore(90, 80), 85)
    assert.deepEqual(
      computeThreeWayMatch({ poAmountFcy: 10000, grnAmountFcy: 10000, invoiceAmountFcy: 10000, qtyVariance: 0 }),
      { priceVarianceFcy: 0, qtyVariance: 0, threeWayMatchOk: true },
    )
    assert.equal(
      computeThreeWayMatch({ poAmountFcy: 10000, grnAmountFcy: 9500, invoiceAmountFcy: 10000, qtyVariance: 2 }).threeWayMatchOk,
      false,
    )
    // Booking rate 125 ETB/USD, settlement rate 128 ETB/USD on $1,000 => -3,000 ETB FX loss
    assert.equal(computeRealizedFxGainLoss(125, 128, 1000), -3000)
    // Booking rate 125 ETB/USD, settlement rate 122 ETB/USD on $1,000 => +3,000 ETB FX gain
    assert.equal(computeRealizedFxGainLoss(125, 122, 1000), 3000)
  })

  it('allocates landed costs proportionally by value and updates final unit landed cost', () => {
    const out = allocateLandedCostsAcrossLines(
      [
        { lineNo: 10000, quantity: 10, estimatedAmountFcy: 600 },
        { lineNo: 20000, quantity: 20, estimatedAmountFcy: 400 },
      ],
      [{ amountLcy: 50000, allocationMethod: 'By Value' }],
      120,
    )
    assert.equal(out[0]!.allocatedLandedLcy, 30000)
    assert.equal(out[1]!.allocatedLandedLcy, 20000)
    // Line 1: (600 * 120 + 30000) / 10 = 10200 ETB/unit
    assert.equal(out[0]!.finalUnitLandedLcy, 10200)
    // Line 2: (400 * 120 + 20000) / 20 = 3400 ETB/unit
    assert.equal(out[1]!.finalUnitLandedLcy, 3400)
  })

  it('returns stage-appropriate actions per user role', () => {
    const opsActions = foreignProcNextActionsForStatus('Pending Ops Review', ['operationsManager'])
    assert.deepEqual(opsActions.map((a) => a.actionCode), ['APPROVE_OPS', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR'])
    const finActions = foreignProcNextActionsForStatus('Pending Finance Review', ['financeChecker'])
    assert.deepEqual(finActions.map((a) => a.actionCode), ['VERIFY_BUDGET_FINANCE', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR'])
    const ceoActions = foreignProcNextActionsForStatus('Import PO Created', ['ceo'], { highValueEscalated: true })
    assert.deepEqual(ceoActions.map((a) => a.actionCode), ['APPROVE_PO_CEO', 'CANCEL_FPR'])
  })

  it('redacts commercial quote amounts and PO/payment data for strictly Technical viewers', () => {
    assert.equal(isTechnicalOnlyForeignViewer(['technical']), true)
    assert.equal(isTechnicalOnlyForeignViewer(['technical', 'procurement']), false)
    const redacted = redactForeignDetailForRole(
      {
        request: { no: 'FPR-00001' },
        quotes: [{ entryNo: 1, vendorName: 'Acme', totalAmountFcy: 12000, commercialScore: 88, technicalScore: 95 }],
        purchaseOrders: [{ poNo: 'FPO-1' }],
        payments: [{ entryNo: 1 }],
      },
      ['technical'],
    )
    assert.equal((redacted.quotes as Array<Record<string, unknown>>)[0]!.totalAmountFcy, 0)
    assert.equal((redacted.quotes as Array<Record<string, unknown>>)[0]!.commercialRedacted, true)
    assert.equal((redacted.purchaseOrders as unknown[]).length, 0)
    assert.equal((redacted.payments as unknown[]).length, 0)
  })
})

describe('Foreign Procurement end-to-end lifecycle store', () => {
  it('runs complete import flow from vendor & FPR through LC, permit, shipment, customs, GRN, 3-way match, landed cost, FX payment & closing', () => {
    process.env.PORTAL_DATA_DIR = mkdtempSync(join(tmpdir(), 'fp-test-'))

    runForeignActionStore({
      fprNo: '',
      actionCode: 'UPSERT_VENDOR',
      actionComment: '',
      actorUserId: 'PROC1',
      actorName: 'Procurement Officer',
      employeeNo: 'E001',
      payload: {
        vendorNo: 'FV-100',
        vendorName: 'Siemens Healthineers AG',
        vendorGroup: 2,
        countryCode: 'DE',
        countryName: 'Germany',
        currencyCode: 'EUR',
        swiftCode: 'DEUTDEFF',
        dueDiligenceVerified: true,
        performanceRating: 4.8,
        status: 1,
      },
    })

    const created = runForeignActionStore({
      fprNo: '',
      actionCode: 'CREATE_FPR',
      actionComment: '',
      actorUserId: 'REQ1',
      actorName: 'Lab Manager',
      employeeNo: 'E010',
      payload: {
        description: 'Diagnostic Analyzer Import',
        currencyCode: 'EUR',
        exchangeRate: 130,
        budgetAvailableLcy: 2000000,
        importJustification: 'Specialized analyzer not available locally',
        lines: [
          {
            itemType: 'Medical / Pharma',
            description: 'Clinical Chemistry Analyzer',
            hsCode: '9027.80',
            countryOfOrigin: 'DE',
            unitOfMeasure: 'SET',
            quantity: 1,
            estimatedUnitCostFcy: 10000,
            medicalPharmaFlag: true,
          },
        ],
      },
    }) as { fprNo: string }

    const fprNo = created.fprNo
    const act = (actionCode: string, payload: Record<string, unknown> = {}, actionComment = '') =>
      runForeignActionStore({
        fprNo,
        actionCode,
        actionComment,
        actorUserId: 'ACTOR',
        actorName: 'Actor',
        employeeNo: 'E002',
        payload,
      })

    act('SUBMIT_FPR')
    act('APPROVE_OPS', {}, 'Ops OK')
    act('VERIFY_BUDGET_FINANCE', { budgetAvailableLcy: 2000000 }, 'Budget OK')
    act('APPROVE_FAD', {}, 'FAD OK')
    act('ISSUE_RFQ')
    const afterQuote = act('UPSERT_QUOTE', {
      vendorNo: 'FV-100',
      proformaInvoiceNo: 'PI-9001',
      currencyCode: 'EUR',
      exchangeRate: 130,
      fobAmountFcy: 9000,
      freightAmountFcy: 800,
      insuranceAmountFcy: 200,
      technicalCompliant: true,
      technicalScore: 95,
      commercialScore: 90,
    }) as unknown as { quotes: Array<{ entryNo: number }> }
    act('SELECT_WINNER', { quoteEntryNo: afterQuote.quotes[0]!.entryNo }, 'Highest score & EFDA compliant')
    act('CREATE_PO', { deliveryPort: 'Bole Cargo Terminal', paymentMethod: 0 })
    act('APPROVE_PO_FINANCE', { fxCommitmentRef: 'FX-2026-01' })
    act('APPROVE_PO_FAD')
    act('UPSERT_LC', { lcNo: 'LC-CBE-77', issuingBank: 'CBE', amountFcy: 10000, expiryDate: '2026-12-25', status: 2 })
    act('UPSERT_PERMIT', { permitType: 1, permitNo: 'EFDA-552', issuingAuthority: 'EFDA', expiryDate: '2026-12-26', complianceVerified: true, status: 2 })
    act('UPSERT_SHIPMENT', { forwarderName: 'ESLSE', shipmentMode: 1, blAwbNo: 'AWB-881', status: 7, delayNote: 'Weather hold' })
    act('UPSERT_CUSTOMS', { declarationNo: 'DEC-44', clearingAgent: 'ABH Clearing', importDutyLcy: 100000, customsVatLcy: 195000, cleared: true })
    act('RECORD_GRN_INSPECTION', { grnNo: 'FGRN-1', orderedQty: 1, receivedQty: 1, acceptedQty: 1, inspectionStatus: 1, batchNo: 'B1', serialNo: 'SN-1' })
    act('RECORD_INVOICE_MATCH', { vendorInvoiceNo: 'INV-9001', poAmountFcy: 10000, grnAmountFcy: 10000, invoiceAmountFcy: 10000 })
    act('ADD_LANDED_COST', { costType: 2, allocationMethod: 0, amountLcy: 295000, description: 'Duty + VAT' })
    act('ALLOCATE_LANDED_COST')
    act('RECORD_PAYMENT', { paymentStage: 2, bankTransactionRef: 'SWIFT-01', paymentExchangeRate: 132, amountFcy: 10000 })
    act('CLOSE_FPR', {}, 'All reconciled')

    const finalDetail = getForeignDetailStore(fprNo)!
    assert.equal(finalDetail.request.closed, true)
    assert.equal(finalDetail.request.status, 'Closed & Reconciled')
    assert.equal(finalDetail.lines[0]!.allocatedLandedLcy, 295000)
    assert.equal(finalDetail.payments[0]!.fxGainLossLcy, -20000)
    const ws = getForeignWorkspaceStore()
    assert.equal(ws.alerts.some((a) => a.kind === 'SHIPMENT_DELAYED' && a.fprNo === fprNo), true)
    assert.equal(ws.alerts.some((a) => a.kind === 'PERMIT_EXPIRING' && a.fprNo === fprNo), true)
  })

  it('supports LPR->FPR idempotent creation, auto-collecting import costs with deduplication, claim close guard & cancellation', () => {
    process.env.PORTAL_DATA_DIR = mkdtempSync(join(tmpdir(), 'fp-test-2-'))

    const pr1 = runForeignActionStore({
      fprNo: '',
      actionCode: 'CREATE_FPR_FROM_LPR',
      actionComment: '',
      actorUserId: 'PROC1',
      actorName: 'Procurement Officer',
      employeeNo: 'E011',
      payload: {
        localPrNo: 'LPR-0042',
        description: 'Foreign Server Rack from Approved LPR',
        lines: [{ itemType: 'Item', description: 'Rack Server', quantity: 2, estimatedUnitCostFcy: 2500 }],
      },
    }) as { fprNo: string }
    const pr1Dup = runForeignActionStore({
      fprNo: '',
      actionCode: 'CREATE_FPR_FROM_LPR',
      actionComment: '',
      actorUserId: 'PROC1',
      actorName: 'Procurement Officer',
      employeeNo: 'E011',
      payload: { localPrNo: 'LPR-0042' },
    }) as { fprNo: string }
    assert.equal(pr1Dup.fprNo, pr1.fprNo)

    const act2 = (code: string, payload: Record<string, unknown> = {}, comment = '') =>
      runForeignActionStore({
        fprNo: pr1.fprNo,
        actionCode: code,
        actionComment: comment,
        actorUserId: 'FIN1',
        actorName: 'Finance',
        employeeNo: 'E020',
        payload,
      })

    act2('UPSERT_LC', { lcNo: 'LC-01', amountFcy: 5000, bankChargesLcy: 4500, status: 2 })
    act2('UPSERT_SHIPMENT', { forwarderName: 'DHL Global', shipmentMode: 1, freightCostFcy: 400, insuranceCostFcy: 50, status: 2 })
    act2('UPSERT_CUSTOMS', { declarationNo: 'DEC-01', importDutyLcy: 30000, customsVatLcy: 15000, cleared: true })
    act2('COLLECT_IMPORT_COSTS')
    // Running COLLECT_IMPORT_COSTS a second time must not duplicate sourceRef rows
    act2('COLLECT_IMPORT_COSTS')
    const afterCollect = getForeignDetailStore(pr1.fprNo)!
    assert.equal(afterCollect.landedCosts.length, 5)

    // Record GRN, open claim, invoice match & payment -> close must block until claim resolved
    act2('RECORD_GRN_INSPECTION', { grnNo: 'FGRN-2', orderedQty: 2, receivedQty: 2, acceptedQty: 1, rejectedQty: 1, inspectionStatus: 2 })
    act2('UPSERT_CLAIM_WARRANTY', { recordKind: 0, claimType: 0, debitCreditNoteNo: 'DN-01', status: 0, notes: 'Damaged unit' })
    act2('ALLOCATE_LANDED_COST')
    act2('RECORD_INVOICE_MATCH', { vendorInvoiceNo: 'INV-2', poAmountFcy: 5000, grnAmountFcy: 5000, invoiceAmountFcy: 5000 })
    act2('RECORD_PAYMENT', { paymentStage: 3, bankTransactionRef: 'SWIFT-02', amountFcy: 5000 })
    assert.throws(() => act2('CLOSE_FPR', {}, 'Try closing with open claim'), /Resolve open claim/i)

    // Cancel guard on a fresh Draft FPR
    const cancelTarget = runForeignActionStore({
      fprNo: '',
      actionCode: 'CREATE_FPR',
      actionComment: '',
      actorUserId: 'REQ2',
      actorName: 'Requester',
      employeeNo: 'E012',
      payload: { description: 'Draft to Cancel' },
    }) as { fprNo: string }
    const cancelled = runForeignActionStore({
      fprNo: cancelTarget.fprNo,
      actionCode: 'CANCEL_FPR',
      actionComment: 'No longer needed',
      actorUserId: 'OPS1',
      actorName: 'Ops Manager',
      employeeNo: 'E013',
      payload: {},
    }) as { request: { status: string } }
    assert.equal(cancelled.request.status, 'Cancelled')
    assert.equal(
      foreignProcNextActionsForStatus(cancelled.request.status, ['operations']).some((a) => a.actionCode === 'DELETE_FPR'),
      true,
    )
    const deleted = runForeignActionStore({
      fprNo: cancelTarget.fprNo,
      actionCode: 'DELETE_FPR',
      actionComment: '',
      actorUserId: 'REQ2',
      actorName: 'Requester',
      employeeNo: 'E012',
      payload: {},
    }) as { ok: boolean; deleted: boolean }
    assert.equal(deleted.deleted, true)
    assert.equal(getForeignDetailStore(cancelTarget.fprNo), null)
  })
})
