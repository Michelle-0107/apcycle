import { type ReactNode } from 'react'

export function TechnicianHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="technician-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{action}</div>
}
