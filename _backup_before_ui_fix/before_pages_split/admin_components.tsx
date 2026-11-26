import { useAppState } from '../../state/AppContext'
import { formatDate } from '../../lib/format'
import { useState, type ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle,
  BarChart3,
  Award,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Download,
  Edit3,
  FileText,
  FileDown,
  FileSpreadsheet,
  Gift,
  Layers,
  Leaf,
  MapPin,
  Medal,
  PackageCheck,
  Plus,
  QrCode,
  Recycle,
  Search,
  ToggleRight,
  TreePine,
  Trophy,
  User,
  UserPlus,
  UserX,
  Users,
  Wrench,
  Weight,
  Upload,
  Trash2,
  X,
} from 'lucide-react'
import type { Role } from '../../types/index'
import { Button } from '../../shared/components/Button'
import { Field } from '../../shared/components/Field'
import { Card } from '../../shared/components/Card'
import { StatusBadge } from '../../shared/components/StatusBadge'
import { Avatar } from '../../shared/components/Avatar'
import { Modal } from '../../shared/components/Modal'
import { QRArt } from '../../shared/components/QRCode'
import { ProgressBar } from '../../shared/components/ProgressBar'
import { StatCard } from '../../shared/components/StatCard'
import { Tabs } from '../../shared/components/Tabs'

export type AdminPage = 'Dashboard' | 'Environmental Impact' | 'Users & Staff' | 'Booths' | 'Recycling Batches' | 'Rewards' | 'Reports'

export const monthlyData = [
  { month: 'Jan', collected: 72, recycled: 38, reused: 18, weight: 36 }, { month: 'Feb', collected: 81, recycled: 44, reused: 21, weight: 41 },
  { month: 'Mar', collected: 94, recycled: 51, reused: 25, weight: 47 }, { month: 'Apr', collected: 89, recycled: 48, reused: 24, weight: 45 },
  { month: 'May', collected: 105, recycled: 58, reused: 28, weight: 53 }, { month: 'Jun', collected: 112, recycled: 64, reused: 31, weight: 56 },
  { month: 'Jul', collected: 98, recycled: 57, reused: 26, weight: 49 }, { month: 'Aug', collected: 118, recycled: 69, reused: 33, weight: 59 },
  { month: 'Sep', collected: 126, recycled: 73, reused: 35, weight: 63 }, { month: 'Oct', collected: 132, recycled: 78, reused: 37, weight: 66 },
  { month: 'Nov', collected: 141, recycled: 83, reused: 40, weight: 71 }, { month: 'Dec', collected: 116, recycled: 72, reused: 32, weight: 58 },
]

export const categoryData = [{ name: 'Phones', value: 318 }, { name: 'Laptops', value: 246 }, { name: 'Batteries', value: 231 }, { name: 'Cables', value: 205 }, { name: 'Accessories', value: 167 }, { name: 'Tablets', value: 117 }]

export const outcomeData = [{ name: 'Reusable', value: 28 }, { name: 'Repaired', value: 13 }, { name: 'Recycled', value: 52 }, { name: 'Not Accepted', value: 7 }]

export const boothData = [{ name: 'Block E', value: 392 }, { name: 'Atrium', value: 318 }, { name: 'Library', value: 264 }, { name: 'Tech Centre', value: 190 }, { name: 'Residence', value: 120 }]

export const CHART_COLORS = ['#2563EB', '#0EA5E9', '#93C5FD', '#DC2626']

export function AdminHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="admin-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{action}</div>
}

export function ChartCard({ title, subtitle, children, className = '' }: { title: string; subtitle: string; children: ReactNode; className?: string }) {
  return <Card className={`admin-chart ${className}`}><div className="admin-card-head"><div><h3>{title}</h3><p>{subtitle}</p></div><button className="icon-button"><Download /></button></div><div className="chart-body">{children}</div></Card>
}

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

export const adminUsers = [
  { name: 'Michelle Lee', id: 'TP089491', email: 'michelle.lee@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,240', joined: '12 Mar 2025' },
  { name: 'Jason Wong', id: 'TP081205', email: 'jason.wong@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,590', joined: '02 Feb 2025' },
  { name: 'Ahmad Rahman', id: 'ST00582', email: 'ahmad.rahman@apu.edu.my', role: 'Collector', status: 'Active', points: '—', joined: '18 Jan 2025' },
  { name: 'Lim Wei Jian', id: 'ST00314', email: 'lim.wj@apu.edu.my', role: 'Technician', status: 'Active', points: '—', joined: '10 Jan 2025' },
  { name: 'Sarah Tan', id: 'ST00102', email: 'sarah.tan@apu.edu.my', role: 'Admin', status: 'Inactive', points: '—', joined: '05 Jan 2025' },
]

