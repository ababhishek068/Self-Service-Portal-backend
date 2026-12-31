import { config } from './config.js'
import { execFile } from 'node:child_process'
import { completeBcCall, failBcCall, startBcCall } from './requestLogger.js'

export type ODataRecord = Record<string, unknown>
export type SoapEndpoint = {
  url: string
  namespace: string
}

/** Standard Microsoft Dynamics SOAP namespace for a published codeunit service. */
export function codeunitSoapNamespace(serviceName: string) {
  return `urn:microsoft-dynamics-schemas/codeunit/${serviceName.trim()}`
}

/**
 * Replace only the published codeunit service at the end of a SOAP URL.
 * URL handles trailing slashes, escaped company names, query strings and tenants safely.
 */
export function deriveCodeunitSoapUrl(baseUrl: string, serviceName: string) {
  const url = new URL(baseUrl)
  const pathParts = url.pathname.split('/').filter(Boolean)
  if (pathParts.length === 0) {
    throw new Error(`Cannot derive a Business Central codeunit URL from ${baseUrl}`)
  }
  pathParts[pathParts.length - 1] = serviceName.trim()
  url.pathname = `/${pathParts.join('/')}`
  return url.toString()
}

function authHeaders(): Record<string, string> {
  if (config.BC_AUTH_MODE !== 'basic') return {}
  if (!config.BC_NAV_USER || !config.BC_NAV_PASSWORD) return {}
  const token = Buffer.from(`${config.BC_NAV_USER}:${config.BC_NAV_PASSWORD}`).toString('base64')
  return { Authorization: `Basic ${token}` }
}

export function usesWindowsCurlAuth(mode: string) {
  return mode === 'ntlm' || mode === 'windows' || mode === 'negotiate'
}

export function formatWindowsAuthUsername(domain: string, user: string) {
  const cleanUser = user.trim()
  const cleanDomain = domain.trim()
  if (!cleanDomain || cleanUser.includes('\\') || cleanUser.includes('@')) {
    return cleanUser
  }
  return `${cleanDomain}\\${cleanUser}`
}

function requestWithCurlNtlm(options: {
  method: 'GET' | 'POST' | 'PATCH'
  url: string
  headers: Record<string, string>
  body?: string
  timeoutMs?: number
}) {
  return new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
    if (!config.BC_NAV_USER || !config.BC_NAV_PASSWORD) {
      reject(new Error('BC_NAV_USER and BC_NAV_PASSWORD are required for Windows/NTLM auth'))
      return
    }

    const username = formatWindowsAuthUsername(config.BC_DOMAIN, config.BC_NAV_USER)
    const authFlag = config.BC_AUTH_MODE === 'negotiate' ? '--negotiate' : '--ntlm'
    const timeoutSeconds = Math.max(1, Math.ceil((options.timeoutMs ?? config.BC_REQUEST_TIMEOUT_MS) / 1000))
    const args = [
      '--silent',
      '--show-error',
      '--location',
      authFlag,
      '--max-time',
      String(timeoutSeconds),
      '--user',
      `${username}:${config.BC_NAV_PASSWORD}`,
      '--write-out',
      '\n%{http_code}',
    ]

    for (const [key, value] of Object.entries(options.headers)) {
      args.push('--header', `${key}: ${value}`)
    }

    if (options.method === 'POST') {
      args.push('--request', 'POST')
      args.push('--data-binary', options.body ?? '')
    } else if (options.method === 'PATCH') {
      args.push('--request', 'PATCH')
      args.push('--data-binary', options.body ?? '')
    }

    args.push(options.url)

    execFile('curl', args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message))
        return
      }

      const output = stdout.trimEnd()
      const newlineIndex = output.lastIndexOf('\n')
      if (newlineIndex < 0) {
        reject(new Error(`Unexpected curl response: ${output}`))
        return
      }

      const body = output.slice(0, newlineIndex)
      const statusCode = Number(output.slice(newlineIndex + 1))
      if (!Number.isFinite(statusCode)) {
        reject(new Error(`Unexpected curl status code: ${output.slice(newlineIndex + 1)}`))
        return
      }

      resolve({ statusCode, body })
    })
  })
}

