import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, FileQuestion, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseOfficeAttachment, type DocxRun, type OfficePreviewResult } from '@/utils/officePreview'

/** The browser or built-in offline parser can show these inline without downloading. */
function viewableType(fileName: string, fileType: string) {
  const extension = fileName.toLowerCase().split('.').pop() ?? ''
  if (fileType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(extension)) {
    return fileType.startsWith('image/') ? fileType : `image/${extension === 'jpg' ? 'jpeg' : extension}`
  }
  if (fileType === 'application/pdf' || extension === 'pdf') return 'application/pdf'
  if (extension === 'docx') return 'office/docx'
  if (extension === 'xlsx') return 'office/xlsx'
  if (fileType.startsWith('text/') || ['txt', 'csv', 'json', 'xml'].includes(extension)) return 'text/plain'
  return ''
}

function renderRuns(runs: DocxRun[]) {
  return runs.map((run, idx) => {
    const classes = [
      run.bold ? 'font-semibold' : '',
      run.italic ? 'italic' : '',
      run.underline ? 'underline' : '',
    ]
      .filter(Boolean)
      .join(' ')
    return (
      <span key={idx} className={classes || undefined}>
        {run.text}
      </span>
    )
  })
}

/**
 * View an attachment in the portal (PDF, image, DOCX, XLSX, CSV, text) without downloading it.
 * Office .docx/.xlsx files are parsed client-side for 100% offline/on-prem LAN compatibility.
 */
export function AttachmentViewer({
  fileName,
  fileType,
  blob,
  loading,
  error,
  onClose,
  onDownload,
}: {
  fileName: string
  fileType: string
  blob: Blob | null
  loading: boolean
  error?: string
  onClose: () => void
  onDownload: () => void
}) {
  const type = viewableType(fileName, fileType)
  const isOffice = type === 'office/docx' || type === 'office/xlsx'
  const isText = type === 'text/plain'
  const url = useMemo(
    () => (blob && type && !isOffice && !isText ? URL.createObjectURL(new Blob([blob], { type })) : ''),
    [blob, type, isOffice, isText],
  )
  const [officeState, setOfficeState] = useState<{
    loading: boolean
    result: OfficePreviewResult | null
    error: string
  }>({ loading: false, result: null, error: '' })
  const [textContent, setTextContent] = useState<string | null>(null)

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])

  useEffect(() => {
    let active = true
    if (!blob || !isOffice) {
      setOfficeState({ loading: false, result: null, error: '' })
      return
    }
    setOfficeState({ loading: true, result: null, error: '' })
    parseOfficeAttachment(blob, fileName)
      .then((result) => {
        if (active) setOfficeState({ loading: false, result, error: '' })
      })
      .catch((err) => {
        if (active) {
          setOfficeState({
            loading: false,
            result: null,
            error: err instanceof Error ? err.message : 'Could not preview this document.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [blob, fileName, isOffice])

  useEffect(() => {
    let active = true
    if (!blob || !isText) {
      setTextContent(null)
      return
    }
    blob
      .text()
      .then((txt) => {
        if (active) setTextContent(txt)
      })
      .catch(() => {
        if (active) setTextContent('')
      })
    return () => {
      active = false
    }
  }, [blob, isText])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const extension = fileName.toLowerCase().split('.').pop() ?? ''

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[#151722]/45 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fileName}
        className="relative mx-auto flex h-[94vh] w-[min(97vw,84rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[var(--portal-navy)] to-[var(--portal-green)]" />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <p className="min-w-0 truncate text-sm font-semibold text-slate-900">{fileName}</p>
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" variant="outline" size="sm" onClick={onDownload} disabled={loading}>
              <Download className="h-4 w-4" />
              Download
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-100">
          {loading || officeState.loading ? (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" /> Opening…
            </p>
          ) : error || officeState.error ? (
            <div className="px-6 text-center text-sm">
              <p className="text-red-700">{error || officeState.error}</p>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onDownload}>
                <Download className="mr-1.5 h-4 w-4" />
                Download file
              </Button>
            </div>
          ) : isOffice && officeState.result?.kind === 'docx' ? (
            <div className="h-full w-full overflow-y-auto p-4 sm:p-8">
              <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-4 text-slate-800">
                <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
                  Word document preview (on-prem safe). Click <strong>Download</strong> for exact original layout and embedded images.
                </p>
                {officeState.result.blocks.length === 0 ? (
                  <p className="text-sm text-slate-500">This document has no readable text content. Click Download to open it in Word.</p>
                ) : (
                  officeState.result.blocks.map((block, index) => {
                    if (block.type === 'heading') {
                      if (block.level === 1) {
                        return (
                          <h1 key={index} className="text-xl font-bold text-slate-950 border-b border-slate-200 pb-1">
                            {renderRuns(block.runs)}
                          </h1>
                        )
                      }
                      if (block.level === 2) {
                        return (
                          <h2 key={index} className="text-lg font-bold text-slate-900 pt-1">
                            {renderRuns(block.runs)}
                          </h2>
                        )
                      }
                      return (
                        <h3 key={index} className="text-base font-semibold text-slate-900">
                          {renderRuns(block.runs)}
                        </h3>
                      )
                    }
                    if (block.type === 'paragraph') {
                      return (
                        <p
                          key={index}
                          className={`whitespace-pre-wrap text-sm leading-6 ${block.isListItem ? 'pl-5 relative before:content-["•"] before:absolute before:left-1.5 before:text-slate-500' : ''}`}
                        >
                          {renderRuns(block.runs)}
                        </p>
                      )
                    }
                    return (
                      <div key={index} className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full border-collapse text-xs">
                          <tbody>
                            {block.rows.map((row, rIdx) => (
                              <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-semibold' : 'border-t border-slate-200'}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="border-r border-slate-200 last:border-r-0 px-3 py-2 align-top whitespace-pre-wrap">
                                    {cell.join('\n')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          ) : isOffice && officeState.result?.kind === 'xlsx' ? (
            <div className="h-full w-full overflow-auto p-4 sm:p-6">
              <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Sheet preview: <strong>{officeState.result.sheetName}</strong>
                    {officeState.result.truncated ? ' (first 200 rows shown)' : ''}
                  </span>
                  <span>Click Download for full workbook &amp; formulas.</span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      {officeState.result.rows.map((row, rIdx) => (
                        <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-semibold text-slate-900' : 'border-t border-slate-200 hover:bg-slate-50'}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="border-r border-slate-200 last:border-r-0 px-2.5 py-1.5 whitespace-nowrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : isText ? (
            <div className="h-full w-full overflow-auto p-4 sm:p-6">
              <pre className="mx-auto max-w-5xl whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-5 font-mono text-xs leading-5 text-slate-800 shadow-sm">
                {textContent ?? ''}
              </pre>
            </div>
          ) : !type ? (
            <div className="px-6 text-center text-sm text-slate-600 space-y-2">
              <FileQuestion className="mx-auto h-8 w-8 text-slate-400" />
              <p>
                {extension === 'doc'
                  ? 'Legacy Word (.doc) binary format cannot be previewed in the browser. Click Download to open it in Word.'
                  : 'This file type cannot be shown in the browser. Download it to open it.'}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={onDownload}>
                <Download className="mr-1.5 h-4 w-4" />
                Download {fileName}
              </Button>
            </div>
          ) : type.startsWith('image/') ? (
            <img src={url} alt={fileName} className="max-h-full max-w-full object-contain" />
          ) : (
            <iframe title={fileName} src={url} className="h-full w-full bg-white" />
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
