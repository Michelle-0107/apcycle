import { type ReactNode } from 'react'
import {
  X,
} from 'lucide-react'

import { useDocumentScrollLock } from './uiHelpers'

export function Modal({
  open,
  title,
  children,
  onClose,
  actions,
  className = '',
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  actions?: ReactNode
  className?: string
}) {
  useDocumentScrollLock(open)
  if (!open) return null
  return (
    <div className="modal-backdrop fixed inset-0 bg-[rgba(17,24,39,0.5)] grid place-items-center z-[100] p-5" role="presentation" onMouseDown={onClose}>
      <div className={`modal w-[min(450px,100%)] has-[.admin-guide-content]:w-[min(720px,100%)] has-[.admin-settings-content]:w-[min(680px,100%)] max-h-[calc(100dvh-40px)] overflow-y-auto bg-[#fff] rounded-[var(--r-panel)] shadow-[var(--shadow-lg)] animate-[modal-in_.2s_ease] ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head min-h-[61px] flex justify-between items-center border-b border-[var(--border)]">
          <h2 id="modal-title" className="text-[17px] m-0">{title}</h2>
          <button className="icon-button w-10 h-10 grid place-items-center rounded-[var(--r-control)]" onClick={onClose} aria-label="Close"><X size={19} /></button>
        </div>
        <div className="py-5 px-[22px]">{children}</div>
        {actions && <div className="modal-actions bg-[#F8FAFC] border-t border-[var(--border)] rounded-b-[14px] flex justify-end">{actions}</div>}
      </div>
    </div>
  )
}
