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
          <button className="page-back-link" onClick={onBack}>
            <ChevronLeft size={16} /> {backLabel}
          </button>
        )}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  )
}
