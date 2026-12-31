import net from 'node:net'
import tls from 'node:tls'
import { config } from './config.js'

/**
 * Zero-dependency RFC 4511 LDAPv3 Simple Bind client for Active Directory / OpenLDAP.
 * Works identically on macOS and Windows with no extra npm packages to install.
 *
 * Security notes:
 * - Always rejects blank usernames or passwords before opening a socket (prevents
 *   RFC 4513 §5.1.2 anonymous / unauthenticated binds).
 * - Never logs passwords or raw bind credentials.
 * - Uses LDAPS TLS verification by default (`AD_TLS_REJECT_UNAUTHORIZED=true`).
 */

export type AdBindResult =
  | { ok: true; resultCode: 0; diagnosticMessage: string }
  | { ok: false; resultCode: number; diagnosticMessage: string }

export interface NormalizedAdIdentity {
  sAMAccountName: string
  bindCandidates: string[]
  userIdCandidates: string[]
  emailCandidate: string
}

export function encodeBerLength(length: number): Buffer {
  if (length < 0 || !Number.isInteger(length)) {
    throw new Error(`Invalid BER length: ${length}`)
  }
  if (length < 0x80) {
    return Buffer.from([length])
  }
  const bytes: number[] = []
  let remaining = length
  while (remaining > 0) {
    bytes.unshift(remaining & 0xff)
    remaining = Math.floor(remaining / 256)
  }
  return Buffer.from([0x80 | bytes.length, ...bytes])
}

function encodeBerTlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), encodeBerLength(content.length), content])
}

/** Build an RFC 4511 LDAPv3 Simple BindRequest packet. */
export function encodeLdapBindRequest(messageId: number, bindName: string, password: string): Buffer {
  // INTEGER messageID (positive small int)
  const idBuf = Buffer.from([messageId & 0x7f])
  const encodedMessageId = encodeBerTlv(0x02, idBuf)
  // INTEGER version = 3
  const encodedVersion = encodeBerTlv(0x02, Buffer.from([0x03]))
  // OCTET STRING name
  const encodedName = encodeBerTlv(0x04, Buffer.from(bindName, 'utf8'))
  // [0] IMPLICIT OCTET STRING simple password
  const encodedPassword = encodeBerTlv(0x80, Buffer.from(password, 'utf8'))
  // [APPLICATION 0] SEQUENCE BindRequest
  const bindOp = encodeBerTlv(
    0x60,
    Buffer.concat([encodedVersion, encodedName, encodedPassword]),
  )
  // SEQUENCE LDAPMessage
  return encodeBerTlv(0x30, Buffer.concat([encodedMessageId, bindOp]))
}

function decodeBerLength(buffer: Buffer, offset: number): { length: number; nextOffset: number } | null {
  if (offset >= buffer.length) return null
  const first = buffer[offset]!
  if ((first & 0x80) === 0) {
    return { length: first, nextOffset: offset + 1 }
  }
  const numBytes = first & 0x7f
  if (numBytes === 0 || offset + 1 + numBytes > buffer.length) return null
  let length = 0
  for (let i = 0; i < numBytes; i += 1) {
    length = length * 256 + buffer[offset + 1 + i]!
  }
  return { length, nextOffset: offset + 1 + numBytes }
}

/**
 * Attempt to decode a complete RFC 4511 LDAPMessage containing BindResponse.
 * Returns null if more bytes are still needed from the TCP stream.
 */
export function decodeLdapBindResponse(buffer: Buffer): AdBindResult | null {
  if (buffer.length < 2) return null
  if (buffer[0] !== 0x30) {
    throw new Error('Invalid LDAP response frame (expected SEQUENCE)')
  }
  const outerLen = decodeBerLength(buffer, 1)
  if (!outerLen) return null
  const totalLen = outerLen.nextOffset + outerLen.length
  if (buffer.length < totalLen) return null

  let offset = outerLen.nextOffset
  // messageID (INTEGER 0x02)
  if (buffer[offset] !== 0x02) {
    throw new Error('Invalid LDAP response (missing messageID)')
  }
  const idLen = decodeBerLength(buffer, offset + 1)
  if (!idLen) throw new Error('Invalid LDAP response (bad messageID length)')
  offset = idLen.nextOffset + idLen.length

  // BindResponse ([APPLICATION 1] = 0x61)
  if (buffer[offset] !== 0x61) {
    throw new Error(`Unexpected LDAP protocolOp tag: 0x${buffer[offset]?.toString(16)}`)
  }
  const opLen = decodeBerLength(buffer, offset + 1)
  if (!opLen) throw new Error('Invalid LDAP BindResponse length')
  offset = opLen.nextOffset

  // resultCode (ENUMERATED 0x0a)
  if (buffer[offset] !== 0x0a) {
    throw new Error('Invalid LDAP BindResponse (missing resultCode)')
  }
  const rcLen = decodeBerLength(buffer, offset + 1)
  if (!rcLen || rcLen.length < 1) throw new Error('Invalid LDAP resultCode length')
  const resultCode = buffer[rcLen.nextOffset]!
  offset = rcLen.nextOffset + rcLen.length

  // matchedDN (OCTET STRING 0x04)
  if (buffer[offset] !== 0x04) {
    return resultCode === 0
      ? { ok: true, resultCode: 0, diagnosticMessage: '' }
      : { ok: false, resultCode, diagnosticMessage: '' }
  }
  const dnLen = decodeBerLength(buffer, offset + 1)
  if (!dnLen) throw new Error('Invalid LDAP matchedDN length')
  offset = dnLen.nextOffset + dnLen.length

  // diagnosticMessage (OCTET STRING 0x04)
  let diagnosticMessage = ''
  if (offset < totalLen && buffer[offset] === 0x04) {
    const diagLen = decodeBerLength(buffer, offset + 1)
    if (diagLen && diagLen.nextOffset + diagLen.length <= totalLen) {
      diagnosticMessage = buffer
        .subarray(diagLen.nextOffset, diagLen.nextOffset + diagLen.length)
        .toString('utf8')
    }
  }

  return resultCode === 0
    ? { ok: true, resultCode: 0, diagnosticMessage }
    : { ok: false, resultCode, diagnosticMessage }
}

