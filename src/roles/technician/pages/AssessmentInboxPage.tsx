import { useState } from 'react'
import {
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ScanLine,
  Search,
  Wrench,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Avatar } from '@/shared/components/Avatar'
import { StatCard } from '@/shared/components/StatCard'
import { assessmentItems } from '../data'
import { PageHeading } from '@/shared/components/PageHeading'

export function AssessmentInbox({ onAssess, onScan }: { onAssess: (item?: typeof assessmentItems[number]) => void; onScan: () => void }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All categories')
  const filtered = assessmentItems.filter((item) => (category === 'All categories' || item.category === category) && `${item.id} ${item.name}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <PageHeading variant="technician" title="Assessment Inbox" description="Items from the collection team, waiting for your check." action={<Button size="lg" icon={<ScanLine />} onClick={onScan}>Scan item QR</Button>} />
    <div className="max-w-[820px] grid grid-cols-3 max-[700px]:grid-cols-1 gap-[15px] mb-[18px] max-[700px]:[&_.stat-card]:flex-row">
      <StatCard icon={<ClipboardList />} value="12" label="Awaiting assessment" trend="3 added today" tone="amber" />
      <StatCard icon={<Wrench />} value="4" label="In repair" trend="2 due this week" tone="teal" />
      <StatCard icon={<CheckCircle2 />} value="7" label="Assessed today" trend="+2 vs yesterday" tone="green" />
    </div>
    <Card className="overflow-hidden">
      <div className="tech-table-head pt-[17px] px-[19px] pb-[14px] flex items-end justify-between gap-5 max-[900px]:items-stretch max-[900px]:flex-col"><div><h3 className="text-[15px] m-0 mb-1">Items to assess</h3><p className="text-[var(--muted)] text-[13px] m-0">Oldest first, so nothing waits too long</p></div><div className="flex-1 max-w-[690px] max-[900px]:max-w-none grid grid-cols-[minmax(190px,1fr)_150px_150px] max-[700px]:grid-cols-1 gap-2"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select className="min-h-[36px] px-[9px] border border-[var(--border)] rounded-[7px] text-[#475569] bg-[#fff] text-[13px]" value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option><option>Mobile Phone</option><option>Laptop</option><option>Tablet</option><option>Charger/Cable</option><option>Computer Accessory</option></select><select className="min-h-[36px] px-[9px] border border-[var(--border)] rounded-[7px] text-[#475569] bg-[#fff] text-[13px]"><option>Awaiting assessment</option><option>All statuses</option></select></div></div>
      <div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Handed over by</th><th>Handed over at</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.id}</small></td><td>{item.category}</td><td><span className="inline-flex items-center gap-[7px] [&_.avatar]:w-[26px] [&_.avatar]:h-[26px] [&_.avatar]:text-[13px]"><Avatar name={item.collector} small />{item.collector}</span></td><td>{item.time}</td><td><StatusBadge>{item.status}</StatusBadge></td><td><Button size="sm" onClick={() => onAssess(item)}>Assess</Button></td></tr>)}</tbody></table></div>
      <div className="pagination"><span>Showing {filtered.length} of 12 items</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div>
    </Card>
  </>
}