function normalizeBaseUrl(value: string) {
  return value.endsWith('/') ? value : `${value}/`
}

function logTarget(value: URL | string) {
  const url = value instanceof URL ? value : new URL(value)
  return `${url.origin}${url.pathname}`
}

function responseBytes(value: string) {
  return Buffer.byteLength(value, 'utf8')
}

/**
 * Escape a value for use inside an OData v4 string literal.
 * Per OData spec, single quotes inside a string literal are doubled.
 *
 * Use as: `Foo eq '${odataString(value)}'`
 */
export function odataString(value: unknown) {
  return String(value ?? '').replaceAll("'", "''")
}

function toQueryString(query: Record<string, unknown>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  return params.toString()
}

/**
 * Low-level OData GET. Returns the parsed JSON body as-is so callers can
 * read both `value` and `@odata.count` if they asked for `$count=true`.
 */
export async function fetchODataRaw(
  serviceName: string,
  query: Record<string, unknown> = {},
  baseUrl: string = config.BC_ODATA_BASE_URL,
) {
  const base = normalizeBaseUrl(baseUrl)
  const url = new URL(serviceName, base)
  const qs = toQueryString(query)
  if (qs) url.search = qs

  const call = startBcCall({
    protocol: 'OData',
    method: 'GET',
    operation: serviceName,
    target: logTarget(url),
    metadata: `queryKeys=${Object.keys(query).sort().join(',') || '-'}`,
  })
  let statusCode: number | undefined

  try {
    if (usesWindowsCurlAuth(config.BC_AUTH_MODE)) {
      const response = await requestWithCurlNtlm({
        method: 'GET',
        url: url.toString(),
        headers: { Accept: 'application/json' },
        timeoutMs: config.BC_REQUEST_TIMEOUT_MS,
      })
      statusCode = response.statusCode
      if (response.statusCode < 200 || response.statusCode >= 300) {
        const err = new Error(`Business Central OData ${response.statusCode}: ${response.body}`)
        if (response.statusCode === 401) {
          Object.assign(err, {
            status: 502,
            code: 'BC_AUTH_FAILED',
            message:
              'Business Central rejected the service account (401). Check BC_NAV_USER, BC_NAV_PASSWORD, and BC_AUTH_MODE (HIJRA UAT often needs ntlm).',
          })
        }
        throw err
      }
      const data = response.body ? JSON.parse(response.body) : null
      completeBcCall(call, response.statusCode, responseBytes(response.body))
      return data
    }

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...authHeaders(),
      },
      signal: AbortSignal.timeout(config.BC_REQUEST_TIMEOUT_MS),
    })

    statusCode = response.status
    const text = await response.text()
    if (!response.ok) {
      const err = new Error(`Business Central OData ${response.status}: ${text}`)
      if (response.status === 401) {
        Object.assign(err, {
          status: 502,
          code: 'BC_AUTH_FAILED',
          message:
            'Business Central rejected the service account (401). Check BC_NAV_USER, BC_NAV_PASSWORD, and BC_AUTH_MODE (HIJRA UAT often needs ntlm).',
        })
      }
      throw err
    }
    const data = text ? JSON.parse(text) : null
    completeBcCall(call, response.status, responseBytes(text))
    return data
  } catch (error) {
    failBcCall(call, error, statusCode)
    throw error
  }
}

export async function fetchOData(serviceName: string, query: Record<string, unknown> = {}) {
  const data = await fetchODataRaw(serviceName, query)
  if (data && typeof data === 'object' && Array.isArray(data.value)) return data.value as ODataRecord[]
  return data
}

export async function fetchODataFromBase(
  baseUrl: string,
  serviceName: string,
  query: Record<string, unknown> = {},
) {
  const data = await fetchODataRaw(serviceName, query, baseUrl)
  if (data && typeof data === 'object' && Array.isArray(data.value)) return data.value as ODataRecord[]
  return data
}

