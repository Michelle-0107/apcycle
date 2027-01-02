import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { LucideIcon } from 'lucide-react'
import { useDialogFocus } from './uiHelpers'

export type ConfirmTone = 'primary' | 'emerald' | 'amber' | 'danger'

export function ConfirmDialog({
  title,
  detail,
  description,
  tone = 'primary',
  icon: Icon,
  children,
  cancelLabel = 'Cancel',
  confirmLabel,
  confirmDisabled = false,
  close,
  confirm,
  onCancel,
  onConfirm,
  dismissOnBackdrop = false,
  wide = false,
  maxWidthCls,
}: {
  title: string
  detail?: string
  description?: string
  tone?: ConfirmTone
  icon?: LucideIcon
  children?: ReactNode
  cancelLabel?: string
  confirmLabel?: string
  confirmDisabled?: boolean
  close?: () => void
  confirm?: () => void
  onCancel?: () => void
  onConfirm?: () => void
  dismissOnBackdrop?: boolean
  wide?: boolean
  maxWidthCls?: string
}) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const handleCancel = onCancel ?? close ?? (() => {})
  const handleConfirm = onConfirm ?? confirm ?? (() => {})
  const bodyText = description ?? detail
  const actionText = confirmLabel ?? (title.length <= 24 ? title : 'Confirm')
  useDialogFocus(dialogRef, handleCancel)

  const toneIcon = {
    primary: 'bg-blue-50 border-blue-200 text-[#1D4ED8]',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    amber: 'bg-amber-50 border-amber-200 text-amber-700',
    danger: 'bg-red-50 border-red-200 text-[#B91C1C]',
  }[tone]

  const toneBtn = {
    primary: 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
    emerald: 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
    amber: 'bg-amber-600 hover:bg-amber-700 text-white',
    danger: 'bg-[#B91C1C] hover:bg-red-800 text-white',
  }[tone]

  const desktopWidth = maxWidthCls || (wide ? 'lg:max-w-[660px]' : 'lg:max-w-[480px]')

  return createPortal(
    <div
      className="apcycle-app fixed inset-0 z-[65] bg-slate-900/45 flex items-end lg:items-center justify-center p-0 lg:p-4 ap-fade-in"
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) handleCancel()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        aria-labelledby={titleId}
        role="alertdialog"
        aria-modal="true"
        className={`w-full ${desktopWidth} max-h-[92dvh] flex flex-col bg-white rounded-t-xl lg:rounded-xl border border-slate-200/90 shadow-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:p-5 gap-4 ap-pop-in overflow-hidden text-sm text-[#0F172A]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-h-0 overflow-y-auto overscroll-contain ap-scroll space-y-4">
          <div className="flex items-start gap-3">
            {Icon && (
              <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${toneIcon}`}>
                <Icon className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 id={titleId} className="text-[15.5px] font-bold text-[#0F172A]">
                {title}
              </h3>
              {bodyText && (
                <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">{bodyText}</p>
              )}
            </div>
          </div>
          {children}
        </div>
        <div className="flex flex-col-reverse sm:grid sm:grid-cols-[auto_minmax(0,1fr)] gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={handleConfirm}
            className={`min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg text-[13px] font-semibold transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed ${toneBtn}`}
          >
            {actionText}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
