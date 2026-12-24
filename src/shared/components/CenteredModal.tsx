import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { CopyIdButton } from './CopyIdButton'
import { useDialogFocus } from './uiHelpers'

export type DialogProps = {
  title: string
  children: ReactNode
  close?: () => void
  onRequestClose?: () => void
  subtitle?: string
  headerBadge?: ReactNode
  idCopyValue?: string
  idCopyLabel?: string
  onCopyToast?: (msg: string, tone?: 'info' | 'error') => void
  footer?: ReactNode
  dismissOnBackdrop?: boolean
  maxWidthCls?: string
  maxHeightCls?: string
  ariaLabel?: string
  sheet?: boolean
  alert?: boolean
}

export function CenteredModal({
  title,
  children,
  close,
  onRequestClose,
  subtitle,
  headerBadge,
  idCopyValue,
  idCopyLabel,
  onCopyToast,
  footer,
  dismissOnBackdrop = true,
  maxWidthCls = 'sm:max-w-[480px]',
  maxHeightCls = 'max-h-[85vh]',
  ariaLabel,
  alert,
}: DialogProps) {
  const titleId = useId()
  const modalRef = useRef<HTMLDivElement>(null)
  const handleClose = onRequestClose ?? close ?? (() => {})
  useDialogFocus(modalRef, handleClose)

  return createPortal(
    <div
      className="apcycle-app fixed inset-0 z-[60] bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 ap-fade-in"
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) handleClose()
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={ariaLabel || (!title ? 'Dialog' : undefined)}
        className={`relative w-full ${maxWidthCls} ${maxHeightCls} bg-white rounded-t-xl sm:rounded-xl border border-slate-200/90 shadow-2xl overflow-hidden flex flex-col ap-pop-in text-sm text-[#0F172A]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200/90 flex items-start justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2
                id={titleId}
                className="text-[16px] font-bold text-[#0F172A] tracking-tight tabular-nums"
              >
                {title}
              </h2>
              {idCopyValue && (
                <CopyIdButton
                  value={idCopyValue}
                  label={idCopyLabel}
                  onCopied={onCopyToast}
                />
              )}
              {headerBadge}
            </div>
            {subtitle && (
              <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg border border-slate-200/90 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto ap-scroll ap-sheet-body bg-white p-5 space-y-4">
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3.5 bg-white border-t border-slate-200/90 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