/** PATCH a single OData entity by primary key (e.g. employee No). */
export async function patchODataRecord(
  baseUrl: string,
  serviceName: string,
  key: string,
  body: Record<string, unknown>,
) {
  const base = normalizeBaseUrl(baseUrl)
  const url = `${base}${serviceName}('${odataString(key)}')`
  const json = JSON.stringify(body)
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'If-Match': '*',
  }

  const call = startBcCall({
    protocol: 'OData',
    method: 'PATCH',
    operation: serviceName,
    target: logTarget(url),
    metadata: `key=${key}`,
  })
  let statusCode: number | undefined

  try {
    if (usesWindowsCurlAuth(config.BC_AUTH_MODE)) {
      const response = await requestWithCurlNtlm({
        method: 'PATCH',
        url,
        headers,
        body: json,
        timeoutMs: config.BC_REQUEST_TIMEOUT_MS,
      })
      statusCode = response.statusCode
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new Error(`Business Central OData ${response.statusCode}: ${response.body}`)
      }
      completeBcCall(call, response.statusCode, responseBytes(response.body))
      return
    }

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        ...headers,
        ...authHeaders(),
      },
      body: json,
      signal: AbortSignal.timeout(config.BC_REQUEST_TIMEOUT_MS),
    })
    statusCode = response.status
    const text = await response.text()
    if (!response.ok) {
      throw new Error(`Business Central OData ${response.status}: ${text}`)
    }
    completeBcCall(call, response.status, responseBytes(text))
  } catch (error) {
    failBcCall(call, error, statusCode)
    throw error
  }
}

/** Fetch raw OData $metadata XML from a company OData base URL. */
export async function fetchODataMetadata(baseUrl: string) {
  const base = normalizeBaseUrl(baseUrl)
  const url = new URL('$metadata', base).toString()
  const call = startBcCall({
    protocol: 'OData',
    method: 'GET',
    operation: '$metadata',
    target: logTarget(url),
    metadata: 'metadata',
  })
  let statusCode: number | undefined

  try {
    if (usesWindowsCurlAuth(config.BC_AUTH_MODE)) {
      const response = await requestWithCurlNtlm({
        method: 'GET',
        url,
        headers: { Accept: 'application/xml' },
        timeoutMs: config.BC_REQUEST_TIMEOUT_MS,
      })
      statusCode = response.statusCode
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new Error(`Business Central OData metadata ${response.statusCode}: ${response.body}`)
      }
      completeBcCall(call, response.statusCode, responseBytes(response.body))
      return response.body
    }

    const response = await fetch(url, {
      headers: {
        Accept: 'application/xml',
        ...authHeaders(),
      },
      signal: AbortSignal.timeout(config.BC_REQUEST_TIMEOUT_MS),
    })
    statusCode = response.status
    const text = await response.text()
    if (!response.ok) {
      throw new Error(`Business Central OData metadata ${response.status}: ${text}`)
    }
    completeBcCall(call, response.status, responseBytes(text))
    return text
  } catch (error) {
    failBcCall(call, error, statusCode)
    throw error
  }
}

export async function postOData(serviceName: string, payload: Record<string, unknown>) {
  const base = normalizeBaseUrl(config.BC_ODATA_BASE_URL)
  const url = new URL(serviceName, base)
  const body = JSON.stringify(payload)
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }

  const call = startBcCall({
    protocol: 'OData',
    method: 'POST',
    operation: serviceName,
    target: logTarget(url),
    metadata: `bodyKeys=${Object.keys(payload).sort().join(',') || '-'}`,
  })
  let statusCode: number | undefined

  try {
    if (usesWindowsCurlAuth(config.BC_AUTH_MODE)) {
      const response = await requestWithCurlNtlm({
        method: 'POST',
        url: url.toString(),
        headers,
        body,
      })
      statusCode = response.statusCode
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw Object.assign(
          new Error(`Business Central OData ${response.statusCode}: ${response.body}`),
          { status: response.statusCode === 401 ? 502 : 422, code: 'BC_ODATA_VALIDATION' },
        )
      }
      const data = response.body ? JSON.parse(response.body) : null
      completeBcCall(call, response.statusCode, responseBytes(response.body))
      return data as ODataRecord | null
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        ...authHeaders(),
      },
      body,
    })

    statusCode = response.status
    const text = await response.text()
    if (!response.ok) {
      throw Object.assign(
        new Error(`Business Central OData ${response.status}: ${text}`),
        { status: response.status === 401 ? 502 : 422, code: 'BC_ODATA_VALIDATION' },
      )
    }
    const data = text ? JSON.parse(text) : null
    completeBcCall(call, response.status, responseBytes(text))
    return data as ODataRecord | null
  } catch (error) {
    failBcCall(call, error, statusCode)
    throw error
  }
}

