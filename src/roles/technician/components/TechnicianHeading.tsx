import { type ReactNode } from 'react'
import { PageHeadingBase } from '@/shared/components/PageHeadingBase'

export function TechnicianHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <PageHeadingBase wrapperClassName="technician-heading" title={title} description={description} action={action} />
}