export function mapAdBindError(resultCode: number, diagnosticMessage: string) {
  const msg = diagnosticMessage.toLowerCase()
  const subcode = /\bdata\s+([0-9a-f]+)\b/i.exec(msg)?.[1]?.toLowerCase() ?? ''

  if (subcode === '775') {
    return { status: 403, message: 'Your Active Directory account is locked out. Please contact IT.' }
  }
  if (subcode === '533') {
    return { status: 403, message: 'Your Active Directory account is disabled. Please contact IT.' }
  }
  if (subcode === '532') {
    return { status: 403, message: 'Your Active Directory password has expired. Please reset it with IT.' }
  }
  if (subcode === '773') {
    return { status: 403, message: 'You must change your Active Directory password before signing in.' }
  }
  if (subcode === '701') {
    return { status: 403, message: 'Your Active Directory account has expired. Please contact IT.' }
  }
  if (resultCode === 49 || subcode === '52e' || subcode === '525') {
    return { status: 401, message: 'Active Directory username or password is incorrect.' }
  }
  if (resultCode === 53) {
    return { status: 503, message: 'Active Directory refused the sign-in request. Contact IT.' }
  }
  return {
    status: 401,
    message: diagnosticMessage
      ? `Active Directory sign-in failed: ${diagnosticMessage}`
      : 'Active Directory sign-in failed.',
  }
}

export function normalizeAdIdentity(
  rawUsername: string,
  domain: string,
  upnSuffix: string,
): NormalizedAdIdentity {
  const trimmed = rawUsername.trim()
  const cleanDomain = domain.trim()
  const cleanUpn = upnSuffix.trim().replace(/^@/, '')

  let sAMAccountName = trimmed
  let explicitDomain = ''
  let explicitUpn = ''

  if (trimmed.includes('\\')) {
    const [dom, user] = trimmed.split('\\', 2)
    explicitDomain = (dom ?? '').trim()
    sAMAccountName = (user ?? '').trim()
  } else if (trimmed.includes('@')) {
    const [user, suffix] = trimmed.split('@', 2)
    sAMAccountName = (user ?? '').trim()
    explicitUpn = (suffix ?? '').trim()
  }

  const bindCandidates: string[] = []
  const addBind = (value: string) => {
    const clean = value.trim()
    if (clean && !bindCandidates.includes(clean)) bindCandidates.push(clean)
  }

  if (explicitDomain && sAMAccountName) addBind(`${explicitDomain}\\${sAMAccountName}`)
  if (explicitUpn && sAMAccountName) addBind(`${sAMAccountName}@${explicitUpn}`)
  if (cleanDomain && sAMAccountName) addBind(`${cleanDomain}\\${sAMAccountName}`)
  if (cleanUpn && sAMAccountName) addBind(`${sAMAccountName}@${cleanUpn}`)
  addBind(trimmed)

  const userIdCandidates: string[] = []
  const addUserId = (value: string) => {
    const clean = value.trim()
    if (clean && !userIdCandidates.some((existing) => existing.toUpperCase() === clean.toUpperCase())) {
      userIdCandidates.push(clean)
    }
  }
  addUserId(sAMAccountName)
  if (explicitDomain && sAMAccountName) addUserId(`${explicitDomain}\\${sAMAccountName}`)
  if (cleanDomain && sAMAccountName) addUserId(`${cleanDomain}\\${sAMAccountName}`)
  addUserId(trimmed)

  const emailCandidate = explicitUpn
    ? `${sAMAccountName}@${explicitUpn}`
    : cleanUpn
      ? `${sAMAccountName}@${cleanUpn}`
      : ''

  return { sAMAccountName, bindCandidates, userIdCandidates, emailCandidate }
}

