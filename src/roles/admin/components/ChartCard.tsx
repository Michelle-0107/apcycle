import { type ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Card } from '../../../shared/components/Card'

export function ChartCard({ title, subtitle, children, className = '' }: { title: string; subtitle: string; children: ReactNode; className?: string }) {
  return <Card className={`admin-chart ${className}`}><div className="admin-card-head"><div><h3>{title}</h3><p>{subtitle}</p></div><button className="icon-button"><Download /></button></div><div className="chart-body">{children}</div></Card>
}
