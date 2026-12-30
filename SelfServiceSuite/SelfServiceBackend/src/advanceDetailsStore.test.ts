import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { getAdvanceDetailsLocally, recordAdvanceDetailsLocally } from './advanceDetailsStore.js'
import { mapRequest } from './erpMappings.js'
import { enrichFinanceHeaderRow } from './financeRequestEnrichment.js'

const tempDir = mkdtempSync(join(tmpdir(), 'adv-details-'))
process.env.PORTAL_DATA_DIR = tempDir

after(() => {
  rmSync(tempDir, { recursive: true, force: true })
  delete process.env.PORTAL_DATA_DIR
})

describe('Advance Request 1000-character justification preservation', () => {
  const longText =
    'To procure items required for routine computer hardware maintenance, troubleshooting, repair, cleaning, and servicing like Soldering Lead, Soldering paste, Electrical insulation tape, Cable ties (different lengths and sizes), Electronic contact cleaner, Electronic circuit board cleaner, Lubricating oil for computer fan, Computer cleaning brush set ...etc'

  it('stores and restores the full >250-char RequestJustification even when BC truncates Purpose/RequestJustification to 250 chars', () => {
    assert.ok(longText.length > 300)
    recordAdvanceDetailsLocally('IMP-000036', {
      purposeCode: 'GN-OTH',
      purposeLabel: 'Other (Specify)',
      otherPurposeDetails: 'IT Hardware Maintenance Supplies',
      requestJustification: longText,
      activityLocation: 'Addis Ababa HQ',
      activityStartDate: '2026-12-17',
      activityEndDate: '2026-12-18',
      dateRequired: '2026-12-17',
    })

    const saved = getAdvanceDetailsLocally('imp-000036')
    assert.equal(saved?.requestJustification, longText)

    // Simulate older BC returning only the 250-char truncated Purpose and blank RequestJustification/PurposeText.
    const truncatedBcRow = {
      No: 'IMP-000036',
      EmployeeNo: 'ABH-010',
      Purpose: longText.slice(0, 250),
      RequestJustification: longText.slice(0, 250),
    }

    const enriched = enrichFinanceHeaderRow('imprest', truncatedBcRow, {
      departmentCode: 'IT',
      departmentName: 'IT',
    })

    assert.equal(enriched.RequestJustification, longText)
    assert.equal(enriched.Request_Justification, longText)
    assert.equal(enriched.RequestPurposeCode, 'GN-OTH')
    assert.equal(enriched.RequestPurposeText, 'Other (Specify)')

    const mapped = mapRequest(enriched, 'imprest')
    assert.equal(mapped.title, longText)
  })

  it('prefers BC RequestJustification when BC returns the full 1000-char value', () => {
    const updatedInBc = `${longText} — updated directly in BC`
    const enriched = enrichFinanceHeaderRow(
      'imprest',
      {
        No: 'IMP-000036',
        EmployeeNo: 'ABH-010',
        Purpose: longText.slice(0, 250),
        RequestJustification: updatedInBc,
        RequestPurposeCode: 'IT-MNT',
        RequestPurposeText: 'IT Maintenance',
      },
      {},
    )
    assert.equal(enriched.RequestJustification, updatedInBc)
    assert.equal(enriched.RequestPurposeCode, 'IT-MNT')
    assert.equal(enriched.RequestPurposeText, 'IT Maintenance')
  })
})
