/**
 * Zero-dependency, 100% offline/on-prem browser preview parser for .docx and .xlsx files.
 * Uses native DecompressionStream('deflate-raw') to extract XML safely with zero XSS risk
 * (returns structured blocks/rows rendered as React elements instead of raw HTML).
 */

export type DocxRun = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
}

export type DocxBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: DocxRun[] }
  | { type: 'paragraph'; runs: DocxRun[]; isListItem?: boolean }
  | { type: 'table'; rows: string[][][] }

export type OfficePreviewResult =
  | { kind: 'docx'; blocks: DocxBlock[] }
  | { kind: 'xlsx'; sheetName: string; rows: string[][]; truncated?: boolean }

function readUint16LE(view: DataView, offset: number): number {
  return view.getUint16(offset, true)
}

function readUint32LE(view: DataView, offset: number): number {
  return view.getUint32(offset, true)
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support inline Office decompression. Please click Download.')
  }
  const copy = new Uint8Array(compressed.byteLength)
  copy.set(compressed)
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buf = await new Response(stream).arrayBuffer()
  return new Uint8Array(buf)
}

async function unzipEntries(buffer: ArrayBuffer): Promise<Map<string, () => Promise<Uint8Array>>> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const decoder = new TextDecoder('utf-8')
  const entries = new Map<string, () => Promise<Uint8Array>>()

  // Find End of Central Directory record (signature 0x06054b50) scanning from end
  let eocdOffset = -1
  const minOffset = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (readUint32LE(view, i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid Office document archive.')
  }

  const totalEntries = readUint16LE(view, eocdOffset + 10)
  const cdOffset = readUint32LE(view, eocdOffset + 16)
  let ptr = cdOffset

  for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx += 1) {
    if (readUint32LE(view, ptr) !== 0x02014b50) break
    const method = readUint16LE(view, ptr + 10)
    const compressedSize = readUint32LE(view, ptr + 20)
    const fileNameLen = readUint16LE(view, ptr + 28)
    const extraLen = readUint16LE(view, ptr + 30)
    const commentLen = readUint16LE(view, ptr + 32)
    const localHeaderOffset = readUint32LE(view, ptr + 42)
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen))
    ptr += 46 + fileNameLen + extraLen + commentLen

    entries.set(name, async () => {
      if (localHeaderOffset + 30 > bytes.length || readUint32LE(view, localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Corrupt entry: ${name}`)
      }
      const lhNameLen = readUint16LE(view, localHeaderOffset + 26)
      const lhExtraLen = readUint16LE(view, localHeaderOffset + 28)
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
      const slice = bytes.subarray(dataStart, dataStart + compressedSize)
      if (method === 0) return slice
      if (method === 8) return inflateRaw(slice)
      throw new Error(`Unsupported ZIP compression method (${method}) in ${name}.`)
    })
  }
  return entries
}

function parseXmlText(bytes: Uint8Array): Document {
  const xml = new TextDecoder('utf-8').decode(bytes)
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('Could not parse Office document XML.')
  }
  return doc
}

function childElements(el: Element, localName: string): Element[] {
  const out: Element[] = []
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i]!
    if (child.localName === localName) out.push(child)
  }
  return out
}

function firstChildElement(el: Element, localName: string): Element | null {
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i]!
    if (child.localName === localName) return child
  }
  return null
}

function extractRuns(paragraph: Element): DocxRun[] {
  const runs: DocxRun[] = []
  const walk = (node: Element, inherited: { bold?: boolean; italic?: boolean; underline?: boolean }) => {
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i]!
      if (child.localName === 'r') {
        const rPr = firstChildElement(child, 'rPr')
        const bold = inherited.bold || Boolean(rPr && firstChildElement(rPr, 'b'))
        const italic = inherited.italic || Boolean(rPr && firstChildElement(rPr, 'i'))
        const underline = inherited.underline || Boolean(rPr && firstChildElement(rPr, 'u'))
        let text = ''
        for (let j = 0; j < child.children.length; j += 1) {
          const part = child.children[j]!
          if (part.localName === 't') text += part.textContent ?? ''
          else if (part.localName === 'tab') text += '    '
          else if (part.localName === 'br' || part.localName === 'cr') text += '\n'
        }
        if (text) {
          runs.push({ text, bold, italic, underline })
        }
      } else if (child.localName === 'hyperlink' || child.localName === 'ins' || child.localName === 'smartTag') {
        walk(child, inherited)
      }
    }
  }
  walk(paragraph, {})
  return runs
}

function parseDocxParagraph(p: Element): DocxBlock | null {
  const runs = extractRuns(p)
  const hasText = runs.some((r) => r.text.trim().length > 0)
  if (!hasText) return null

  const pPr = firstChildElement(p, 'pPr')
  const pStyle = pPr ? firstChildElement(pPr, 'pStyle') : null
  const styleVal = (pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '').toLowerCase()
  const isListItem = Boolean(pPr && firstChildElement(pPr, 'numPr'))

  if (/^heading\s*1$|^title$/.test(styleVal)) return { type: 'heading', level: 1, runs }
  if (/^heading\s*2$|^subtitle$/.test(styleVal)) return { type: 'heading', level: 2, runs }
  if (/^heading\s*[3-6]$/.test(styleVal)) return { type: 'heading', level: 3, runs }
  return { type: 'paragraph', runs, isListItem }
}

function parseDocxXml(doc: Document): DocxBlock[] {
  const body = doc.getElementsByTagNameNS('*', 'body')[0] ?? doc.documentElement
  const blocks: DocxBlock[] = []

  for (let i = 0; i < body.children.length; i += 1) {
    const child = body.children[i]!
    if (child.localName === 'p') {
      const parsed = parseDocxParagraph(child)
      if (parsed) blocks.push(parsed)
    } else if (child.localName === 'tbl') {
      const rows: string[][][] = []
      for (const tr of childElements(child, 'tr')) {
        const cells: string[][] = []
        for (const tc of childElements(tr, 'tc')) {
          const lines: string[] = []
          for (const p of childElements(tc, 'p')) {
            const runs = extractRuns(p)
            const txt = runs.map((r) => r.text).join('').trim()
            if (txt) lines.push(txt)
          }
          cells.push(lines)
        }
        if (cells.length) rows.push(cells)
      }
      if (rows.length) blocks.push({ type: 'table', rows })
    }
  }
  return blocks
}

function columnLettersToIndex(ref: string): number {
  const match = /^([A-Za-z]+)/.exec(ref)
  if (!match) return 0
  let col = 0
  const letters = match[1]!.toUpperCase()
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64)
  }
  return Math.max(0, col - 1)
}

function parseXlsxData(
  sheetDoc: Document,
  sharedStrings: string[],
  sheetName: string,
): { kind: 'xlsx'; sheetName: string; rows: string[][]; truncated?: boolean } {
  const MAX_ROWS = 200
  const rowEls = Array.from(sheetDoc.getElementsByTagNameNS('*', 'row'))
  const truncated = rowEls.length > MAX_ROWS
  const slice = rowEls.slice(0, MAX_ROWS)
  let maxCols = 0
  const parsedRows: string[][] = []

  for (const rowEl of slice) {
    const cells: string[] = []
    for (const c of childElements(rowEl, 'c')) {
      const ref = c.getAttribute('r') || ''
      const idx = ref ? columnLettersToIndex(ref) : cells.length
      const type = c.getAttribute('t') || ''
      let val = ''
      if (type === 's') {
        const vEl = firstChildElement(c, 'v')
        const sIdx = Number(vEl?.textContent ?? -1)
        val = sIdx >= 0 && sIdx < sharedStrings.length ? sharedStrings[sIdx]! : ''
      } else if (type === 'inlineStr') {
        const isEl = firstChildElement(c, 'is')
        val = isEl?.textContent ?? ''
      } else {
        const vEl = firstChildElement(c, 'v')
        val = vEl?.textContent ?? ''
      }
      cells[idx] = val
      if (idx + 1 > maxCols) maxCols = idx + 1
    }
    parsedRows.push(cells)
  }

  const normalized = parsedRows.map((row) =>
    Array.from({ length: maxCols }, (_, i) => row[i] ?? ''),
  )
  return { kind: 'xlsx', sheetName, rows: normalized, truncated }
}

export async function parseOfficeAttachment(
  blob: Blob,
  fileName: string,
): Promise<OfficePreviewResult> {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  const entries = await unzipEntries(await blob.arrayBuffer())

  if (ext === 'docx') {
    const docEntry = entries.get('word/document.xml')
    if (!docEntry) {
      throw new Error('Could not find word/document.xml inside this DOCX file.')
    }
    const xmlBytes = await docEntry()
    const xmlDoc = parseXmlText(xmlBytes)
    return { kind: 'docx', blocks: parseDocxXml(xmlDoc) }
  }

  if (ext === 'xlsx') {
    let sharedStrings: string[] = []
    const ssEntry = entries.get('xl/sharedStrings.xml')
    if (ssEntry) {
      const ssDoc = parseXmlText(await ssEntry())
      sharedStrings = Array.from(ssDoc.getElementsByTagNameNS('*', 'si')).map(
        (si) => si.textContent ?? '',
      )
    }
    let sheetName = 'Sheet 1'
    const wbEntry = entries.get('xl/workbook.xml')
    if (wbEntry) {
      const wbDoc = parseXmlText(await wbEntry())
      const firstSheet = wbDoc.getElementsByTagNameNS('*', 'sheet')[0]
      if (firstSheet?.getAttribute('name')) sheetName = firstSheet.getAttribute('name')!
    }
    const sheetEntry =
      entries.get('xl/worksheets/sheet1.xml') ??
      Array.from(entries.entries()).find(([k]) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))?.[1]
    if (!sheetEntry) {
      throw new Error('Could not find a worksheet inside this XLSX file.')
    }
    const sheetDoc = parseXmlText(await sheetEntry())
    return parseXlsxData(sheetDoc, sharedStrings, sheetName)
  }

  throw new Error(`Inline preview is not available for .${ext} files.`)
}