function performSingleLdapBind(options: {
  url: string
  bindUser: string
  password: string
  timeoutMs: number
  rejectUnauthorized: boolean
}): Promise<AdBindResult> {
  const parsed = new URL(options.url)
  const useTls = parsed.protocol === 'ldaps:'
  if (!useTls && parsed.protocol !== 'ldap:') {
    return Promise.reject(
      Object.assign(new Error(`Unsupported AD_LDAP_URL protocol "${parsed.protocol}". Use ldaps:// or ldap://.`), {
        status: 503,
        code: 'AD_CONFIG_INVALID',
      }),
    )
  }
  const host = parsed.hostname
  const port = parsed.port ? Number(parsed.port) : useTls ? 636 : 389

  return new Promise<AdBindResult>((resolve, reject) => {
    let settled = false
    let received = Buffer.alloc(0)
    const socket = useTls
      ? tls.connect({
          host,
          port,
          servername: host,
          rejectUnauthorized: options.rejectUnauthorized,
        })
      : net.connect({ host, port })

    const finish = (err?: Error, result?: AdBindResult) => {
      if (settled) return
      settled = true
      socket.removeAllListeners()
      socket.destroy()
      if (err) reject(err)
      else if (result) resolve(result)
    }

    socket.setTimeout(options.timeoutMs, () => {
      finish(
        Object.assign(
          new Error('Active Directory server timed out. Verify AD_LDAP_URL and firewall connectivity.'),
          { status: 504, code: 'AD_TIMEOUT' },
        ),
      )
    })

    socket.once('error', (err) => {
      finish(
        Object.assign(
          new Error(`Could not connect to Active Directory server (${err.message}).`),
          { status: 503, code: 'AD_UNREACHABLE' },
        ),
      )
    })

    const sendBind = () => {
      if (settled) return
      const packet = encodeLdapBindRequest(1, options.bindUser, options.password)
      socket.write(packet)
    }

    socket.once(useTls ? 'secureConnect' : 'connect', sendBind)

    socket.on('data', (chunk: Buffer) => {
      if (settled) return
      received = Buffer.concat([received, chunk])
      try {
        const parsedResponse = decodeLdapBindResponse(received)
        if (parsedResponse) finish(undefined, parsedResponse)
      } catch (err) {
        finish(
          Object.assign(
            new Error(err instanceof Error ? err.message : 'Invalid Active Directory response.'),
            { status: 502, code: 'AD_BAD_RESPONSE' },
          ),
        )
      }
    })

    socket.once('close', () => {
      if (!settled) {
        finish(
          Object.assign(new Error('Active Directory closed the connection unexpectedly.'), {
            status: 503,
            code: 'AD_CONNECTION_CLOSED',
          }),
        )
      }
    })
  })
}

export function isAdAuthConfigured() {
  return Boolean(config.AD_AUTH_ENABLED && config.AD_LDAP_URL.trim())
}

export async function verifyAdCredentials(rawUsername: string, password: string) {
  if (!config.AD_AUTH_ENABLED) {
    throw Object.assign(
      new Error(
        'Active Directory sign-in is disabled. Set AD_AUTH_ENABLED=true and AD_LDAP_URL in SelfServiceBackend/.env, then restart SSP.',
      ),
      { status: 503, code: 'AD_NOT_ENABLED' },
    )
  }
  if (!config.AD_LDAP_URL.trim()) {
    throw Object.assign(
      new Error(
        'Active Directory server URL is missing. Set AD_LDAP_URL (e.g. ldaps://dc01.hijrabank.local:636) in SelfServiceBackend/.env.',
      ),
      { status: 503, code: 'AD_CONFIG_MISSING' },
    )
  }

  // Strictly block anonymous/unauthenticated binds.
  if (!rawUsername.trim() || !password) {
    throw Object.assign(new Error('Active Directory username and password are required.'), {
      status: 422,
    })
  }

  const domain = config.AD_DOMAIN || config.BC_DOMAIN
  const identity = normalizeAdIdentity(rawUsername, domain, config.AD_UPN_SUFFIX)
  if (!identity.sAMAccountName) {
    throw Object.assign(new Error('Enter a valid Active Directory username.'), { status: 422 })
  }

  let lastResult: AdBindResult | null = null
  for (const bindUser of identity.bindCandidates) {
    const result = await performSingleLdapBind({
      url: config.AD_LDAP_URL.trim(),
      bindUser,
      password,
      timeoutMs: config.AD_BIND_TIMEOUT_MS,
      rejectUnauthorized: config.AD_TLS_REJECT_UNAUTHORIZED,
    })
    if (result.ok) {
      return { identity, bindUser }
    }
    lastResult = result
    // Avoid triggering AD account lockouts by retrying alternate username formats
    // when the domain controller explicitly reported wrong password / locked / disabled.
    const diag = result.diagnosticMessage.toLowerCase()
    if (/\bdata\s+(52e|775|533|532|773|701)\b/.test(diag)) {
      break
    }
  }

  const mapped = mapAdBindError(lastResult?.resultCode ?? 49, lastResult?.diagnosticMessage ?? '')
  throw Object.assign(new Error(mapped.message), { status: mapped.status, code: 'AD_AUTH_FAILED' })
}
