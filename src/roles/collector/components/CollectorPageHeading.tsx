import { type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

export function CollectorPageHeading({ title, description, right, onBack, backLabel = 'Back to Live Queue' }: { title: string; description: string; right?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <div className="collector-page-heading page-heading--bare" data-description={description}>
    <div>
      {onBack && <button className="page-back-link" onClick={onBack}><ChevronLeft size={16} /> {backLabel}</button>}
      <h2>{title}</h2>
    </div>{right}
  </div>
}
