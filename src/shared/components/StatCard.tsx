import { type ReactNode } from 'react'
import { Card } from './Card'

export function StatCard({ icon, value, label, trend, tone }: { icon: ReactNode; value: string; label: string; trend: string; tone: string }) {
  return <Card className="stat-card"><div className={`stat-icon stat-icon--${tone}`}>{icon}</div><div><strong>{value}</strong><span>{label}</span><small>{trend}</small></div></Card>
}
