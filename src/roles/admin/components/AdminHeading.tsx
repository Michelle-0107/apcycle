import { type ReactNode } from 'react'
import { PageHeadingBase } from '@/shared/components/PageHeadingBase'

export function AdminHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <PageHeadingBase wrapperClassName="admin-heading" title={title} description={description} action={action} />
}
