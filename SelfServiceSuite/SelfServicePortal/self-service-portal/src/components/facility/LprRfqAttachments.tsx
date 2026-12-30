import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Download, Eye, History, Paperclip, RefreshCw, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { useToast } from '@/components/feedback/ToastProvider'
import {
  deleteLprRfqAttachment,
  downloadLprRfqAttachment,
  fetchLprRfqAttachmentBlob,
  getLprRfqAttachments,
  replaceLprRfqAttachment,
  uploadLprRfqAttachment,
  type VendorQuoteAttachment,
} from '@/api/endpoints/requestEndpoint'
import { AttachmentViewer } from '@/components/shared/AttachmentViewer'
import { useAttachmentViewer } from '@/hooks/useAttachmentViewer'
import { readFileAsBase64 } from '@/utils/readFileAsBase64'
import { formatDateTime } from '@/utils/formatters'

/**
 * Technical specifications and Technical Evaluation documents attached to the Local RFQ (BC Table ID 38).
 * Technical Team can attach evaluation reports/comments during Pending Technical, and Procurement /
 * Operations Manager / FAD can preview or download all RFQ supporting documents throughout approval.
 */
export function LprRfqAttachments({
  lprRequestId,
  rfqNo,
  canUpload,
  isTechnical,
  busy: parentBusy,
}: {
  lprRequestId: string
  rfqNo: string
  canUpload: boolean
  isTechnical: boolean
  busy?: boolean
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const [replaceTarget, setReplaceTarget] = useState<VendorQuoteAttachment | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const query = useQuery({
    queryKey: ['local-purchase', lprRequestId, 'rfq-attachments', rfqNo],
    queryFn: () => getLprRfqAttachments(lprRequestId, rfqNo),
    enabled: Boolean(rfqNo),
    retry: false,
  })
  const viewer = useAttachmentViewer((attachment: VendorQuoteAttachment) =>
    fetchLprRfqAttachmentBlob(lprRequestId, rfqNo, attachment),
  )
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const contentBase64 = await readFileAsBase64(file)
      const trimmedDesc = description.trim()
      const finalDescription = trimmedDesc
        ? isTechnical && !/^technical/i.test(trimmedDesc)
          ? `Technical Evaluation — ${trimmedDesc}`
          : trimmedDesc
        : isTechnical
          ? `Technical Evaluation — ${file.name}`
          : `Supporting Technical Document — ${file.name}`
      return uploadLprRfqAttachment(lprRequestId, {
        rfqNo,
        fileName: file.name,
        contentBase64,
        description: finalDescription,
      })
    },
    onSuccess: async () => {
      setDescription('')
      await queryClient.invalidateQueries({ queryKey: ['local-purchase', lprRequestId, 'rfq-attachments', rfqNo] })
      toast.success('Technical / RFQ document attached.')
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Could not attach document', 'RFQ attachments')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (attachmentId: string) => deleteLprRfqAttachment(lprRequestId, rfqNo, attachmentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['local-purchase', lprRequestId, 'rfq-attachments', rfqNo] })
      toast.success('RFQ document deleted.')
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Could not delete document', 'RFQ attachments')
    },
  })
  const replaceMutation = useMutation({
    mutationFn: async ({ target, file }: { target: VendorQuoteAttachment; file: File }) => {
      const contentBase64 = await readFileAsBase64(file)
      return replaceLprRfqAttachment(lprRequestId, target.id, {
        rfqNo,
        fileName: file.name,
        contentBase64,
        description: target.description || file.name,
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['local-purchase', lprRequestId, 'rfq-attachments', rfqNo] })
      toast.success('RFQ document replaced.')
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Could not replace document', 'RFQ attachments')
    },
  })

  const attachments = query.data?.attachments ?? []
  const attachmentHistory = query.data?.attachmentHistory ?? []
  if (!rfqNo) return null
  if (!canUpload && !query.isLoading && attachments.length === 0 && attachmentHistory.length === 0) return null

  const handleDelete = async (attachment: VendorQuoteAttachment) => {
    const yes = await confirm({
      title: 'Delete RFQ attachment',
      message: `Delete "${attachment.fileName}"? This action is logged in the audit trail.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (yes) deleteMutation.mutate(attachment.id)
  }

  const handleReplacePicked = async (file: File | null) => {
    const target = replaceTarget
    setReplaceTarget(null)
    if (!target || !file) return
    const yes = await confirm({
      title: 'Replace RFQ attachment',
      message: `Replace "${target.fileName}" with "${file.name}"?`,
      confirmLabel: 'Replace',
    })
    if (yes) replaceMutation.mutate({ target, file })
  }

  const download = async (attachment: VendorQuoteAttachment) => {
    setDownloading(attachment.id)
    try {
      await downloadLprRfqAttachment(lprRequestId, rfqNo, attachment)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not download the file', attachment.fileName)
    } finally {
      setDownloading(null)
    }
  }

  const disabled = Boolean(
    parentBusy || uploadMutation.isPending || deleteMutation.isPending || replaceMutation.isPending,
  )

  return (
    <div className="space-y-2 rounded-md border border-teal-100 bg-white/70 p-3">
      <input
        ref={replaceInputRef}
        type="file"
        className="sr-only"
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null
          event.target.value = ''
          void handleReplacePicked(picked)
        }}
      />
      {viewer.viewed ? (
        <AttachmentViewer
          fileName={viewer.viewed.attachment.fileName}
          fileType={viewer.viewed.attachment.fileType}
          blob={viewer.viewed.blob}
          loading={viewer.viewed.loading}
          error={viewer.viewed.error}
          onClose={viewer.close}
          onDownload={() => void download(viewer.viewed!.attachment)}
        />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-[var(--portal-navy)]">
            Technical Evaluation &amp; Supporting Documents ({rfqNo})
          </p>
          <p className="text-xs text-slate-500">
            Technical specifications, evaluation reports, and supporting documents attached to this RFQ.
          </p>
        </div>
        {canUpload ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={isTechnical ? 'Note (e.g. Technical evaluation report)' : 'Document note (optional)'}
              className="h-8 w-56 text-xs"
              disabled={disabled}
            />
            <label
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-teal-600 bg-teal-50 px-3 text-xs font-medium text-teal-800 hover:bg-teal-100 ${disabled ? 'pointer-events-none opacity-60' : ''}`}
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadMutation.isPending
                ? 'Uploading…'
                : isTechnical
                  ? 'Attach Technical Doc'
                  : 'Attach Document'}
              <input
                type="file"
                className="sr-only"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                disabled={disabled}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) uploadMutation.mutate(file)
                  event.target.value = ''
                }}
              />
            </label>
          </div>
        ) : null}
      </div>

      {query.isLoading ? (
        <p className="text-xs text-slate-500">Loading RFQ documents…</p>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-slate-500">No technical evaluation or RFQ documents attached yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Paperclip className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => void viewer.view(attachment)}
                    className="break-words text-left font-medium text-[var(--portal-navy)] hover:underline"
                  >
                    {attachment.fileName}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {[
                      attachment.description && attachment.description !== attachment.fileName
                        ? attachment.description
                        : '',
                      attachment.attachedBy ? `By ${attachment.attachedBy}` : '',
                      attachment.uploadedAt ? formatDateTime(attachment.uploadedAt) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => void viewer.view(attachment)}>
                  <Eye className="h-3.5 w-3.5" />
                  View
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={downloading === attachment.id}
                  onClick={() => void download(attachment)}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading === attachment.id ? 'Downloading…' : 'Download'}
                </Button>
                {canUpload ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disabled}
                      onClick={() => {
                        setReplaceTarget(attachment)
                        replaceInputRef.current?.click()
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-teal-700" />
                      Replace
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      disabled={disabled}
                      onClick={() => void handleDelete(attachment)}
                      aria-label={`Delete ${attachment.fileName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {attachmentHistory.length > 0 ? (
        <div className="rounded border border-slate-200 bg-slate-50/80 text-xs">
          <button
            type="button"
            onClick={() => setHistoryOpen((open) => !open)}
            className="flex w-full items-center justify-between px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100/70"
            aria-expanded={historyOpen}
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-slate-500" />
              RFQ Attachment Audit Trail ({attachmentHistory.length})
            </span>
            {historyOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
          {historyOpen ? (
            <ul className="divide-y divide-slate-200 border-t border-slate-200 px-2.5 py-1">
              {attachmentHistory.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span className="text-slate-700">
                    <strong className="font-semibold text-slate-900">{entry.action}</strong>{' '}
                    {entry.replacedFileName ? (
                      <>
                        <span className="line-through text-slate-400">{entry.replacedFileName}</span> →{' '}
                      </>
                    ) : null}
                    <span className="font-medium">{entry.fileName}</span>
                    {entry.actorName ? ` · By ${entry.actorName}` : ''}
                  </span>
                  <span className="text-[11px] text-slate-500">{formatDateTime(entry.timestamp)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
