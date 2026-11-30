import { type ReactNode } from 'react'
import { PageHeadingBase } from '@/shared/components/PageHeadingBase'

export function CollectorPageHeading({ title, description, right, onBack, backLabel = 'Back to Live Queue' }: { title: string; description: string; right?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <PageHeadingBase wrapperClassName="collector-page-heading" title={title} description={description} action={right} onBack={onBack} backLabel={backLabel} />
}
