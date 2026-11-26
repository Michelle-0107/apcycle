import { Area, AreaChart, CartesianGrid, Cell, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Download, FileDown, Leaf, Recycle, TreePine } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { ProgressBar } from '../../../shared/components/ProgressBar'
import { monthlyData, categoryData, outcomeData, CHART_COLORS } from '../data'
import { AdminHeading } from '../components/AdminHeading'
import { ChartCard } from '../components/ChartCard'

export function EnvironmentalImpact() {
  const breakdown = categoryData.map((item, index) => ({ category: item.name, items: item.value, weight: [64, 218, 91, 52, 98, 119][index], co2: [168, 382, 74, 39, 86, 142][index] }))
  return <>
    <AdminHeading title="Environmental Impact" description="The real difference campus recycling is making." action={<Button variant="secondary" icon={<FileDown />}>Download impact report</Button>} />
    <div className="impact-hero-grid">
      <Card className="impact-hero primary"><span><Leaf /></span><p>CO₂ emissions avoided</p><h2>891 kg</h2><small>↑ 14.2% from last year</small></Card>
      <Card className="impact-hero"><span><Recycle /></span><p>Diverted from landfill</p><h2>642 kg</h2><small>Across 1,284 items</small></Card>
      <Card className="impact-hero"><span><AlertTriangle /></span><p>Hazardous batteries handled</p><h2>186</h2><small>Safely isolated and processed</small></Card>
      <Card className="tree-equivalent"><div><span><TreePine /></span><span><TreePine /></span><span><TreePine /></span></div><p>Equivalent climate impact</p><h2>41 trees</h2><small>Planted and grown for one year</small></Card>
    </div>
    <div className="impact-charts">
      <ChartCard title="Monthly impact trend" subtitle="Weight diverted and CO₂ saved in kilograms"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlyData}><defs><linearGradient id="impactFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} /><stop offset="95%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Area type="monotone" dataKey="weight" stroke="var(--primary)" fill="url(#impactFill)" /><Line type="monotone" dataKey="recycled" stroke="var(--accent)" /></AreaChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Outcomes by impact" subtitle="Distribution of recovery paths"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" innerRadius={52} outerRadius={78}>{outcomeData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} />)}</Pie><Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></ChartCard>
    </div>
    <Card className="impact-breakdown"><div className="admin-card-head"><div><h3>Impact by category</h3><p>Collection volume and estimated emissions avoided</p></div></div><div className="table-wrap"><table><thead><tr><th>Category</th><th>Items</th><th>Total weight</th><th>CO₂ saved</th><th>Share of impact</th></tr></thead><tbody>{breakdown.map((row) => <tr key={row.category}><td><strong>{row.category}</strong></td><td>{row.items}</td><td>{row.weight} kg</td><td>{row.co2} kg</td><td><div className="impact-share"><ProgressBar value={Math.round(row.co2 / 4)} /><span>{Math.round(row.co2 / 8.91)}%</span></div></td></tr>)}</tbody></table></div></Card>
  </>
}
