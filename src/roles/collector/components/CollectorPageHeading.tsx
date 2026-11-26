import { type ReactNode } from 'react'

export function CollectorPageHeading({ title, description, right }: { title: string; description: string; right?: ReactNode }) {
  return <div className="collector-page-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{right}</div>
}
