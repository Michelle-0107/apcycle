import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Leaf,
  MapPin,
  PackageCheck,
  Search,
  X,
} from 'lucide-react'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Modal } from '../../../shared/components/Modal'
import { QRArt } from '../../../shared/components/QRCode'
import { campusItems } from '../data'
import { ItemIcon } from '../../../shared/components/ItemIcon'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Tabs } from '../../../shared/components/Tabs'

export function ItemsScreen({ initialItemId, onClearInitial }: { initialItemId?: string | null; onClearInitial?: () => void } = {}) {
  const [tab, setTab] = useState('All')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<(typeof campusItems)[number] | null>(() => campusItems.find((i) => i.id === initialItemId) ?? null)
  const filtered = campusItems.filter((item) => {
    const statusMatch = tab === 'All' || (tab === 'In Progress' ? ['Under Assessment', 'In Repair'].includes(item.status) : tab === 'Reused' ? item.status === 'Reusable' : item.status === tab)
    return statusMatch && `${item.name} ${item.id}`.toLowerCase().includes(search.toLowerCase())
  })
  if (selected) return <ItemDetail item={selected} onBack={() => { setSelected(null); onClearInitial?.() }} />
  return <>
    <PageHeading title="My Items" />
    <Card className="items-card">
      <div className="items-controls"><Tabs tabs={['All', 'In Progress', 'Reused', 'Recycled', 'Not Accepted']} active={tab} onChange={setTab} /><label className="search-box"><Search size={17} /><input placeholder="Search ID or item..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      {!!filtered.length && <div className="items-head" aria-hidden="true"><span>Item</span><span>Submitted</span><span>Booth</span><span>Status and reward</span><span /></div>}
      <div className="items-list">{filtered.map((item) => <button key={item.id} onClick={() => setSelected(item)} aria-label={`View tracking details for ${item.name}`}>
        <span className="item-cell-main"><ItemIcon category={item.category} status={item.status} /><span className="item-primary"><strong>{item.name}</strong><small>{item.id}</small></span></span>
        <span className="item-date">{item.date}</span>
        <span className="item-booth"><MapPin size={14} />{item.booth}</span>
        <span className="item-outcome"><StatusBadge>{item.status}</StatusBadge><span className="points-earned">+{item.points} pts</span></span>
        <ChevronRight size={17} className="item-chevron" />
      </button>)}</div>
      {!filtered.length && <div className="empty-state"><Search size={28} /><strong>No matching items</strong><span>Try another filter or search term.</span></div>}
    </Card>
  </>
}

export function ItemDetail({ item, onBack }: { item: (typeof campusItems)[number]; onBack: () => void }) {
  const [tagOpen, setTagOpen] = useState(false)
  const rejected = item.status === 'Not Accepted'
  const journey: [string, string, string][] = rejected
    ? [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over for initial inspection', '12 Nov', '15:02'], ['Assessment: Not Accepted', '15 Nov', '09:30']]
    : [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over to Technician Lim', '12 Nov', '15:02'], ['Assessed: Repairable', '15 Nov', '09:30'], ['Repaired and quality checked', '16 Nov', '09:30'], ['Allocated for reuse', '17 Nov', '09:30']]
  const lastUpdated = `${journey[journey.length - 1][1]} ${item.date.split(' ').pop()}`
  const details = [['Category', item.category], ['Weight', item.weight], ['Submitted', item.date], ['Drop-off', item.booth]]
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft size={17} /> Back to all items</button>
    <div className="detail-header">
      <ItemIcon category={item.category} />
      <div className="detail-title"><div className="detail-title-row"><h2>{item.name}</h2></div><p>{item.id}</p></div>
      <span className="detail-status"><StatusBadge>{item.status}</StatusBadge></span>
    </div>
    {rejected && <div className="danger-box"><AlertTriangle size={20} /><div><strong>This item was not accepted</strong><p>The battery casing was swollen and brought without a safety seal. This item cannot be returned.</p></div></div>}
    <div className="item-detail-grid">
      <Card className="info-card">
        <div className="section-heading info-heading"><div><h3>Item information</h3><p>What you handed in and where</p></div><button className="tag-button" onClick={() => setTagOpen(true)} title="View item tag" aria-label="View item tag"><span className="tag-thumb"><QRArt value={item.id} /></span>View item tag</button></div>
        <dl className="detail-fields">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="impact-banner">
          <div><span><Coins size={18} /></span><p><strong>{item.points} points</strong><small>Points earned</small></p></div>
          <div><span><Leaf size={18} /></span><p><strong>{item.co2}</strong><small>CO₂ saved</small></p></div>
        </div>
      </Card>
      <Card className="timeline-card item-journey"><div className="section-heading"><div><h3>Item journey</h3><p>Last updated {lastUpdated}</p></div></div>
        <div className="timeline">{journey.map(([event, day, time], index) => {
          const current = index === journey.length - 1
          return <div className={current ? 'current' : 'done'} key={event}><i>{current ? (rejected ? <X size={14} strokeWidth={3} /> : <PackageCheck size={14} />) : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{day} · {time}</small></span></div>
        })}</div>
      </Card>
    </div>
    <Modal open={tagOpen} title="Item tag" onClose={() => setTagOpen(false)}>
      <div className="tag-modal"><div className="large-qr"><QRArt value={item.id} /></div><strong>{item.name}</strong><p>{item.id}</p></div>
    </Modal>
  </>
}
