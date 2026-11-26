import { type ReactNode } from 'react'

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{action}</div>
}
