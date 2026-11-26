import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  AlertOctagon,
  Building2,
  Cable,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock,
  Coins,
  Laptop,
  Layers,
  PackageCheck,
  Plus,
  Recycle,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Tablet,
  User,
  Wrench,
  Weight,
  Trash2,
} from 'lucide-react'
import { Button } from '../../shared/components/Button'
import { Card } from '../../shared/components/Card'
import { StatusBadge } from '../../shared/components/StatusBadge'
import { Avatar } from '../../shared/components/Avatar'
import { QRArt } from '../../shared/components/QRCode'
import { StatCard } from '../../shared/components/StatCard'
import { ItemIcon } from '../../shared/components/ItemIcon'

export type TechnicianPage = 'Assessment Inbox' | 'Scan Item' | 'Repairs' | 'Recycling Batches'

export type Classification = 'Reusable' | 'Repairable' | 'Recyclable' | 'Not Accepted'

export const assessmentItems = [
  { id: 'APC-2026-00124', category: 'Mobile Phone', name: 'iPhone 12', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00125', category: 'Laptop', name: 'Dell XPS 13', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00126', category: 'Charger/Cable', name: 'Anker charger', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00118', category: 'Tablet', name: 'Samsung Galaxy Tab', collector: 'Farid', time: '12 Nov · 3:58 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00117', category: 'Computer Accessory', name: 'Logitech mouse', collector: 'Ahmad', time: '12 Nov · 3:45 PM', status: 'Under Assessment' },
]

export function TechnicianHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="technician-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{action}</div>
}

