import { type ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Card } from '@/shared/components/Card'

export function ChartCard({ title, subtitle, children, className = '' }: { title: string; subtitle: string; children: ReactNode; className?: string }) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className="admin-card-head min-h-[61px] py-[14px] px-[17px] flex items-center justify-between gap-3 border-b border-[var(--border)] [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0 [&_.icon-button_svg]:w-4">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <button className="icon-button"><Download /></button>
      </div>
      <div className="chart-body max-[760px]:h-[235px]">{children}</div>
    </Card>
  )
}
