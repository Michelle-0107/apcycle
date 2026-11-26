import { useState, type ReactNode } from 'react'
import {
  ArrowRightLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  Printer,
  ScanLine,
  Search,
  ShieldCheck,
  SkipForward,
  User,
  UserCheck,
  UserX,
  Trash2,
} from 'lucide-react'
import { Button } from '../../shared/components/Button'
import { Field } from '../../shared/components/Field'
import { Checkbox } from '../../shared/components/Checkbox'
import { Card } from '../../shared/components/Card'
import { StatusBadge } from '../../shared/components/StatusBadge'
import { Avatar } from '../../shared/components/Avatar'
import { Modal } from '../../shared/components/Modal'
import { QRArt } from '../../shared/components/QRCode'
import { ItemIcon } from '../../shared/components/ItemIcon'
import { Tabs } from '../../shared/components/Tabs'

export type CollectorPage = 'Live Queue' | 'Receive Items' | 'Handover' | 'History'

export type ReceiveStep = 'identify' | 'form' | 'success'

export const queuePeople = [
  { name: 'Michelle Lee', id: 'TP089491', joined: '4:18 PM', waited: '12 min', role: 'Student', tier: 'Silver' },
  { name: 'Jason Wong', id: 'TP081205', joined: '4:22 PM', waited: '8 min', role: 'Student', tier: 'Gold' },
  { name: 'Nur Aina', id: 'TP077421', joined: '4:24 PM', waited: '6 min', role: 'Staff', tier: 'Gold' },
  { name: 'Arjun Patel', id: 'TP092811', joined: '4:27 PM', waited: '3 min', role: 'Student', tier: 'Bronze' },
  { name: 'Siti Nur', id: 'TP080113', joined: '4:29 PM', waited: '1 min', role: 'Student', tier: 'Silver' },
]

export function CollectorPageHeading({ title, description, right }: { title: string; description: string; right?: ReactNode }) {
  return <div className="collector-page-heading page-heading--bare" data-description={description}><div><h2>{title}</h2></div>{right}</div>
}

export function LiveQueueBoard({ onReceive, notify }: { onReceive: () => void; notify: (message: string) => void }) {
  return <>
    <CollectorPageHeading title="Live Queue" description="Who's waiting at your booth right now." right={<label className="booth-selector"><MapPin size={18} /><span><small>Active booth</small><select><option>Booth A – Block E</option><option>Booth B – Atrium</option></select></span><ChevronDown size={17} /></label>} />
    <Card className="queue-overview">
      <div><span className="live-dot" /><small>Live now</small></div>
      <strong>5</strong><h3>people waiting</h3><p>Average wait time: 7 minutes</p>
    </Card>
    <Card className="now-serving">
      <div className="now-label"><span>Now serving</span><small>Joined at {queuePeople[0].joined}</small></div>
      <div className="now-person"><Avatar name={queuePeople[0].name} /><div><h3>{queuePeople[0].name}</h3><p>{queuePeople[0].id} · Student · Silver tier</p></div><span className="position-chip">#1</span></div>
      <div className="now-actions"><Button size="lg" icon={<PackageCheck size={20} />} onClick={onReceive}>Start receiving</Button><Button size="lg" variant="secondary" icon={<SkipForward size={20} />} onClick={() => notify('Michelle was moved to the end of the queue')}>Skip</Button></div>
    </Card>
    <div className="queue-list-heading"><div><h3>Up next</h3><p>4 people after the current visitor</p></div><Button size="lg" variant="secondary" onClick={onReceive}>Serve next <ChevronRight size={19} /></Button></div>
    <Card className="collector-queue-list">{queuePeople.slice(1).map((person, index) => <div key={person.id}><span className="queue-number">{index + 2}</span><Avatar name={person.name} small /><p><strong>{person.name}</strong><small>{person.id} · {person.role}</small></p><span className="joined-time"><small>Joined</small>{person.joined}</span><span className="waited-time"><Clock size={15} /> {person.waited}</span><button className="icon-button"><ChevronRight /></button></div>)}</Card>
  </>
}

export function RejectionModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: () => void }) {
  const [reason, setReason] = useState('Not e-waste')
  return <Modal open={open} title="Reject item on the spot" onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onSubmit}>Record rejection</Button></>}>
    <div className="rejection-form"><span className="rejection-warning"><UserX /></span><p>Choose the main reason. This records the attempt without creating an item.</p><div className="reason-chips">{['Not e-waste', 'Hazardous/leaking', 'Too large', 'Other'].map((item) => <button className={reason === item ? 'active' : ''} key={item} onClick={() => setReason(item)}>{item}</button>)}</div><label><span>Collector note {reason !== 'Other' && '(optional)'}</span><textarea placeholder="Add useful details for the user or admin..." /></label></div>
  </Modal>
}