/**
 * Returns the count of rows that would be produced by `query` against
 * `serviceName`. Equivalent to Laravel's `->count()` over the OData client.
 */
export async function fetchODataCount(serviceName: string, query: Record<string, unknown> = {}) {
  const data = await fetchODataRaw(serviceName, { ...query, $count: 'true', $top: 0 })
  if (data && typeof data === 'object') {
    const value = data['@odata.count']
    if (typeof value === 'number') return value
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
    if (Array.isArray(data.value)) return data.value.length
  }
  return 0
}

function escapeXml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function soapEnvelope(
  methodName: string,
  params: Record<string, unknown>,
  namespace = config.BC_SOAP_NAMESPACE,
) {
  const body = Object.entries(params)
    .map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`)
    .join('')

  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <${methodName} xmlns="${namespace}">
      ${body}
    </${methodName}>
  </soap:Body>
</soap:Envelope>`
}

function parseSoapReturnValue(xml: string) {
  const match = xml.match(/<return_value>([\s\S]*?)<\/return_value>/)
  if (!match) return null
  return match[1]
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

function decodeXml(value: string) {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

export function soapFaultMessage(xml: string) {
  const match = xml.match(/<faultstring(?:\s[^>]*)?>([\s\S]*?)<\/faultstring>/i)
  return match ? decodeXml(match[1]!.trim()) : ''
}

export function friendlySoapFaultMessage(fault: string) {
  return /can only be applied by\s*(male|female)/i.test(fault)
    ? (() => {
        const gender = (fault.match(/can only be applied by\s*(male|female)/i)?.[1] ?? '').toLowerCase()
        const who = gender === 'female' ? 'female' : 'male'
        return `This leave type can be applied only by ${who} employees. Your HR employee card may show the correct gender, but Business Central checked the wrong staff record when creating leave from the portal. Ask TA to publish AL hotfix 1.0.5.181 (HR Leave Application gender fix), then retry.`
      })()
    : /leave approval workflow is not enabled/i.test(fault)
      ? 'Leave approval workflow is not enabled in Business Central for HR Leave Application. Ask the BC administrator to configure Approvals for leave, then try Request Approval again.'
    : /leave draft cannot be discarded/i.test(fault)
      ? 'This leave draft could not be discarded. Verify the application is still Open in Business Central, then try again.'
    : /leave application cannot be sent for approval or was not found/i.test(fault)
      ? 'This leave application could not be sent for approval. It must be an open draft with an approver configured in Business Central. Refresh and try again, or ask the BC administrator to check the leave approval workflow and your approver setup.'
    : /not supported by related approval workflow/i.test(fault)
    ? 'The Business Central approval workflow is not configured for this document type. Ask the BC administrator to enable it before requesting or cancelling approval.'
    : /Vendor Posting Group does not exist/i.test(fault)
      ? 'The Business Central vendor used by this requisition has no Vendor Posting Group. Ask the BC administrator to complete the vendor posting setup, then add the line again.'
    : /can't be evaluated into type Boolean/i.test(fault)
      ? 'Business Central rejected a yes/no flag on this leave request. Retry after setting half day to Normal, or contact support if the error persists.'
    : /Annual must be equal to 'Yes'/i.test(fault)
      ? 'Half-day leave is only allowed for annual leave. Choose Annual Leave or set half day to Normal.'
    : /Related table or record for attached file was not found/i.test(fault)
      ? 'Business Central does not support attachments on this document type. Attach files only on imprest, staff claim, or petty cash requests.'
    : /length of the string is (\d+), but it must be less than or equal to (\d+)/i.test(fault)
      ? (() => {
          const match = fault.match(
            /length of the string is (\d+), but it must be less than or equal to (\d+).*Value:\s*(.+)$/i,
          )
          const max = match?.[2] ?? '20'
          const value = match?.[3]?.trim() ?? 'that value'
          return `A value from your employee profile is too long for Business Central (${value}). Ask HR to shorten the department or dimension code to ${max} characters or less.`
        })()
    : /Parameter hospitalCategory.*is null/i.test(fault)
      ? 'Business Central requires a hospital category value on claim lines. Retry after selecting claim type and amount.'
    : /Automatic Asset Tag generation is disabled/i.test(fault)
      ? 'This fixed asset has no Asset Tag, and CuPortalFacility on UAT still blocks auto-tag. Publish AL hotfix 1.0.5.178 (StaffPortalCodeunit + PortalFacilityMgt), then retry. Temporary workaround: set Asset Tag on the Fixed Asset card in Business Central.'
    : /Asset Capitalization Setup is missing/i.test(fault)
      ? 'Business Central Asset Capitalization Setup is incomplete. Publish AL hotfix 1.0.5.178 (includes PortalFacilityMgt) so maintenance can use the Fixed Asset number as the tag.'
    : /Transport Requisition No/i.test(fault) && /already exists/i.test(fault)
      ? 'Business Central could not allocate a Transport Requisition number. Ask the BC administrator to repair the TR number-series configuration and remove the blank-number record.'
    : /contains a value \(([^)]+)\) that cannot be found in the related table \(([^)]+)\)/i.test(fault)
      ? (() => {
          const match = fault.match(
            /contains a value \(([^)]+)\) that cannot be found in the related table \(([^)]+)\)/i,
          )
          const value = match?.[1]?.trim() ?? 'selected value'
          const table = match?.[2]?.trim() ?? 'related table'
          return `The selected value "${value}" is no longer available in Business Central (${table}). Refresh the page and select it again from the current list.`
        })()
      : fault
}

