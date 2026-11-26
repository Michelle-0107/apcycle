import { useState } from 'react'
import {
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Plus,
  Printer,
  ScanLine,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserX,
  Trash2,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Checkbox } from '../../../shared/components/Checkbox'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Avatar } from '../../../shared/components/Avatar'
import { Modal } from '../../../shared/components/Modal'
import { QRArt } from '../../../shared/components/QRCode'
import { Tabs } from '../../../shared/components/Tabs'
import { CollectorPageHeading } from '../components/CollectorPageHeading'
import { RejectionModal } from '../components/RejectionModal'
import type { ReceiveRow } from '../types'
import { QuantityStepper } from '../components/QuantityStepper'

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
