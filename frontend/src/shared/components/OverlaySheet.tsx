import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { CopyIdButton } from './CopyIdButton'
import { useDialogFocus } from './uiHelpers'

export type OverlaySheetProps = {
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
  confirmOverlay?: ReactNode
  headerLeftAction?: ReactNode
  dismissOnBackdrop?: boolean
  wide?: boolean
}

export function OverlaySheet({
  title,
  subtitle,
  headerBadge,
  idCopyValue,
  idCopyLabel,
  onCopyToast,
  close,
  onRequestClose,
  footer,
  confirmOverlay,
  headerLeftAction,
  children,
  dismissOnBackdrop = false,
  wide = false,
}: OverlaySheetProps) {
  const titleId = useId()
  const sheetRef = useRef<HTMLDivElement>(null)
  const handleClose = onRequestClose ?? close ?? (() => {})
  useDialogFocus(sheetRef, handleClose)

  const dragStartY = useRef<number | null>(null)
  const dragDeltaY = useRef(0)

  const onDragStart = (clientY: number) => {
    if (!dismissOnBackdrop) return
    dragStartY.current = clientY
    dragDeltaY.current = 0
    if (sheetRef.current) sheetRef.current.style.transition = 'none'
  }
  const onDragMove = (clientY: number) => {
    if (dragStartY.current === null || !sheetRef.current) return
    dragDeltaY.current = Math.max(0, clientY - dragStartY.current)
    sheetRef.current.style.transform = `translateY(${dragDeltaY.current}px)`
  }
  const onDragEnd = () => {
    if (dragStartY.current === null || !sheetRef.current) return
    const el = sheetRef.current
    el.style.transition = 'transform 180ms ease'
    if (dragDeltaY.current > 85) {
      el.style.transform = 'translateY(0)'
      handleClose()
    } else {
      el.style.transform = 'translateY(0)'
    }
    dragStartY.current = null
    dragDeltaY.current = 0
  }

  return createPortal(
    <div
      className="apcycle-app fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1.5px] flex items-end sm:items-stretch sm:justify-end ap-fade-in"
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) handleClose()
      }}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        aria-labelledby={titleId}
        role="dialog"
        aria-modal="true"
        className={`relative w-full ${wide ? 'sm:max-w-[540px]' : 'sm:max-w-[460px]'} max-h-[90vh] sm:max-h-full sm:h-full bg-white rounded-t-xl sm:rounded-none shadow-2xl border-t sm:border-t-0 sm:border-l border-slate-200/90 overflow-hidden ap-sheet-or-drawer flex flex-col text-sm text-[#0F172A]`}
        onClick={(e) => e.stopPropagation()}
      >
        {dismissOnBackdrop && <div
          className="flex sm:hidden pt-2.5 pb-1 justify-center shrink-0 bg-white touch-none cursor-grab select-none"
          onTouchStart={(e) => e.touches[0] && onDragStart(e.touches[0].clientY)}
          onTouchMove={(e) => e.touches[0] && onDragMove(e.touches[0].clientY)}
          onTouchEnd={onDragEnd}
          onMouseDown={(e) => {
            onDragStart(e.clientY)
            const mm = (ev: MouseEvent) => onDragMove(ev.clientY)
            const mu = () => {
              onDragEnd()
              window.removeEventListener('mousemove', mm)
              window.removeEventListener('mouseup', mu)
            }
            window.addEventListener('mousemove', mm)
            window.addEventListener('mouseup', mu)
          }}
        >
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>}

        <div className="px-5 py-3.5 border-b border-slate-200/90 flex items-start justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {headerLeftAction}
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
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg border border-slate-200/90 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 shrink-0 transition-colors"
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

        {confirmOverlay}
      </div>
    </div>,
    document.body,
  )
}