export function AccountModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: typeof adminUsers[number] | null; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit account' : 'Create account'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Account updated' : 'Account created'); onClose() }}>{edit ? 'Save changes' : 'Create account'}</Button></>}>
    <div className="admin-modal-form"><Field label="Full name" defaultValue={edit?.name || ''} placeholder="Enter full name" /><Field label="APU ID" defaultValue={edit?.id || ''} placeholder="e.g. TP089491" /><div className="full"><Field label="APU email" type="email" defaultValue={edit?.email || ''} placeholder="name@apu.edu.my" /></div><label><span>Role</span><select defaultValue={edit?.role || 'Student'}><option>Student</option><option>Staff</option><option>Collector</option><option>Technician</option><option>Admin</option></select></label><label><span>Status</span><select defaultValue={edit?.status || 'Active'}><option>Active</option><option>Inactive</option></select></label></div>
  </Modal>
}

export function UsersStaff({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Campus Users')
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState<typeof adminUsers[number] | null>(null)
  const [deactivate, setDeactivate] = useState<typeof adminUsers[number] | null>(null)
  const [search, setSearch] = useState('')
  const filtered = adminUsers.filter((user) => (tab === 'Campus Users' ? ['Student', 'Staff'].includes(user.role) : ['Collector', 'Technician', 'Admin'].includes(user.role)) && `${user.name} ${user.id}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <AdminHeading title="Users & Staff" description="Manage campus accounts and operational access." action={<Button icon={<UserPlus />} onClick={() => { setEdit(null); setModal(true) }}>Create account</Button>} />
    <Card className="admin-data-card"><div className="admin-data-toolbar"><Tabs tabs={['Campus Users', 'Staff']} active={tab} onChange={setTab} /><label className="search-box"><Search /><input placeholder="Search name or APU ID..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select><option>All roles</option><option>Student</option><option>Collector</option><option>Technician</option></select><select><option>All statuses</option><option>Active</option><option>Inactive</option></select></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>APU ID</th><th>Email</th><th>Role</th><th>Status</th><th>Points</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{filtered.map((user) => <tr key={user.id}><td><span className="admin-user-cell"><Avatar name={user.name} small /><strong>{user.name}</strong></span></td><td>{user.id}</td><td>{user.email}</td><td><span className={`role-badge ${user.role.toLowerCase()}`}>{user.role}</span></td><td><span className={`account-status ${user.status.toLowerCase()}`}><i />{user.status}</span></td><td>{user.points}</td><td>{user.joined}</td><td><div className="row-actions"><button onClick={() => { setEdit(user); setModal(true) }}><Edit3 /> Edit</button><button className="danger" onClick={() => setDeactivate(user)}><UserX /> Deactivate</button></div></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing {filtered.length} of {tab === 'Campus Users' ? 436 : 24} accounts</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
    <AccountModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
    <Modal open={!!deactivate} title="Deactivate this account?" onClose={() => setDeactivate(null)} actions={<><Button variant="secondary" onClick={() => setDeactivate(null)}>Cancel</Button><Button variant="danger" onClick={() => { notify(`${deactivate?.name} deactivated`); setDeactivate(null) }}>Deactivate account</Button></>}><div className="deactivate-copy"><AlertTriangle /><p><strong>{deactivate?.name}</strong> will no longer be able to sign in. Their historical records will be preserved and the account can be reactivated later.</p></div></Modal>
  </>
}

export function BoothModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: string; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit booth' : 'Add booth'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Booth details updated' : 'New booth added'); onClose() }}>Save booth</Button></>}>
    <div className="booth-form"><Field label="Booth name" defaultValue={edit || ''} placeholder="e.g. Booth D – Tech Centre" /><Field label="Location" defaultValue={edit ? 'APU Main Campus, Ground Floor' : ''} placeholder="Building and floor" /><div><Field label="Opening time" type="time" defaultValue="10:00" /><Field label="Closing time" type="time" defaultValue="17:00" /></div><label><span>Operating days</span><select><option>Monday – Friday</option><option>Monday, Wednesday, Friday</option><option>Custom schedule</option></select></label></div>
  </Modal>
}

export function BoothsAdmin({ notify }: { notify: (message: string) => void }) {
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState('')
  const [active, setActive] = useState([true, true, true, false])
  const booths = [['Booth A – Block E', 'Ground Floor, Block E', 'Mon–Fri · 10:00–17:00', '3'], ['Booth B – Atrium', 'Main Atrium, Level 1', 'Tue & Thu · 11:00–16:00', '0'], ['Booth C – Library', 'Library entrance, Level 3', 'Wed · 12:00–18:00', '1'], ['Booth D – Tech Centre', 'Innovation Lab, Level 2', 'Mon & Fri · 09:00–15:00', '0']]
  return <>
    <AdminHeading title="Booths" description="Configure collection locations, schedules, and QR access." action={<Button icon={<Plus />} onClick={() => { setEdit(''); setModal(true) }}>Add booth</Button>} />
    <div className="booth-admin-grid">{booths.map(([name, location, hours, queue], index) => <Card className={`booth-admin-card ${active[index] ? '' : 'inactive'}`} key={name}><div className="booth-card-top"><span><MapPin /></span><div><h3>{name}</h3><p>{location}</p></div><button className={`toggle ${active[index] ? 'active' : ''}`} onClick={() => setActive(active.map((value, i) => i === index ? !value : value))}><i /></button></div><div className="booth-meta"><span><Clock />{hours}</span><span><Users /> <strong>{queue}</strong> in queue</span></div><div className="booth-qr-preview"><div><QRArt /></div><p><strong>Booth QR code</strong><small>Scan to join this booth’s live queue</small></p></div><div className="booth-card-actions"><Button variant="secondary" size="sm" icon={<QrCode />} onClick={() => notify(`Print preview opened for ${name}`)}>View / Print QR</Button><Button variant="ghost" size="sm" icon={<Edit3 />} onClick={() => { setEdit(name); setModal(true) }}>Edit</Button></div></Card>)}</div>
    <BoothModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
  </>
}

export const adminBatches = [
  { code: 'RB-2026-011', status: 'Open', count: 24, weight: '17.6 kg', pickup: 'Not scheduled', recycler: '—' },
  { code: 'RB-2026-010', status: 'Scheduled', count: 38, weight: '29.4 kg', pickup: '18 Nov 2025', recycler: 'GreenTech Recycling' },
  { code: 'RB-2026-009', status: 'Picked Up', count: 51, weight: '42.8 kg', pickup: '10 Nov 2025', recycler: 'EcoCycle Malaysia' },
  { code: 'RB-2026-008', status: 'Completed', count: 46, weight: '38.1 kg', pickup: '28 Oct 2025', recycler: 'GreenTech Recycling' },
]

export function AdminBatchDetail({ batch, onBack, notify }: { batch: typeof adminBatches[number]; onBack: () => void; notify: (message: string) => void }) {
  const stepMap: Record<string, number> = { Open: 0, Scheduled: 1, 'Picked Up': 2, Completed: 3 }
  const [step, setStep] = useState(stepMap[batch.status])
  const [file, setFile] = useState('')
  const steps = ['Open', 'Scheduled', 'Picked Up', 'Completed']
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft /> Back to batches</button>
    <div className="batch-admin-title"><div><p>{batch.code}</p><h2>Mixed electronics recycling batch</h2></div><StatusBadge>{steps[step]}</StatusBadge></div>
    <Card className="admin-stepper">{steps.map((label, index) => <div className={index <= step ? 'active' : ''} key={label}><span>{index < step ? <Check /> : index + 1}</span><strong>{label}</strong>{index < steps.length - 1 && <i />}</div>)}</Card>
    <div className="batch-admin-layout"><div>
      <Card className="batch-admin-items"><div className="admin-card-head"><div><h3>Batch items</h3><p>{batch.count} verified recyclable items · estimated {batch.weight}</p></div><Button size="sm" icon={<Plus />}>Add items</Button></div><div className="table-wrap"><table><thead><tr><th>Item ID</th><th>Category</th><th>Weight</th><th>Assessed by</th><th /></tr></thead><tbody>{[['APC-2026-00094', 'Computer Accessory', '0.8 kg'], ['APC-2026-00089', 'Tablet', '0.5 kg'], ['APC-2026-00072', 'Networking device', '0.4 kg'], ['APC-2026-00068', 'Mobile Phone', '0.2 kg']].map(([id, category, weight]) => <tr key={id}><td><strong>{id}</strong></td><td>{category}</td><td>{weight}</td><td>Technician Lim</td><td><button className="icon-button"><Trash2 /></button></td></tr>)}</tbody></table></div></Card>
      <Card className="batch-activity"><div className="admin-card-head"><div><h3>Activity timeline</h3><p>Complete batch audit trail</p></div></div><div className="timeline">{['Batch created by Admin Sarah', '24 recyclable items added', ...(step >= 1 ? ['Pickup scheduled with GreenTech Recycling'] : []), ...(step >= 2 ? ['Pickup confirmed by Ahmad'] : []), ...(step >= 3 ? ['Proof of recycling recorded'] : [])].map((event, index, arr) => <div className={index === arr.length - 1 ? 'current' : ''} key={event}><i>{index === arr.length - 1 ? <Layers /> : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{index === 0 ? '10 Nov · 9:14 AM' : `${11 + index} Nov · 2:30 PM`}</small></span></div>)}</div></Card>
    </div><Card className="batch-action-panel">
      {step === 0 && <><div className="panel-title"><span><CalendarDays /></span><div><h3>Schedule pickup</h3><p>Assign an approved recycling partner.</p></div></div><label className="collector-field"><span>Recycler name</span><select><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></label><Field label="Contact person" defaultValue="Nadia Hassan · +60 12-345 6789" /><Field label="Pickup date & time" type="datetime-local" defaultValue="2025-11-18T10:30" /><Button full onClick={() => { setStep(1); notify('Pickup scheduled') }}>Schedule pickup</Button></>}
      {step === 1 && <><div className="panel-title"><span><PackageCheck /></span><div><h3>Confirm pickup</h3><p>Record the physical handover.</p></div></div><Field label="Actual total weight (kg)" type="number" defaultValue="17.8" /><Field label="Handover person" defaultValue="Ahmad Rahman" /><label className="collector-field"><span>Handover notes</span><textarea placeholder="Vehicle, seal, or collection notes..." /></label><Button full onClick={() => { setStep(2); notify('Pickup confirmed') }}>Confirm pickup</Button></>}
      {step >= 2 && <><div className="panel-title"><span><FileText /></span><div><h3>{step === 3 ? 'Recycling proof' : 'Record outcome'}</h3><p>Attach evidence from the recycling partner.</p></div></div><label className="collector-field"><span>Outcome notes</span><textarea defaultValue={step === 3 ? 'All materials processed in accordance with certified recycling standards.' : ''} placeholder="Processing outcome and recovered materials..." /></label><label className="file-upload"><input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0]?.name || 'proof-of-recycling.pdf')} /><Upload /><strong>Drop PDF or image here</strong><span>or click to browse · Max 10 MB</span></label>{file && <div className="file-preview"><FileText /><p><strong>{file}</strong><small>1.8 MB · Ready to upload</small></p><button className="icon-button" onClick={() => setFile('')}><X /></button></div>}{step === 2 && <Button full disabled={!file} onClick={() => { setStep(3); notify('Batch completed with recycling proof') }}>Complete batch</Button>}</>}
    </Card></div>
  </>
}

export function AdminBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<typeof adminBatches[number] | null>(null)
  const [create, setCreate] = useState(false)
  if (selected) return <AdminBatchDetail batch={selected} onBack={() => setSelected(null)} notify={notify} />
  return <>
    <AdminHeading title="Recycling Batches" description="Track recyclable inventory through certified partner collection." action={<Button icon={<Plus />} onClick={() => setCreate(true)}>Create batch</Button>} />
    <Card className="admin-data-card"><div className="admin-data-toolbar"><label className="search-box"><Search /><input placeholder="Search batch code or recycler..." /></label><select><option>All statuses</option><option>Open</option><option>Scheduled</option><option>Picked Up</option><option>Completed</option></select><select><option>All recyclers</option><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></div><div className="table-wrap"><table><thead><tr><th>Batch code</th><th>Status</th><th>Items</th><th>Est. weight</th><th>Scheduled pickup</th><th>Recycler</th><th /></tr></thead><tbody>{adminBatches.map((batch) => <tr key={batch.code}><td><strong>{batch.code}</strong></td><td><StatusBadge>{batch.status}</StatusBadge></td><td>{batch.count}</td><td>{batch.weight}</td><td>{batch.pickup}</td><td>{batch.recycler}</td><td><Button size="sm" variant="ghost" onClick={() => setSelected(batch)}>View details <ChevronRight /></Button></td></tr>)}</tbody></table></div></Card>
    <Modal open={create} title="Create recycling batch" onClose={() => setCreate(false)} actions={<><Button variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button onClick={() => { notify('Batch RB-2026-012 created'); setCreate(false) }}>Create batch</Button></>}><div className="admin-modal-form"><div className="full"><Field label="Batch name" placeholder="e.g. November small electronics" /></div><label><span>Material group</span><select><option>Mixed electronics</option><option>Batteries</option><option>Small accessories</option></select></label><Field label="Target pickup date" type="date" /></div></Modal>
  </>
}

export function RewardsAdmin({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Point Rules')
  const [confirmReset, setConfirmReset] = useState(false)
  const rules = [['Reusable', '30'], ['Repairable', '20'], ['Recyclable', '10'], ['Not Accepted', '0'], ['Per kg bonus', '5']]
  return <>
    <AdminHeading title="Rewards Management" description="Configure incentives, tiers, catalogue stock, and redemptions." />
    <Tabs tabs={['Point Rules', 'Tiers & Badges', 'Rewards Catalogue', 'Redemptions', 'Leaderboard']} active={tab} onChange={setTab} />
    {tab === 'Point Rules' && <Card className="reward-admin-table"><div className="admin-card-head"><div><h3>Points configuration</h3><p>Changes apply to future assessments only.</p></div><Button onClick={() => notify('Point rules saved')}>Save changes</Button></div>{rules.map(([name, points]) => <div key={name}><span className={`outcome-dot ${name.toLowerCase().replaceAll(' ', '-')}`} /><p><strong>{name}</strong><small>{name === 'Per kg bonus' ? 'Additional points per kilogram' : `Base points for ${name.toLowerCase()} items`}</small></p><label><input type="number" defaultValue={points} /><span>points</span></label></div>)}</Card>}
    {tab === 'Tiers & Badges' && <div className="tier-admin-grid">{[['Bronze', '0', Award], ['Silver', '750', Medal], ['Gold', '1,500', Trophy], ['Champion', '3,000', Crown]].map(([tier, points, icon]) => { const Icon = icon as typeof Award; return <Card key={String(tier)}><span className={String(tier).toLowerCase()}><Icon /></span><h3>{String(tier)}</h3><p>Minimum points</p><strong>{String(points)}</strong><Button size="sm" variant="secondary" icon={<Edit3 />}>Edit tier</Button></Card> })}</div>}
    {tab === 'Rewards Catalogue' && <Card className="admin-data-card"><div className="admin-card-head"><div><h3>Catalogue inventory</h3><p>4 active rewards</p></div><Button size="sm" icon={<Plus />}>Add reward</Button></div><div className="table-wrap"><table><thead><tr><th>Reward</th><th>Cost</th><th>Stock</th><th>Redeemed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{[['APU Eco Tumbler', '500', '18', '42'], ['Recycled Cotton Tote', '350', '24', '31'], ['RM10 Cafeteria Voucher', '800', '8', '56'], ['Bamboo Tech Organizer', '1,500', '5', '12']].map((row) => <tr key={row[0]}><td><strong>{row[0]}</strong></td><td>{row[1]} pts</td><td>{row[2]}</td><td>{row[3]}</td><td><StatusBadge>Active</StatusBadge></td><td><div className="row-actions"><button><Edit3 /> Edit</button><button><ToggleRight /> Stock</button></div></td></tr>)}</tbody></table></div></Card>}
    {tab === 'Redemptions' && <AdminRedemptions notify={notify} />}
    {tab === 'Leaderboard' && <><div className="admin-leaderboard-head"><div><h3>Current monthly standings</h3><p>November 2025 · Resets in 18 days</p></div><Button variant="danger" onClick={() => setConfirmReset(true)}>Reset monthly leaderboard</Button></div><Card className="rank-table">{[['1', 'Daniel Tan', 'Champion', '2,680', '18.2'], ['2', 'Nur Aina', 'Gold', '2,320', '15.8'], ['3', 'Chloe Ong', 'Gold', '2,150', '14.3'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6']].map(([rank, name, tier, points, kg]) => <div key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b></span><span className={`tier-label ${tier.toLowerCase()}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="rank-recycled"><Leaf size={14} />{kg} kg</span></div>)}</Card></>}
    <Modal open={confirmReset} title="Reset monthly leaderboard?" onClose={() => setConfirmReset(false)} actions={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" onClick={() => { notify('Monthly leaderboard reset'); setConfirmReset(false) }}>Reset leaderboard</Button></>}><div className="deactivate-copy"><AlertTriangle /><p>This archives the current standings and starts all monthly scores at zero. Lifetime points will not be affected.</p></div></Modal>
  </>
}

