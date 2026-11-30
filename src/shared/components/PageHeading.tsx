import { type ReactNode } from 'react'
import { PageHeadingBase } from './PageHeadingBase'

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <PageHeadingBase wrapperClassName="page-heading" title={title} description={description} action={action} />
}
