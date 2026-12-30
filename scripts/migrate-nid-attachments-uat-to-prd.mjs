#!/usr/bin/env node
/**
 * Copies Employee Card attachments (NID project: Table 5200 / 50746)
 * directly from UAT Business Central -> Production Business Central one file at a time
 * using QyDocumentAttachments (ODataV4) + GetDocumentAttachment / UploadDocumentAttachment (SOAP).
 *
 * Safe, resumable (skips existing attachments in PRD), and avoids 835 MB browser/IIS upload limits.
 *
 * Usage:
 *   UAT_ODATA_BASE="http://UAT:7048/BC240/ODataV4/Company('ABH-Partner')/" \
 *   UAT_SOAP_URL="http://UAT:7047/BC240/WS/ABH-Partner/Codeunit/CuStaffPortal" \
 *   PRD_ODATA_BASE="http://146.161.102.8:7048/BC240/ODataV4/Company('ABH-Partner')/" \
 *   PRD_SOAP_URL="http://146.161.102.8:7047/BC240/WS/ABH-Partner/Codeunit/CuStaffPortal" \
 *   BC_NAV_USER="DOMAIN\\user" BC_NAV_PASSWORD="secret" \
 *   node scripts/migrate-nid-attachments-uat-to-prd.mjs --dry-run
 */
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DRY_RUN = process.argv.includes('--dry-run')
const UAT_ODATA_BASE = ensureSlash(process.env.UAT_ODATA_BASE || '')
const UAT_SOAP_URL = (process.env.UAT_SOAP_URL || '').trim()
const PRD_ODATA_BASE = ensureSlash(process.env.PRD_ODATA_BASE || '')
const PRD_SOAP_URL = (process.env.PRD_SOAP_URL || '').trim()
const USER = process.env.BC_NAV_USER || ''
const PASSWORD = process.env.BC_NAV_PASSWORD || ''
const TABLE_IDS = (process.env.NID_TABLE_IDS || '5200,50746')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n > 0)
const NAMESPACE = process.env.BC_SOAP_NAMESPACE || 'urn:microsoft-dynamics-schemas/codeunit/CuStaffPortal'

if (!UAT_ODATA_BASE || !UAT_SOAP_URL || !PRD_ODATA_BASE || !PRD_SOAP_URL || !USER || !PASSWORD) {
  console.error('Missing required env vars: UAT_ODATA_BASE, UAT_SOAP_URL, PRD_ODATA_BASE, PRD_SOAP_URL, BC_NAV_USER, BC_NAV_PASSWORD')
  process.exit(1)
}

function ensureSlash(u) {
  const s = u.trim()
  if (!s) return ''
  return s.endsWith('/') ? s : `${s}/`
}

function escapeXml(v) {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function decodeXml(v) {
  return String(v ?? '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

function curlRequest({ method = 'GET', url, headers = {}, body = '' }) {
  return new Promise((resolve, reject) => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'bc-nid-'))
    const bodyFile = path.join(tmpDir, 'req.xml')
    const args = [
      '--silent',
      '--show-error',
      '--location',
      '--ntlm',
      '--max-time',
      '180',
      '--user',
      `${USER}:${PASSWORD}`,
      '--write-out',
      '\n%{http_code}',
    ]
    for (const [k, v] of Object.entries(headers)) {
      args.push('--header', `${k}: ${v}`)
    }
    if (method === 'POST') {
      writeFileSync(bodyFile, body, 'utf-8')
      args.push('--request', 'POST', '--data-binary', `@${bodyFile}`)
    }
    args.push(url)

    execFile('curl', args, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      try { rmSync(tmpDir, { recursive: true, force: true }) } catch {}
      if (err) return reject(new Error(stderr || err.message))
      const out = stdout.trimEnd()
      const idx = out.lastIndexOf('\n')
      if (idx < 0) return reject(new Error(`Unexpected response: ${out}`))
      const status = Number(out.slice(idx + 1))
      const text = out.slice(0, idx)
      if (status < 200 || status >= 300) {
        return reject(new Error(`HTTP ${status}: ${text.slice(0, 500)}`))
      }
      resolve(text)
    })
  })
}