export function IdentifyUser({ onIdentified, notify }: { onIdentified: (anonymous?: boolean) => void; notify: (message: string) => void }) {
  const [tab, setTab] = useState('Scan QR')
  const [found, setFound] = useState(false)
  const [reject, setReject] = useState(false)
  return <>
    <CollectorPageHeading title="Receive Items" description="First, find out who's dropping off." />
    <div className="receive-progress"><span className="active"><i>1</i> Identify user</span><b /><span><i>2</i> Add items</span><b /><span><i>3</i> Complete</span></div>
    <Card className="identify-card">
      <Tabs tabs={['Scan QR', 'Enter APU ID', 'Anonymous Walk-in']} active={tab} onChange={(next) => { setTab(next); setFound(false) }} />
      <div className="identify-body">
        {tab === 'Scan QR' && !found && <div className="collector-scanner"><div className="scanner-view"><ScanLine size={49} /><i /><span>Hold the user’s account QR inside the frame</span></div><Button size="lg" full onClick={() => setFound(true)}>Simulate successful scan</Button></div>}
        {tab === 'Enter APU ID' && !found && <div className="manual-lookup"><span><Search size={30} /></span><h3>Find an APU account</h3><p>Enter the student or staff identification number.</p><Field label="APU ID" placeholder="e.g. TP089491" defaultValue="TP089491" /><Button size="lg" full icon={<Search size={19} />} onClick={() => setFound(true)}>Find user</Button></div>}
        {tab === 'Anonymous Walk-in' && !found && <div className="anonymous-state"><span><User size={31} /></span><h3>Anonymous walk-in</h3><p>No account details will be attached to this submission.</p><div className="info-note"><CircleHelp size={18} /> Anonymous submissions do not earn reward points.</div><Button size="lg" full onClick={() => onIdentified(true)}>Continue anonymously</Button></div>}
        {found && <div className="verified-user">
          <span className="verified-mark"><UserCheck /></span><h3>User verified</h3>
          <Card><Avatar name="Michelle Lee" /><div><strong>Michelle Lee</strong><span>TP089491</span><small>Student · Silver tier</small></div><span className="verified-chip"><Check /> Verified</span></Card>
          <div className="verified-actions"><Button size="lg" variant="danger" icon={<UserX size={19} />} onClick={() => setReject(true)}>Reject item on the spot</Button><Button size="lg" onClick={() => onIdentified()}>Continue to items <ChevronRight size={19} /></Button></div>
        </div>}
      </div>
    </Card>
    <RejectionModal open={reject} onClose={() => setReject(false)} onSubmit={() => { setReject(false); setFound(false); notify('Rejection recorded') }} />
  </>
}

export type ReceiveRow = { id: number; category: string; quantity: number; note: string }

export function QuantityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="quantity-stepper"><button onClick={() => onChange(Math.max(1, value - 1))}><Minus /></button><strong>{value}</strong><button onClick={() => onChange(value + 1)}><Plus /></button></div>
}

