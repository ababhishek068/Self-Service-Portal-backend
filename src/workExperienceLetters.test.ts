import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  parseWorkExperienceLetterRows,
  sanitizeExperienceLetterFileName,
} from './hrServiceLetters.js'

describe('parseWorkExperienceLetterRows', () => {
  it('returns an empty array for blank or nullish payloads', () => {
    assert.deepEqual(parseWorkExperienceLetterRows(''), [])
    assert.deepEqual(parseWorkExperienceLetterRows(null), [])
    assert.deepEqual(parseWorkExperienceLetterRows(undefined), [])
  })

  it('normalizes rows and sorts newest dateCreated then requestNo descending', () => {
    const raw = JSON.stringify([
      {
        requestNo: 'WE-0002',
        employeeNo: 'EMP01',
        employeeName: 'Abebe Bikila',
        employmentDate: '2020-01-15',
        exitDate: '',
        lastGrossPay: '25000.5',
        dateCreated: '2026-11-01',
        createdBy: 'HR.USER',
        emailSent: 'true',
        emailSentAt: '2026-11-02T09:15:00Z',
      },
      {
        requestNo: 'WE-0010',
        employeeNo: 'EMP01',
        employeeName: 'Abebe Bikila',
        employmentDate: '2020-01-15',
        exitDate: '',
        lastGrossPay: 30000,
        dateCreated: '2026-12-20',
        createdBy: 'HR.USER',
        emailSent: false,
        emailSentAt: '',
      },
      {
        requestNo: 'WE-0009',
        employeeNo: 'EMP01',
        employeeName: 'Abebe Bikila',
        employmentDate: '2020-01-15',
        exitDate: '',
        lastGrossPay: 28000,
        dateCreated: '2026-12-20',
        createdBy: 'HR.USER',
        emailSent: 0,
        emailSentAt: '',
      },
    ])

    const rows = parseWorkExperienceLetterRows(raw)
    assert.equal(rows.length, 3)
    assert.deepEqual(
      rows.map((r) => r.requestNo),
      ['WE-0010', 'WE-0009', 'WE-0002'],
    )
    assert.equal(rows[0]!.lastGrossPay, 30000)
    assert.equal(rows[0]!.emailSent, false)
    assert.equal(rows[2]!.lastGrossPay, 25000.5)
    assert.equal(rows[2]!.emailSent, true)
  })

  it('throws 502 on invalid JSON from Business Central', () => {
    assert.throws(
      () => parseWorkExperienceLetterRows('{not-json'),
      (err: unknown) =>
        err instanceof Error && (err as { status?: number }).status === 502,
    )
  })
})

describe('sanitizeExperienceLetterFileName', () => {
  it('produces a safe PDF filename for normal and tricky request numbers', () => {
    assert.equal(sanitizeExperienceLetterFileName('WE-0012'), 'WorkExperience_WE-0012.pdf')
    assert.equal(
      sanitizeExperienceLetterFileName('../../WE 0012"\r\n'),
      'WorkExperience_WE_0012.pdf',
    )
    assert.equal(sanitizeExperienceLetterFileName('   '), 'WorkExperience_letter.pdf')
  })
})