export function AssessmentInbox({ onAssess, onScan }: { onAssess: (item?: typeof assessmentItems[number]) => void; onScan: () => void }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All categories')
  const filtered = assessmentItems.filter((item) => (category === 'All categories' || item.category === category) && `${item.id} ${item.name}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <TechnicianHeading title="Assessment Inbox" description="Items from the collection team, waiting for your check." action={<Button size="lg" icon={<ScanLine />} onClick={onScan}>Scan item QR</Button>} />
    <div className="tech-stats">
      <StatCard icon={<ClipboardList />} value="12" label="Awaiting assessment" trend="3 added today" tone="amber" />
      <StatCard icon={<Wrench />} value="4" label="In repair" trend="2 due this week" tone="teal" />
      <StatCard icon={<CheckCircle2 />} value="7" label="Assessed today" trend="+2 vs yesterday" tone="green" />
    </div>
    <Card className="tech-inbox-table">
      <div className="tech-table-head"><div><h3>Items to assess</h3><p>Oldest first, so nothing waits too long</p></div><div className="tech-filters"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option><option>Mobile Phone</option><option>Laptop</option><option>Tablet</option><option>Charger/Cable</option><option>Computer Accessory</option></select><select><option>Awaiting assessment</option><option>All statuses</option></select></div></div>
      <div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Handed over by</th><th>Handed over at</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.id}</small></td><td>{item.category}</td><td><span className="collector-cell"><Avatar name={item.collector} small />{item.collector}</span></td><td>{item.time}</td><td><StatusBadge>{item.status}</StatusBadge></td><td><Button size="sm" onClick={() => onAssess(item)}>Assess</Button></td></tr>)}</tbody></table></div>
      <div className="pagination"><span>Showing {filtered.length} of 12 items</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div>
    </Card>
  </>
}

export function TechnicianScanner({ onScanned }: { onScanned: () => void }) {
  return <>
    <TechnicianHeading title="Scan Item" description="Scan an APCycle item label to open its record." />
    <Card className="tech-scanner-card"><div className="collector-scanner"><div className="scanner-view"><ScanLine size={52} /><i /><span>Position the item QR label inside the frame</span></div><Button size="lg" full onClick={onScanned}>Simulate scan</Button><button className="link-button">Enter item ID manually</button></div><div className="scan-side-note"><ShieldCheck /><div><strong>Secure item lookup</strong><p>Only registered APCycle labels can be opened for assessment.</p></div></div></Card>
  </>
}

export function ItemRecordSkeleton() {
  return <div className="record-skeleton"><div className="skeleton back" /><div className="skeleton title" /><div className="assessment-layout"><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line short" /><div className="skeleton block low" /></Card><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line" /><div className="skeleton block low" /></Card></div></div>
}

export function RadioCards({ options, value, onChange, tone = '' }: { options: string[]; value: string; onChange: (value: string) => void; tone?: string }) {
  return <div className={`tech-radio-cards ${tone}`}>{options.map((option) => <button type="button" key={option} className={value === option ? 'active' : ''} onClick={() => onChange(option)}><i>{value === option && <Check />}</i><span>{option}</span></button>)}</div>
}

export function OutcomeFollowUp({ classification, notify, setClassification }: { classification: Classification; notify: (message: string) => void; setClassification: (value: Classification) => void }) {
  const [updates, setUpdates] = useState(['Initial inspection complete, replacement battery ordered.'])
  const [newUpdate, setNewUpdate] = useState('')
  if (classification === 'Reusable') return <Card className="follow-up-panel reusable-panel"><div className="follow-up-title"><span><Building2 /></span><div><h3>Reuse allocation</h3><p>Assign this ready-to-use item to a new recipient.</p></div></div><div className="follow-up-form"><label><span>Allocate to</span><select><option>Department</option><option>Student club</option><option>Individual</option></select></label><label><span>Recipient name</span><input placeholder="e.g. School of Computing" /></label><label><span>Purpose</span><input placeholder="Teaching, event, student use..." /></label><label><span>Allocation date</span><input type="date" defaultValue="2025-11-14" /></label></div><Button onClick={() => notify('Reuse allocation saved')}>Save allocation</Button></Card>
  if (classification === 'Repairable') return <Card className="follow-up-panel repair-panel"><div className="follow-up-title"><span><Wrench /></span><div><h3>Repair tracker</h3><p>Document progress until the item is ready for reuse.</p></div></div><div className="repair-updates">{updates.map((update, index) => <div key={update}><i>{index + 1}</i><p><strong>{update}</strong><small>Technician Lim · Today, 10:{20 + index * 8}</small></p></div>)}</div><div className="add-update"><input placeholder="Add a repair progress note..." value={newUpdate} onChange={(e) => setNewUpdate(e.target.value)} /><Button variant="secondary" onClick={() => { if (newUpdate) { setUpdates([...updates, newUpdate]); setNewUpdate('') } }}>Add update</Button></div><div className="repair-actions"><Button onClick={() => { setClassification('Reusable'); notify('Repair successful, continue with allocation') }} icon={<CheckCircle2 />}>Mark repair successful</Button><Button variant="danger" onClick={() => { setClassification('Recyclable'); notify('Repair failed, item moved to Recyclable') }} icon={<RotateCcw />}>Mark repair failed</Button></div></Card>
  if (classification === 'Recyclable') return <Card className="follow-up-panel recycle-panel"><div className="follow-up-title"><span><Recycle /></span><div><h3>Add to recycling batch</h3><p>Group this item for certified recycling pickup.</p></div></div><label className="collector-field"><span>Open batch</span><select><option>BAT-2026-018 · Small electronics · 24 items</option><option>BAT-2026-021 · Mixed devices · 11 items</option><option>Create a new batch</option></select></label><div className="batch-preview"><Layers /><div><strong>BAT-2026-018</strong><span>Estimated batch weight after adding: 18.9 kg</span></div></div><Button onClick={() => notify('Item added to recycling batch BAT-2026-018')}>Confirm batch assignment</Button></Card>
  return <Card className="follow-up-panel rejected-panel"><div className="follow-up-title"><span><AlertOctagon /></span><div><h3>Not accepted details</h3><p>Record why the item cannot enter the recovery process.</p></div></div><label className="collector-field"><span>Reason</span><select><option>Hazardous or leaking battery</option><option>Not an electronic item</option><option>Item exceeds accepted size</option><option>Contaminated device</option></select></label><label className="collector-field"><span>Assessment notes</span><textarea placeholder="Document the reason and condition..." /></label><div className="nonreturn-notice"><AlertTriangle /> User will be notified that this item cannot be returned.</div></Card>
}

export function AssessmentRecord({ onBack, notify }: { onBack: () => void; notify: (message: string) => void }) {
  const [condition, setCondition] = useState('Fair')
  const [functionality, setFunctionality] = useState('Not working')
  const [damages, setDamages] = useState<string[]>(['Battery'])
  const [classification, setClassification] = useState<Classification>('Repairable')
  const [saved, setSaved] = useState(false)
  const toggleDamage = (damage: string) => setDamages(damages.includes(damage) ? damages.filter((item) => item !== damage) : [...damages, damage])
  const suggested: Classification = functionality === 'Working' && ['Excellent', 'Good'].includes(condition) ? 'Reusable' : damages.includes('Water damage') || condition === 'Poor' ? 'Recyclable' : 'Repairable'
  const points = classification === 'Reusable' ? 40 : classification === 'Repairable' ? 35 : classification === 'Recyclable' ? 20 : 0
  const outcomes: { name: Classification; icon: typeof Recycle; copy: string }[] = [
    { name: 'Reusable', icon: CheckCircle2, copy: 'Ready for allocation' }, { name: 'Repairable', icon: Wrench, copy: 'Can be restored' },
    { name: 'Recyclable', icon: Recycle, copy: 'Recover materials' }, { name: 'Not Accepted', icon: AlertOctagon, copy: 'Outside policy' },
  ]
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft /> Back to inbox</button>
    <div className="record-title"><div><span className="item-icon"><Laptop /></span><div><p>APC-2026-00125</p><h2>Dell XPS 13</h2></div></div><StatusBadge>{saved ? classification : 'Under Assessment'}</StatusBadge></div>
    <div className="assessment-layout">
      <div className="record-left">
        <Card className="record-info"><div className="section-heading"><div><h3>Item information</h3><p>Submission and custody details</p></div><div className="mini-qr"><QRArt /></div></div><div className="record-info-grid">{[['Item ID', 'APC-2026-00125'], ['Category', 'Laptop'], ['Submitted by', 'Michelle Lee · TP089491'], ['Collected by', 'Ahmad · Booth A'], ['Submitted at', '12 Nov · 4:34 PM'], ['Handed over', '12 Nov · 4:42 PM']].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div></Card>
        <Card className="record-timeline"><div className="section-heading"><div><h3>Item history</h3><p>Complete chain of custody</p></div></div><div className="timeline">{['Registered by Collector Ahmad', 'User acknowledged non-returnable policy', 'Handed over to Technician Lim', 'Assessment started'].map((event, index) => <div className={index === 3 ? 'current' : ''} key={event}><i>{index < 3 ? <Check size={14} strokeWidth={3} /> : <Wrench />}</i><span><strong>{event}</strong><small>12 Nov · {index < 2 ? '4:34' : index === 2 ? '4:42' : '4:48'} PM</small></span></div>)}</div></Card>
      </div>
      <div className="record-right">
        <Card className="assessment-form">
          <div className="assessment-form-head"><div><h3>Technical assessment</h3><p>Inspect the item and choose its recovery path.</p></div><span><ClipboardList /></span></div>
          <div className="assessment-section"><label className="weight-field"><span>Actual weight (kg)</span><div><Weight /><input type="number" step="0.1" defaultValue="1.3" /></div></label></div>
          <div className="assessment-section"><h4>Physical condition</h4><RadioCards options={['Excellent', 'Good', 'Fair', 'Poor']} value={condition} onChange={setCondition} /></div>
          <div className="assessment-section"><h4>Functionality</h4><RadioCards options={['Working', 'Partially working', 'Not working']} value={functionality} onChange={setFunctionality} /></div>
          <div className="assessment-section"><h4>Damage checklist</h4><div className="damage-grid">{['Screen', 'Battery', 'Body/Casing', 'Ports', 'Water damage', 'Missing parts'].map((damage) => <label className={`${damages.includes(damage) ? 'checked' : ''} ${damage === 'Battery' && damages.includes(damage) ? 'hazard' : ''}`} key={damage}><input type="checkbox" checked={damages.includes(damage)} onChange={() => toggleDamage(damage)} /><span>{damage}</span>{damage === 'Battery' && damages.includes(damage) && <small><AlertTriangle /> Swollen hazard</small>}</label>)}</div><textarea className="assessment-notes" placeholder="Add inspection notes, visible damage, model details..." /></div>
          <div className={`suggestion-card suggestion-${suggested.toLowerCase()}`}><span><Sparkles /></span><div><small>Rule-based suggestion <CircleHelp /></small><strong>Suggested: {suggested}</strong><p>{suggested === 'Reusable' ? 'Working item in good physical condition.' : suggested === 'Repairable' ? 'Not working with a repairable battery issue.' : 'Poor condition or damage makes material recovery the safest path.'}</p></div></div>
          <div className="assessment-section classification-section"><h4>Final classification</h4><div className="outcome-cards">{outcomes.map(({ name, icon: Icon, copy }) => <button type="button" className={`${name.toLowerCase().replace(' ', '-')} ${classification === name ? 'active' : ''}`} key={name} onClick={() => { setClassification(name); setSaved(false) }}><span><Icon /></span><strong>{name}</strong><small>{copy}</small><i>{classification === name && <Check />}</i></button>)}</div>{classification !== suggested && <p className="diff-note"><CircleHelp /> Differs from the rule-based suggestion. Add a note to document your decision.</p>}</div>
          <div className="points-preview"><Coins /><div><span>Points preview</span><strong>User will earn {points} pts</strong></div></div>
          <Button size="lg" full onClick={() => { setSaved(true); notify(`Assessment saved as ${classification}`) }}>Save assessment</Button>
        </Card>
        {saved && <OutcomeFollowUp classification={classification} setClassification={(next) => { setClassification(next); setSaved(true) }} notify={notify} />}
      </div>
    </div>
  </>
}

export function RepairsBoard({ onOpen }: { onOpen: () => void }) {
  const columns = [
    { title: 'In Repair', status: '4 items', items: [['APC-00125', 'Dell XPS 13', 'Battery replacement', '3 days'], ['APC-00108', 'iPhone 11', 'Screen replacement', '5 days'], ['APC-00092', 'ASUS laptop', 'Power circuit', '7 days']] },
    { title: 'Repaired', status: '6 this month', items: [['APC-00088', 'Samsung tablet', 'Quality check passed', '1 day'], ['APC-00076', 'HP Elitebook', 'SSD replaced', '2 days']] },
    { title: 'Failed', status: '2 this month', items: [['APC-00061', 'Acer monitor', 'Panel unavailable', '9 days'], ['APC-00055', 'Power bank', 'Unsafe cell damage', '4 days']] },
  ]
  return <>
    <TechnicianHeading title="Repairs" description="Keep track of repairs and get fixed items ready for a new owner." action={<Button variant="secondary" icon={<ClipboardList />}>Export repair log</Button>} />
    <div className="repair-board">{columns.map((column) => <div className={`repair-column ${column.title.toLowerCase().replace(' ', '-')}`} key={column.title}><div className="repair-column-head"><span><i />{column.title}</span><small>{column.status}</small></div><div>{column.items.map(([id, name, note, days]) => <Card className="repair-item" key={id}><div><ItemIcon category={name.includes('laptop') || name.includes('XPS') || name.includes('Elite') ? 'Laptop' : name.includes('tablet') ? 'Tablet' : 'Mobile phone'} /><button className="icon-button" onClick={onOpen}><ChevronRight /></button></div><small>{id}</small><h3>{name}</h3><p>{note}</p><span><Clock /> {days} in repair</span></Card>)}</div></div>)}</div>
  </>
}

export function RecyclingBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState('BAT-2026-018')
  const [items, setItems] = useState([
    ['APC-2026-00094', 'Damaged keyboard', '0.8 kg'], ['APC-2026-00089', 'Cracked tablet', '0.5 kg'], ['APC-2026-00072', 'Old router', '0.4 kg'],
  ])
  const batches = [['BAT-2026-018', 'Small electronics', '24 items', '17.6 kg'], ['BAT-2026-021', 'Mixed devices', '11 items', '26.3 kg'], ['BAT-2026-024', 'Batteries', '38 items', '9.2 kg']]
  return <>
    <TechnicianHeading title="Recycling Batches" description="Organise recyclable items for certified partner collection." action={<Button icon={<Plus />}>Create batch</Button>} />
    <div className="batches-layout">
      <div className="batch-list"><div className="batch-list-label"><span>Open batches</span><b>3</b></div>{batches.map(([id, name, count, weight]) => <Card className={selected === id ? 'active' : ''} key={id}><button onClick={() => setSelected(id)}><span className="batch-icon"><Layers /></span><div><small>{id}</small><strong>{name}</strong><p><span>{count}</span><span><Weight /> {weight}</span></p></div><StatusBadge>Open</StatusBadge><ChevronRight /></button></Card>)}</div>
      <Card className="batch-detail"><div className="batch-detail-head"><div><small>{selected}</small><h3>{batches.find((batch) => batch[0] === selected)?.[1]}</h3><p>Created by Technician Lim · 10 Nov 2025</p></div><StatusBadge>Open</StatusBadge></div><div className="batch-metrics"><div><PackageCheck /><span><strong>{items.length + 21}</strong><small>Items</small></span></div><div><Weight /><span><strong>17.6 kg</strong><small>Total weight</small></span></div></div><div className="batch-items-head"><div><h4>Items in this batch</h4><p>Add or remove items before closing the batch.</p></div><Button size="sm" icon={<Plus />} onClick={() => { setItems([...items, [`APC-2026-${String(130 + items.length).padStart(5, '0')}`, 'New recyclable item', '0.6 kg']]); notify('Recyclable item added to batch') }}>Add item</Button></div><div className="batch-items">{items.map(([id, name, weight]) => <div key={id}><ItemIcon category="Computer Accessory" /><p><strong>{name}</strong><small>{id}</small></p><span>{weight}</span><button className="icon-button" onClick={() => setItems(items.filter((item) => item[0] !== id))}><Trash2 /></button></div>)}</div><div className="batch-footer"><span>Showing {items.length} of {items.length + 21} items</span><Button variant="secondary">View all items</Button></div></Card>
    </div>
  </>
}
