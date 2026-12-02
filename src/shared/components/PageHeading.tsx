import { type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

export type PageHeadingVariant = 'default' | 'admin' | 'collector' | 'technician'

const WRAPPER_CLASSES: Record<PageHeadingVariant, string> = {
  default: 'page-heading',
  admin: 'admin-heading',
  collector: 'collector-page-heading',
  technician: 'technician-heading',
}

export function PageHeading({
  title,
  description,
  action,
  onBack,
  backLabel = 'Back',
  variant = 'default',
}: {
  title: string
  description?: string
  action?: ReactNode
  onBack?: () => void
  backLabel?: string
  variant?: PageHeadingVariant
}) {
  return (
    <div className={`${WRAPPER_CLASSES[variant]} page-heading--bare`} data-description={description}>
      <div>
        {onBack && (
          <button className="inline-flex items-center gap-1 mt-0 mr-0 mb-2 -ml-1 p-1 border-0 bg-transparent text-[var(--muted)] text-[13px] font-semibold hover:text-[var(--primary)] [&_svg]:w-[15px] [&_svg]:h-[15px]" onClick={onBack}>
            <ChevronLeft size={16} /> {backLabel}
          </button>
        )}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  )
}
