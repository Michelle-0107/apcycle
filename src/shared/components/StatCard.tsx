import { type ReactNode } from 'react'
import { Card } from './Card'

export function StatCard({ icon, value, label, trend, tone }: { icon: ReactNode; value: string; label: string; trend: string; tone: string }) {
  return (
    <Card className="stat-card min-w-0 p-[17px] flex gap-[13px] items-center max-[767px]:p-[13px] max-[767px]:gap-[9px] max-[460px]:items-start max-[460px]:flex-col">
      <div className={`stat-icon stat-icon--${tone} w-[43px] h-[43px] rounded-[var(--r-control)] grid place-items-center flex-none text-[var(--board)] bg-[var(--lichen)] [&_svg]:w-5 max-[767px]:w-9 max-[767px]:h-9`}>{icon}</div>
      <div className="flex flex-col gap-[2px]">
        <strong className="text-[24px] tracking-[-0.02em] text-[var(--solder)] leading-[1.15] tabular-nums max-[767px]:text-[20px]">{value}</strong>
        <span className="text-[14px] text-[var(--muted)]">{label}</span>
        <small className="text-[13px] text-[var(--board)] font-semibold">{trend}</small>
      </div>
    </Card>
  )
}