export function ReportsAdmin({ notify }: { notify: (message: string) => void }) {
  const [generated, setGenerated] = useState(true)
  const [type, setType] = useState('Collection summary')
  return <>
    <AdminHeading title="Reports" description="Build, preview, and export operational reports." />
    <Card className="report-builder"><div className="admin-card-head"><div><h3>Report builder</h3><p>Choose parameters to generate a live preview.</p></div></div><div className="report-fields"><label><span>Report type</span><select value={type} onChange={(e) => setType(e.target.value)}><option>Collection summary</option><option>Outcome summary</option><option>Environmental impact</option><option>User participation</option><option>Batch report</option></select></label><label><span>Date range</span><select><option>This year</option><option>Last 3 months</option><option>This month</option><option>Custom range</option></select></label><label><span>Category</span><select><option>All categories</option><option>Mobile Phones</option><option>Laptops</option><option>Batteries</option></select></label><Button icon={<BarChart3 />} onClick={() => { setGenerated(true); notify(`${type} generated`) }}>Generate report</Button></div></Card>
    {generated && <Card className="report-preview"><div className="report-preview-head"><div><span>Preview</span><h3>{type}</h3><p>1 Jan – 31 Dec 2025 · All categories</p></div><div><Button variant="secondary" icon={<FileText />} onClick={() => notify('PDF export prepared')}>Export PDF</Button><Button variant="secondary" icon={<FileSpreadsheet />} onClick={() => notify('CSV export prepared')}>Export CSV</Button></div></div><div className="report-summary"><div><span>Total items</span><strong>1,284</strong><small>↑ 12.4%</small></div><div><span>Total weight</span><strong>642 kg</strong><small>↑ 8.2%</small></div><div><span>Recovery rate</span><strong>93%</strong><small>↑ 2.1%</small></div></div><div className="report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="collected" fill="var(--info)" radius={[3,3,0,0]} /><Bar dataKey="recycled" fill="var(--accent)" radius={[3,3,0,0]} /></BarChart></ResponsiveContainer></div><div className="table-wrap"><table><thead><tr><th>Month</th><th>Collected</th><th>Recycled</th><th>Reused</th><th>Weight</th></tr></thead><tbody>{monthlyData.slice(8).map((row) => <tr key={row.month}><td><strong>{row.month} 2025</strong></td><td>{row.collected}</td><td>{row.recycled}</td><td>{row.reused}</td><td>{row.weight} kg</td></tr>)}</tbody></table></div></Card>}
    <Card className="recent-reports"><div className="admin-card-head"><div><h3>Recent reports</h3><p>Previously generated by administrators</p></div></div>{[['Environmental impact, Q3 2025', 'PDF · Generated by Sarah Tan · 2 Nov'], ['Batch report, October 2025', 'CSV · Generated by Admin Wong · 1 Nov'], ['User participation, Semester 2', 'PDF · Generated by Sarah Tan · 28 Oct']].map(([name, detail]) => <div key={name}><span><FileText /></span><p><strong>{name}</strong><small>{detail}</small></p><Button size="sm" variant="ghost" icon={<Download />}>Download</Button></div>)}</Card>
  </>
}

export function AdminRedemptions({ notify }: { notify: (message: string) => void }) {
  const { data, claim, pending } = useAppState()
  const list = [...data.redemptions].sort((x, y) => y.createdAt.localeCompare(x.createdAt))
  return <Card className="redemption-queue"><div className="admin-card-head"><div><h3>Recent redemptions</h3><p>Redemptions are confirmed instantly. Students show their code at the counter to claim.</p></div></div>
    {list.map((r) => <div key={r.id}><Avatar name={data.user.name} /><p><strong>{data.user.name}</strong><span>{r.rewardName} · {r.cost.toLocaleString()} points</span><small>{r.claimCode} · Redeemed {formatDate(r.createdAt)}</small></p><StatusBadge>{r.status}</StatusBadge><div>{r.status === 'Ready for Pickup' && <Button size="sm" variant="secondary" disabled={pending} onClick={async () => { await claim(r.id); notify(`${r.claimCode} marked as claimed`) }}>Mark claimed</Button>}</div></div>)}
    {!list.length && <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>New redemptions from students appear here instantly.</span></div>}
  </Card>
}
