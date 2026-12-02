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
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { StatCard } from '@/shared/components/StatCard'
import { monthlyData, categoryData, outcomeData, boothData, CHART_COLORS } from '../data'
import { PageHeading } from '@/shared/components/PageHeading'
import { ChartCard } from '../components/ChartCard'

export function AdminDashboard({ notify }: { notify: (message: string) => void }) {
  const [range, setRange] = useState('This year')
  const kpis = [
    ['1,284', 'Total Items', '+12.4%', PackageCheck, 'green'], ['642 kg', 'Total Weight', '+8.2%', Weight, 'teal'],
    ['28%', 'Reuse Rate', '+3.1%', CheckCircle2, 'blue'], ['61%', 'Repair Success', '+5.6%', Wrench, 'amber'],
    ['58%', 'Recycling Rate', '+2.8%', Recycle, 'teal'], ['436', 'Active Users', '+9.4%', Users, 'green'],
  ] as const
  const cardHeadCls =
    'admin-card-head min-h-[61px] py-[14px] px-[17px] flex items-center justify-between gap-3 border-b border-[var(--border)] [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0 [&_.icon-button_svg]:w-4'
  return <>
    <PageHeading
      variant="admin"
      title="Analytics Dashboard"
      description="How APCycle is doing across campus this period."
      action={
        <div className="admin-heading-actions flex gap-2 max-[760px]:w-full max-[760px]:[&_.button]:flex-1">
          <select
            className="h-[40px] min-w-[145px] px-[11px] border border-[var(--border)] rounded-[8px] text-[var(--text)] bg-[#fff] text-[14px] max-[760px]:flex-1"
            value={range}
            onChange={(e) => setRange(e.target.value)}
          >
            <option>This month</option>
            <option>Last 3 months</option>
            <option>This year</option>
            <option>Custom</option>
          </select>
          <Button variant="secondary" icon={<FileDown />} onClick={() => notify('Dashboard export prepared')}>Export</Button>
        </div>
      }
    />
    <div className="admin-kpis grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 mb-4 max-[1250px]:grid-cols-3 max-[767px]:grid-cols-2 max-[767px]:gap-[10px] max-[767px]:[&_.stat-card]:p-3 max-[767px]:[&_.stat-card_strong]:text-[18px] [&_.stat-card]:p-[14px] [&_.stat-card]:items-start [&_.stat-card]:flex-col [&_.stat-card]:gap-[9px] max-[1250px]:[&_.stat-card]:flex-row max-[1250px]:[&_.stat-card]:items-center max-[760px]:[&_.stat-card]:items-start max-[760px]:[&_.stat-card]:flex-col max-[520px]:[&_.stat-card]:flex-row max-[520px]:[&_.stat-card]:items-center [&_.stat-icon]:w-[37px] [&_.stat-icon]:h-[37px]">
      {kpis.map(([value, label, trend, Icon, tone]) => <StatCard key={label} icon={<Icon />} value={value} label={label} trend={`↑ ${trend} vs previous period`} tone={tone} />)}
    </div>
    <div className="admin-charts-grid grid grid-cols-[1.1fr_0.8fr_0.9fr] gap-[15px] max-[1250px]:grid-cols-2 max-[760px]:grid-cols-1">
      <ChartCard title="Items by category" subtitle="Total quantity collected"><ResponsiveContainer width="100%" height="100%"><BarChart data={categoryData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--primary)" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Recovery outcomes" subtitle="Percentage of assessed items"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3}>{outcomeData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} />)}</Pie><Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Monthly recovery trend" subtitle="Collected, recycled, and reused items" className="col-span-2 max-[1250px]:col-span-1"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Line type="monotone" dataKey="collected" stroke="var(--info)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="recycled" stroke="var(--accent)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="reused" stroke="var(--primary)" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Top collection booths" subtitle="Items received this year"><ResponsiveContainer width="100%" height="100%"><BarChart data={boothData} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" /><XAxis type="number" tick={{ fontSize: 12 }} axisLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={65} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--accent)" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></ChartCard>
    </div>
    <div className="admin-bottom-grid grid grid-cols-[1.25fr_0.75fr] gap-[15px] mt-[15px] max-[760px]:grid-cols-1">
      <Card className="activity-feed overflow-hidden">
        <div className={cardHeadCls}><div><h3>Recent activity</h3><p>Latest updates across the system</p></div><Button size="sm" variant="ghost">View all</Button></div>
        {[
          ['Batch RB-2026-011 scheduled for pickup', 'Admin Sarah · 8 min ago', Layers],
          ['Technician Lim assessed APC-2026-00125', 'Classified Repairable · 21 min ago', Wrench],
          ['4 items registered at Booth A', 'Collector Ahmad · 34 min ago', PackageCheck],
          ['Reward redemption approved', 'Michelle Lee · 1 hour ago', Gift],
        ].map(([title, detail, icon]) => {
          const Icon = icon as typeof Bell
          return (
            <div key={String(title)} className="min-h-[60px] py-[10px] px-4 flex items-center gap-[10px] border-b border-[var(--border)]">
              <span className="grid place-items-center text-[var(--primary)] bg-[var(--primary-light)] rounded-[8px] [&_svg]:w-4"><Icon /></span>
              <p className="flex flex-col gap-1 m-0">
                <strong className="text-[13px]">{String(title)}</strong>
                <small className="text-[var(--muted)] text-[13px]">{String(detail)}</small>
              </p>
            </div>
          )
        })}
      </Card>
      <Card className="awaiting-table overflow-hidden">
        <div className={cardHeadCls}><div><h3>Items awaiting action</h3><p>These need someone to take a look</p></div><StatusBadge>12 Open</StatusBadge></div>
        {[['Awaiting assessment', '12', 'Oldest: 18h'], ['Overdue repairs', '3', 'Oldest: 9d'], ['Unassigned recyclables', '8', '14.2 kg'], ['Pending redemptions', '6', '2 high priority']].map(([label, count, detail]) => (
          <div key={label} className="min-h-[60px] py-[10px] px-[17px] flex items-center gap-3 border-b border-[var(--border)]">
            <span className="flex-1 flex flex-col gap-1">
              <strong className="text-[13px]">{label}</strong>
              <small className="text-[var(--muted)] text-[13px]">{detail}</small>
            </span>
            <b className="min-w-[30px] text-[var(--primary)] text-[15px]">{count}</b>
            <ChevronRight className="w-[15px] text-[var(--muted)]" />
          </div>
        ))}
      </Card>
    </div>
  </>
}
