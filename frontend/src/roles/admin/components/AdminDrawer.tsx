import { useDialogFocus } from '@/shared/components/uiHelpers'
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function AdminDrawer({
  open,
  dismissOnBackdrop = false,
  onClose,
  title,
  subtitle,
  badge,
  children,
  footer,
  width = 'max-w-[480px]',
}: {
  open: boolean
  dismissOnBackdrop?: boolean
  onClose: () => void
  title: string
  subtitle?: string
  badge?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref, onClose, open)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#0F172A]/45 ap-fade-in"
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={`w-full ${width} max-h-[90vh] sm:max-h-full sm:h-full bg-white rounded-t-2xl sm:rounded-none sm:border-l border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden ap-sheet-or-drawer`}
      >
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] sm:text-[19px] font-bold text-[#0F172A] tracking-[-0.01em] leading-snug">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && (
              <p className="text-[12.5px] sm:text-[13px] text-[#64748B] mt-0.5 tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-9 h-9 rounded-[8px] border border-[#E2E8F0] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto nice-scroll px-5 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
          {children}
        </div>
        {footer && (
          <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-white border-t border-[#E2E8F0] flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
