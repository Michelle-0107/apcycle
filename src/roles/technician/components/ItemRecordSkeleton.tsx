import { Card } from '../../../shared/components/Card'

export function ItemRecordSkeleton() {
  return <div className="record-skeleton"><div className="skeleton back" /><div className="skeleton title" /><div className="assessment-layout"><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line short" /><div className="skeleton block low" /></Card><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line" /><div className="skeleton block low" /></Card></div></div>
}
