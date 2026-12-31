import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  decodeLdapBindResponse,
  encodeBerLength,
  encodeLdapBindRequest,
  mapAdBindError,
  normalizeAdIdentity,
} from './adAuth.js'

function mockBindResponse(resultCode: number, diagnosticMessage = '') {
  const diagBuf = Buffer.from(diagnosticMessage, 'utf8')
  const opContent = Buffer.concat([
    Buffer.from([0x0a, 0x01, resultCode]),
    Buffer.from([0x04, 0x00]), // matchedDN = ""
    Buffer.from([0x04]),
    encodeBerLength(diagBuf.length),
    diagBuf,
  ])
  const op = Buffer.concat([Buffer.from([0x61]), encodeBerLength(opContent.length), opContent])
  const msgContent = Buffer.concat([Buffer.from([0x02, 0x01, 0x01]), op])
  return Buffer.concat([Buffer.from([0x30]), encodeBerLength(msgContent.length), msgContent])
}

describe('Active Directory LDAP helpers', () => {
  it('encodes short and long BER lengths accurately', () => {
    assert.deepEqual([...encodeBerLength(12)], [12])
    assert.deepEqual([...encodeBerLength(127)], [127])
    assert.deepEqual([...encodeBerLength(128)], [0x81, 128])
    assert.deepEqual([...encodeBerLength(300)], [0x82, 0x01, 0x2c])
  })

  it('builds a valid LDAPv3 Simple BindRequest', () => {
    const packet = encodeLdapBindRequest(1, 'hijrabank\\abdi.awol', 'secret!')
    assert.equal(packet[0], 0x30)
    assert.ok(packet.includes(Buffer.from('hijrabank\\abdi.awol', 'utf8')))
    assert.ok(packet.includes(Buffer.from('secret!', 'utf8')))
  })

  it('decodes success, error, and fragmented BindResponse packets', () => {
    const ok = mockBindResponse(0)
    assert.equal(decodeLdapBindResponse(ok.subarray(0, 5)), null)
    assert.deepEqual(decodeLdapBindResponse(ok), {
      ok: true,
      resultCode: 0,
      diagnosticMessage: '',
    })

    const fail = mockBindResponse(49, '80090308: LdapErr: DSID-0C090442, data 52e, v3839')
    const decoded = decodeLdapBindResponse(fail)
    assert.equal(decoded?.ok, false)
    assert.equal(decoded?.resultCode, 49)
    assert.match(decoded?.diagnosticMessage ?? '', /data 52e/)
  })

  it('maps Active Directory subcodes to clear user-facing errors', () => {
    assert.equal(mapAdBindError(49, 'data 52e, v3839').status, 401)
    assert.match(mapAdBindError(49, 'data 775, v3839').message, /locked out/i)
    assert.match(mapAdBindError(49, 'data 533, v3839').message, /disabled/i)
    assert.match(mapAdBindError(49, 'data 532, v3839').message, /expired/i)
    assert.match(mapAdBindError(49, 'data 773, v3839').message, /change your Active Directory password/i)
  })

  it('normalizes bare, DOMAIN\\user, and UPN identities without duplicates', () => {
    const bare = normalizeAdIdentity('abdi.awol', 'hijrabank', 'hijrabank.local')
    assert.equal(bare.sAMAccountName, 'abdi.awol')
    assert.deepEqual(bare.bindCandidates, [
      'hijrabank\\abdi.awol',
      'abdi.awol@hijrabank.local',
      'abdi.awol',
    ])
    assert.ok(bare.userIdCandidates.includes('abdi.awol'))
    assert.ok(bare.userIdCandidates.includes('hijrabank\\abdi.awol'))
    assert.equal(bare.emailCandidate, 'abdi.awol@hijrabank.local')

    const downLevel = normalizeAdIdentity('HIJRABANK\\abdi.awol', 'hijrabank', '')
    assert.equal(downLevel.sAMAccountName, 'abdi.awol')
    assert.equal(downLevel.bindCandidates[0], 'HIJRABANK\\abdi.awol')
  })
})