function soapFaultError(status: number, xml: string) {
  const fault = soapFaultMessage(xml)
  const friendlyFault = friendlySoapFaultMessage(fault)
  const message = friendlyFault
    ? `Business Central rejected the request: ${friendlyFault}`
    : `Business Central SOAP request failed with status ${status}`
  const duplicate = /already exists|duplicate/i.test(fault)
  return Object.assign(new Error(message), {
    status: duplicate ? 409 : 422,
    code: duplicate ? 'BC_DUPLICATE' : 'BC_VALIDATION',
  })
}

export async function callSoapMethod(
  methodName: string,
  params: Record<string, unknown>,
  endpoint: SoapEndpoint = {
    url: config.BC_SOAP_CODEUNIT_URL,
    namespace: config.BC_SOAP_NAMESPACE,
  },
) {
  const body = soapEnvelope(methodName, params, endpoint.namespace)
  const headers = {
    Accept: 'text/xml',
    'Content-Type': 'text/xml; charset=utf-8',
    SOAPAction: `${endpoint.namespace}:${methodName}`,
  }

  const call = startBcCall({
    protocol: 'SOAP',
    method: 'POST',
    operation: methodName,
    target: logTarget(endpoint.url),
    metadata: `paramKeys=${Object.keys(params).sort().join(',') || '-'}`,
  })
  let statusCode: number | undefined

  try {
    if (usesWindowsCurlAuth(config.BC_AUTH_MODE)) {
      const response = await requestWithCurlNtlm({
        method: 'POST',
        url: endpoint.url,
        headers,
        body,
      })
      statusCode = response.statusCode
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw soapFaultError(response.statusCode, response.body)
      }
      completeBcCall(call, response.statusCode, responseBytes(response.body))
      return {
        returnValue: parseSoapReturnValue(response.body),
        raw: response.body,
      }
    }

    const response = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        ...headers,
        ...authHeaders(),
      },
      body,
    })

    statusCode = response.status
    const xml = await response.text()
    if (!response.ok) {
      throw soapFaultError(response.status, xml)
    }

    completeBcCall(call, response.status, responseBytes(xml))
    return {
      returnValue: parseSoapReturnValue(xml),
      raw: xml,
    }
  } catch (error) {
    failBcCall(call, error, statusCode)
    throw error
  }
}
