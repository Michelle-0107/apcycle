import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  FileDown,
  Gift,
  Layers,
  PackageCheck,
  Recycle,
  Users,
  Wrench,
  Weight,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { StatCard } from '../../../shared/components/StatCard'
import { monthlyData, categoryData, outcomeData, boothData, CHART_COLORS } from '../data'
import { AdminHeading } from '../components/AdminHeading'
import { ChartCard } from '../components/ChartCard'

export function AdminDashboard({ notify }: { notify: (message: string) => void }) {
  const [range, setRange] = useState('This year')
  const kpis = [
    ['1,284', 'Total Items', '+12.4%', PackageCheck, 'green'], ['642 kg', 'Total Weight', '+8.2%', Weight, 'teal'],
    ['28%', 'Reuse Rate', '+3.1%', CheckCircle2, 'blue'], ['61%', 'Repair Success', '+5.6%', Wrench, 'amber'],
    ['58%', 'Recycling Rate', '+2.8%', Recycle, 'teal'], ['436', 'Active Users', '+9.4%', Users, 'green'],
  ] as const
  return <>
    <AdminHeading title="Analytics Dashboard" description="How APCycle is doing across campus this period." action={<div className="admin-heading-actions"><select value={range} onChange={(e) => setRange(e.target.value)}><option>This month</option><option>Last 3 months</option><option>This year</option><option>Custom</option></select><Button variant="secondary" icon={<FileDown />} onClick={() => notify('Dashboard export prepared')}>Export</Button></div>} />
    <div className="admin-kpis">{kpis.map(([value, label, trend, Icon, tone]) => <StatCard key={label} icon={<Icon />} value={value} label={label} trend={`↑ ${trend} vs previous period`} tone={tone} />)}</div>
    <div className="admin-charts-grid">
      <ChartCard title="Items by category" subtitle="Total quantity collected"><ResponsiveContainer width="100%" height="100%"><BarChart data={categoryData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--primary)" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Recovery outcomes" subtitle="Percentage of assessed items"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3}>{outcomeData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} />)}</Pie><Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Monthly recovery trend" subtitle="Collected, recycled, and reused items" className="wide"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Line type="monotone" dataKey="collected" stroke="var(--info)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="recycled" stroke="var(--accent)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="reused" stroke="var(--primary)" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Top collection booths" subtitle="Items received this year"><ResponsiveContainer width="100%" height="100%"><BarChart data={boothData} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" /><XAxis type="number" tick={{ fontSize: 12 }} axisLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={65} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--accent)" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></ChartCard>
    </div>
    <div className="admin-bottom-grid">
      <Card className="activity-feed"><div className="admin-card-head"><div><h3>Recent activity</h3><p>Latest updates across the system</p></div><Button size="sm" variant="ghost">View all</Button></div>{[
        ['Batch RB-2026-011 scheduled for pickup', 'Admin Sarah · 8 min ago', Layers],
        ['Technician Lim assessed APC-2026-00125', 'Classified Repairable · 21 min ago', Wrench],
        ['4 items registered at Booth A', 'Collector Ahmad · 34 min ago', PackageCheck],
        ['Reward redemption approved', 'Michelle Lee · 1 hour ago', Gift],
      ].map(([title, detail, icon]) => { const Icon = icon as typeof Bell; return <div key={String(title)}><span><Icon /></span><p><strong>{String(title)}</strong><small>{String(detail)}</small></p></div> })}</Card>
      <Card className="awaiting-table"><div className="admin-card-head"><div><h3>Items awaiting action</h3><p>These need someone to take a look</p></div><StatusBadge>12 Open</StatusBadge></div>{[['Awaiting assessment', '12', 'Oldest: 18h'], ['Overdue repairs', '3', 'Oldest: 9d'], ['Unassigned recyclables', '8', '14.2 kg'], ['Pending redemptions', '6', '2 high priority']].map(([label, count, detail]) => <div key={label}><span><strong>{label}</strong><small>{detail}</small></span><b>{count}</b><ChevronRight /></div>)}</Card>
    </div>
  </>
}
