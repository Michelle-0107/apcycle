import { type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

export function PageHeadingBase({ wrapperClassName, title, description, action, onBack, backLabel }: { wrapperClassName: string; title: string; description?: string; action?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <div className={`${wrapperClassName} page-heading--bare`} data-description={description}><div>{onBack && <button className="page-back-link" onClick={onBack}><ChevronLeft size={16} /> {backLabel}</button>}<h2>{title}</h2></div>{action}</div>
}
