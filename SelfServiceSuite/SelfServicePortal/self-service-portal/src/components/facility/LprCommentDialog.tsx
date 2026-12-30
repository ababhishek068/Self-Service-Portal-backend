import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MessageSquareText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

/** BC keeps the Local Purchase comment as Text[250] in the LPR Approval Log. */
export const LPR_COMMENT_MAX = 250

/**
 * The comment box BC opens before a Local Purchase approve, send back or reject; the comment goes
 * to the Approval History (and to Rejection Reason / Send Back Comment).
 *
 * `required` (send back, reject, technical recommendation, changed winner): the button stays
 * disabled until there is text. Set `hideComment` when a step needs only the `extra` controls
 * (for example, PO payment mode selection on FAD approval) without prompting for a comment.
 */
export function LprCommentDialog({
  open,
  title,
  documentNo,
  label,
  required = true,
  hideComment = false,
  value,
  busy,
  danger,
  onChange,
  onConfirm,
  onCancel,
  extra,
  allowAttachment = false,
  attachmentFile,
  onAttachmentChange,
}: {
  open: boolean
  title: string
  documentNo: string
  label: string
  /** Defaults to true: only non-comment actions pass false. */
  required?: boolean
  /** Hides the comment box so the dialog renders only `extra` options and confirmation buttons. */
  hideComment?: boolean
  value: string
  busy: boolean
  danger: boolean
  onChange: (value: string) => void
  onConfirm: () => void
  onCancel: () => void
  extra?: ReactNode
  /** Optional technical evaluation / supporting document upload alongside comment (SUBMIT_TECHNICAL_REVIEW). */
  allowAttachment?: boolean
  attachmentFile?: File | null
  onAttachmentChange?: (file: File | null) => void
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (open && !hideComment) fieldRef.current?.focus()
  }, [open, hideComment])
  if (!open) return null
  const ready = hideComment || !required || value.trim().length > 0

  // On the page body, so it is centred on the screen whatever section opens it.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050610]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lpr-comment-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) onCancel()
      }}
    >
      <div className="w-full max-w-lg rounded-lg bg-white p-5 shadow-xl">
        <div className="flex gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50">
            <MessageSquareText className="h-5 w-5 text-teal-700" />
          </div>
          <div className="min-w-0">
            <h2 id="lpr-comment-title" className="text-lg font-semibold text-slate-950">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">{documentNo}</p>
          </div>
        </div>
        {extra ? <div className="mt-4">{extra}</div> : null}
        {!hideComment ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="lpr-comment-text">
              {label}
              {required ? <span className="ml-1 text-red-600">*</span> : null}
            </Label>
            <Textarea
              ref={fieldRef}
              id="lpr-comment-text"
              placeholder={required ? 'Enter your comment or reason here…' : 'Optional comment…'}
              value={value}
              maxLength={LPR_COMMENT_MAX}
              rows={4}
              disabled={busy}
              onChange={(event) => onChange(event.target.value)}
            />
            <p className="flex justify-between gap-2 text-xs text-slate-500">
              <span className={required && !value.trim() ? 'font-medium text-amber-700' : undefined}>
                {required
                  ? 'Required. Enter a comment/reason above before confirming (recorded in Approval History).'
                  : 'You can approve without a comment, or add a note recorded with your name in the Approval History.'}
              </span>
              <span className="tabular-nums">
                {value.length}/{LPR_COMMENT_MAX}
              </span>
            </p>
          </div>
        ) : null}
        {allowAttachment && onAttachmentChange ? (
          <div className="mt-4 space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-3">
            <Label htmlFor="lpr-comment-attachment">Attach Technical Evaluation Document (optional)</Label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="lpr-comment-attachment"
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                disabled={busy}
                onChange={(event) => onAttachmentChange(event.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-md file:border file:border-teal-600 file:bg-teal-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-teal-800 hover:file:bg-teal-100"
              />
              {attachmentFile ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAttachmentChange(null)}
                  className="text-xs font-medium text-red-700 hover:underline"
                >
                  Remove {attachmentFile.name}
                </button>
              ) : null}
            </div>
            <p className="text-[11px] text-slate-500">
              PDF, DOC, DOCX, JPG, or PNG up to 10 MB. Stored on the Local RFQ for Operations Manager and FAD review.
            </p>
          </div>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={danger ? 'destructive' : 'gradient'}
            onClick={onConfirm}
            disabled={!ready || busy}
          >
            {busy ? 'Working…' : title}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