export function ReceivingForm({ onSubmit, onBack, anonymous }: { onSubmit: (count: number, rows: ReceiveRow[]) => void; onBack: () => void; anonymous: boolean }) {
  const [rows, setRows] = useState<ReceiveRow[]>([
    { id: 1, category: 'Mobile Phone', quantity: 2, note: '' },
    { id: 2, category: 'Laptop', quantity: 2, note: '' },
  ])
  const [policy, setPolicy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const categories = ['Mobile Phone', 'Laptop', 'Battery', 'Charger/Cable', 'Computer Accessory', 'Tablet', 'Other']
  const total = rows.reduce((sum, row) => sum + row.quantity, 0)
  const update = (id: number, patch: Partial<ReceiveRow>) => setRows(rows.map((row) => row.id === id ? { ...row, ...patch } : row))
  return <>
    <CollectorPageHeading title="Register Items" description="Add each item they're handing over." />
    <div className="receive-progress"><span className="done"><i><Check /></i> Identified</span><b className="done" /><span className="active"><i>2</i> Add items</span><b /><span><i>3</i> Complete</span></div>
    <div className="receiving-layout">
      <div>
        <Card className="user-summary-strip"><Avatar name={anonymous ? 'Anonymous Walk-in' : 'Michelle Lee'} /><p><strong>{anonymous ? 'Anonymous Walk-in' : 'Michelle Lee'}</strong><span>{anonymous ? 'No account · No reward points' : 'TP089491 · Student · Silver tier'}</span></p>{!anonymous && <span className="verified-chip"><Check /> Verified</span>}<Button variant="ghost" onClick={onBack}>Change</Button></Card>
        <div className="dynamic-rows">{rows.map((row, index) => <Card className="item-entry" key={row.id}>
          <div className="item-entry-head"><span>Item {index + 1}</span>{rows.length > 1 && <button onClick={() => setRows(rows.filter((item) => item.id !== row.id))}><Trash2 /> Remove</button>}</div>
          <div className="item-entry-fields"><label><span>Category</span><select value={row.category} onChange={(e) => update(row.id, { category: e.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><label><span>Quantity</span><QuantityStepper value={row.quantity} onChange={(quantity) => update(row.id, { quantity })} /></label><label className="entry-note"><span>Note (optional)</span><input placeholder="Condition, brand, model..." value={row.note} onChange={(e) => update(row.id, { note: e.target.value })} /></label></div>
        </Card>)}</div>
        <button className="add-item-button" onClick={() => setRows([...rows, { id: Date.now(), category: 'Charger/Cable', quantity: 1, note: '' }])}><Plus /> Add another item</button>
      </div>
      <Card className="submission-summary">
        <h3>Submission summary</h3><div className="total-count"><span>{total}</span><p><strong>Total items</strong><small>across {rows.length} categories</small></p></div>
        <div className="summary-lines">{rows.map((row) => <div key={row.id}><span>{row.category}</span><strong>× {row.quantity}</strong></div>)}</div>
        <div className="policy-check"><Checkbox checked={policy} onChange={() => setPolicy(!policy)} label="User acknowledged non-returnable policy" /><p>Confirm the user understands that accepted items cannot be returned.</p></div>
        <Button size="lg" full disabled={!policy} onClick={() => setConfirm(true)}>Register {total} items</Button>
      </Card>
    </div>
    <Modal open={confirm} title={`Register ${total} items?`} onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Review items</Button><Button onClick={() => onSubmit(total, rows)}>Confirm & register</Button></>}><div className="register-confirm"><span><ClipboardList /></span><p>This will create {total} unique item records for {anonymous ? 'this anonymous walk-in' : 'Michelle Lee'} and generate a printable QR label for each item.</p></div></Modal>
  </>
}

export function SubmissionSuccess({ count, rows, onNext, notify }: { count: number; rows: ReceiveRow[]; onNext: () => void; notify: (message: string) => void }) {
  const labels = Array.from({ length: count }, (_, index) => ({ id: `APC-2026-${String(124 + index).padStart(5, '0')}`, category: rows[index % rows.length]?.category || 'Item' }))
  return <div className="submission-success">
    <div className="success-hero"><span><ShieldCheck /></span><h2>{count} items registered</h2><p>Michelle’s submission is complete. Queue updated: <strong>4 people waiting</strong>.</p></div>
    <div className="success-actions"><Button size="lg" variant="secondary" icon={<Printer />} onClick={() => notify('All QR labels sent to booth printer')}>Print all labels</Button><Button size="lg" onClick={onNext}>Next in queue <ChevronRight /></Button></div>
    <div className="label-grid">{labels.map((label) => <Card className="qr-label" key={label.id}><div><QRArt /></div><span><strong>{label.id}</strong><small>{label.category}</small></span><StatusBadge>Registered</StatusBadge></Card>)}</div>
  </div>
}

export const handoverItems = [
  { id: 'APC-2026-00124', item: 'iPhone 12', category: 'Mobile Phone', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00125', item: 'Dell XPS 13', category: 'Laptop', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00126', item: 'Anker charger', category: 'Charger/Cable', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00118', item: 'Samsung tablet', category: 'Tablet', user: 'Jason Wong', time: '3:52 PM' },
  { id: 'APC-2026-00117', item: 'Logitech mouse', category: 'Computer Accessory', user: 'Nur Aina', time: '3:41 PM' },
]

export function HandoverScreen({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<string[]>(handoverItems.slice(0, 3).map((item) => item.id))
  const [search, setSearch] = useState('')
  const filtered = handoverItems.filter((item) => `${item.id} ${item.item}`.toLowerCase().includes(search.toLowerCase()))
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  return <>
    <CollectorPageHeading title="Handover to Technician" description="Bundle registered items and record custody transfer." />
    <div className="handover-layout">
      <Card className="handover-table">
        <div className="handover-toolbar"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><Button size="lg" variant="secondary" icon={<ScanLine />}>Scan item QR to select</Button></div>
        <div className="select-all"><Checkbox checked={selected.length === handoverItems.length} onChange={() => setSelected(selected.length === handoverItems.length ? [] : handoverItems.map((item) => item.id))} label={`Select all · ${handoverItems.length} waiting`} /></div>
        <div className="handover-list">{filtered.map((item) => <label className={selected.includes(item.id) ? 'selected' : ''} key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /><ItemIcon category={item.category} /><p><strong>{item.item}</strong><small>{item.id} · {item.user}</small></p><span>{item.time}</span></label>)}</div>
      </Card>
      <Card className="handover-panel">
        <div className="panel-title"><span><ArrowRightLeft /></span><div><h3>Transfer details</h3><p>{selected.length} items selected</p></div></div>
        <label className="collector-field"><span>Select technician</span><select><option>Technician Lim</option><option>Technician Farah</option><option>Technician Kumar</option></select></label>
        <div className="technician-preview"><Avatar name="Technician Lim" small /><p><strong>Technician Lim</strong><small>Assessment Team · Available</small></p><span className="online-dot" /></div>
        <label className="collector-field"><span>Date & time</span><div className="field-with-icon"><CalendarDays /><input value="12 Nov 2025, 4:42 PM" readOnly /></div></label>
        <label className="collector-field"><span>Handover notes (optional)</span><textarea placeholder="Add handling notes..." /></label>
        <div className="handover-reminder"><ShieldCheck /> Both parties should verify the physical item count before confirming.</div>
        <Button size="lg" full disabled={!selected.length} onClick={() => { notify(`${selected.length} items handed over to Technician Lim`); setSelected([]) }}>Confirm handover ({selected.length} items)</Button>
      </Card>
    </div>
  </>
}

export function CollectorHistory() {
  const [tab, setTab] = useState('Submissions')
  const records: Record<string, string[][]> = {
    Submissions: [['SUB-0481', 'Michelle Lee', '4 items', '12 Nov · 4:34 PM', 'Completed'], ['SUB-0480', 'Jason Wong', '2 items', '12 Nov · 3:52 PM', 'Completed'], ['SUB-0479', 'Nur Aina', '1 item', '12 Nov · 3:41 PM', 'Completed']],
    Handovers: [['HOV-0182', 'Technician Lim', '3 items', '12 Nov · 4:42 PM', 'Handed Over'], ['HOV-0181', 'Technician Farah', '6 items', '12 Nov · 2:20 PM', 'Handed Over'], ['HOV-0180', 'Technician Kumar', '4 items', '11 Nov · 5:02 PM', 'Handed Over']],
    Rejections: [['REJ-0072', 'Anonymous', 'Hazardous/leaking', '12 Nov · 1:18 PM', 'Rejected'], ['REJ-0071', 'Siti Nur', 'Not e-waste', '11 Nov · 3:47 PM', 'Rejected'], ['REJ-0070', 'Arjun Patel', 'Too large', '11 Nov · 11:21 AM', 'Rejected']],
  }
  return <>
    <CollectorPageHeading title="History" description="Review your booth activity and custody records." right={<label className="date-filter"><CalendarDays /><select><option>Today, 12 Nov</option><option>Last 7 days</option><option>This month</option></select></label>} />
    <Card className="history-card"><Tabs tabs={['Submissions', 'Handovers', 'Rejections']} active={tab} onChange={setTab} /><div className="table-wrap"><table><thead><tr><th>Record ID</th><th>{tab === 'Submissions' ? 'User' : tab === 'Handovers' ? 'Technician' : 'User'}</th><th>{tab === 'Rejections' ? 'Reason' : 'Items'}</th><th>Date & time</th><th>Status</th><th /></tr></thead><tbody>{records[tab].map((record) => <tr key={record[0]}><td><strong>{record[0]}</strong></td><td>{record[1]}</td><td>{record[2]}</td><td>{record[3]}</td><td><StatusBadge>{record[4]}</StatusBadge></td><td><button className="icon-button"><ChevronRight /></button></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing 3 of 24 records</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
  </>
}
