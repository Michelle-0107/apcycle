import { type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

export type PageHeadingVariant = 'default' | 'admin' | 'collector' | 'technician'

const WRAPPER_CLASSES: Record<PageHeadingVariant, string> = {
  default:
    'page-heading flex flex-row flex-wrap items-center justify-between gap-3 mb-5 text-left min-[768px]:[&>div:first-child]:hidden min-[768px]:justify-end has-[.rewards-tabs]:flex has-[.rewards-tabs]:flex-row has-[.rewards-tabs]:flex-nowrap has-[.rewards-tabs]:items-center has-[.rewards-tabs]:justify-between has-[.rewards-tabs]:gap-2 has-[.rewards-tabs]:mb-5 max-[639px]:has-[.rewards-tabs]:mb-4 has-[.rewards-tabs]:[&>div:first-child]:min-w-0 has-[.rewards-tabs]:[&_h2]:whitespace-nowrap has-[.rewards-tabs]:[&_h2]:m-0',
  admin:
    'admin-heading flex flex-row flex-wrap items-center justify-between gap-5 mb-5 text-left min-[1051px]:[&>div:first-child]:hidden min-[1051px]:justify-end max-[760px]:items-stretch max-[760px]:flex-col [&_h2]:m-0 [&_h2]:text-[25px] [&_h2]:tracking-[-0.7px] max-[760px]:[&_h2]:text-[21px] [&_p]:m-0 [&_p]:text-[var(--muted)] [&_p]:text-[14px]',
  collector:
    'collector-page-heading flex flex-row flex-wrap items-center justify-between gap-3 mb-5 text-left min-[1021px]:[&>div:first-child]:hidden min-[1021px]:justify-end',
  technician:
    'technician-heading flex flex-row flex-wrap items-center justify-between gap-3 mb-5 text-left min-[901px]:[&>div:first-child]:hidden min-[901px]:justify-end',
}

const HIDE_NO_ACTION: Record<PageHeadingVariant, string> = {
  default: 'min-[768px]:hidden',
  admin: 'min-[1051px]:hidden',
  collector: 'min-[1021px]:hidden',
  technician: 'min-[901px]:hidden',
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
    <div className={`${WRAPPER_CLASSES[variant]} page-heading--bare ${!action ? HIDE_NO_ACTION[variant] : ''} [&_h2]:m-0 [&_h2]:text-[22px] [&_h2]:font-bold [&_h2]:text-[#0F172A] [&_h2]:tracking-[-0.02em]`} data-description={description}>
      <div className="mr-auto text-left">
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