async function listAttachments(odataBase) {
  for (const col of ['TableID', 'Table_ID']) {
    try {
      const filter = `(${TABLE_IDS.map((id) => `${col} eq ${id}`).join(' or ')})`
      let nextUrl = `${odataBase}QyDocumentAttachments?$filter=${encodeURIComponent(filter)}`
      const all = []
      while (nextUrl) {
        const txt = await curlRequest({ url: nextUrl, headers: { Accept: 'application/json' } })
        const json = JSON.parse(txt)
        if (Array.isArray(json.value)) all.push(...json.value)
        nextUrl = json['@odata.nextLink'] || ''
      }
      return all
    } catch (err) {
      if (col === 'Table_ID') throw err
    }
  }
  return []
}

async function callSoap(soapUrl, method, params) {
  const inner = Object.entries(params)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('')
  const envelope =
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Body><${method} xmlns="${NAMESPACE}">${inner}</${method}></soap:Body></soap:Envelope>`
  const xml = await curlRequest({
    method: 'POST',
    url: soapUrl,
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: `${NAMESPACE}:${method}`,
    },
    body: envelope,
  })
  const fault = xml.match(/<faultstring(?:\s[^>]*)?>([\s\S]*?)<\/faultstring>/i)
  if (fault) throw new Error(decodeXml(fault[1]))
  const ret = xml.match(/<return_value>([\s\S]*?)<\/return_value>/)
  return ret ? decodeXml(ret[1]) : ''
}

function normalizeFileName(row) {
  let name = String(row.FileName || row.Name || 'attachment').trim()
  const ext = String(row.FileExtension || row.Extension || '').replace(/^\./, '').trim()
  if (ext && !name.toLowerCase().endsWith(`.${ext.toLowerCase()}`)) {
    name = `${name}.${ext}`
  }
  return name
}

function dedupeKey(row) {
  const tbl = String(row.TableID ?? row.Table_ID ?? '')
  const no = String(row.No ?? '').trim().toUpperCase()
  const fn = normalizeFileName(row).toLowerCase()
  return `${tbl}|${no}|${fn}`
}

async function main() {
  console.log(`Reading UAT Employee attachments (TableIDs: ${TABLE_IDS.join(', ')})...`)
  const uatRows = await listAttachments(UAT_ODATA_BASE)
  console.log(`Found ${uatRows.length} attachment(s) on UAT.`)

  console.log('Checking existing PRD Employee attachments...')
  const prdRows = await listAttachments(PRD_ODATA_BASE)
  const prdKeys = new Set(prdRows.map(dedupeKey))
  console.log(`Found ${prdRows.length} attachment(s) on PRD.`)

  const pending = uatRows.filter((r) => !prdKeys.has(dedupeKey(r)))
  console.log(`Skipped duplicates: ${uatRows.length - pending.length} | Pending transfer: ${pending.length}`)

  if (DRY_RUN) {
    console.log('Dry-run complete. Remove --dry-run to transfer files.')
    return
  }

  let ok = 0
  let fail = 0
  for (let i = 0; i < pending.length; i++) {
    const row = pending[i]
    const tbl = Number(row.TableID ?? row.Table_ID ?? 5200)
    const no = String(row.No ?? '').trim()
    const id = String(row.ID ?? row.Id ?? row.AttachmentID ?? '').trim()
    const fileName = normalizeFileName(row)
    const desc = String(row.DocumentDescription ?? row.Description ?? fileName).trim().slice(0, 250)

    try {
      const b64 = await callSoap(UAT_SOAP_URL, 'GetDocumentAttachment', {
        docNo: no,
        attachmentID: id,
        tableID: tbl,
      })
      if (!b64) throw new Error('Empty Base64 returned from UAT')
      const res = await callSoap(PRD_SOAP_URL, 'UploadDocumentAttachment', {
        docNo: no,
        docNo2: no,
        description: desc || fileName,
        tableID: tbl,
        file: b64,
        fileName,
      })
      if (res && res.trim().toLowerCase() === 'false') {
        throw new Error('UploadDocumentAttachment returned false')
      }
      ok++
      console.log(`[${i + 1}/${pending.length}] OK: Table=${tbl} Emp=${no} File=${fileName}`)
    } catch (err) {
      fail++
      console.error(`[${i + 1}/${pending.length}] FAIL: Table=${tbl} Emp=${no} File=${fileName} -> ${err instanceof Error ? err.message : err}`)
    }
  }
  console.log(`Done. Transferred: ${ok}, Failed: ${fail}, Skipped: ${uatRows.length - pending.length}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
