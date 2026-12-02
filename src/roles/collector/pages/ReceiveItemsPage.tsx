import { useState } from 'react'
import {
  AlertTriangle,
  BoxSelect,
  ChevronRight,
  ClipboardList,
  Sparkles,
  Plus,
  Printer,
  ShieldCheck,
  UserX,
  Trash2,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Checkbox } from '@/shared/components/Checkbox'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Avatar } from '@/shared/components/Avatar'
import { Modal } from '@/shared/components/Modal'
import { QRArt } from '@/shared/components/QRCode'
import { PageHeading } from '@/shared/components/PageHeading'
import type { ReceiveRow, QueuePerson } from '../types'
import { QuantityStepper } from '../components/QuantityStepper'

export function ReceivingForm({
  onSubmit,
  onBack,
  onReject,
  person,
}: {
  onSubmit: (count: number, rows: ReceiveRow[]) => void
  onBack: () => void
  onReject: () => void
  person: QueuePerson
}) {
  const anonymous = !!person.anonymous
  const [rows, setRows] = useState<ReceiveRow[]>([])
  const [policy, setPolicy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [cancelSession, setCancelSession] = useState(false)
  const categories = ['Mobile Phone', 'Laptop', 'Battery', 'Charger/Cable', 'Computer Accessory', 'Tablet', 'Other']
  const validRows = rows.filter((row) => row.category !== '')
  const total = validRows.reduce((sum, row) => sum + row.quantity, 0)
  const estimatedPoints = anonymous ? 0 : total * 30
  const hasIncompleteRow = rows.some((row) => row.category === '')
  const update = (id: number, patch: Partial<ReceiveRow>) => setRows(rows.map((row) => row.id === id ? { ...row, ...patch } : row))
  return <>
    <PageHeading variant="collector" title="Receive Items" description="Add each item they're handing over." onBack={onBack} backLabel="Back to Live Queue" />
    <div className="receiving-layout">
      <div>
        <Card className="user-summary-strip">
          <Avatar name={person.name} />
          <p><strong>{person.name}</strong><span>{anonymous ? 'No account · No reward points' : `${person.id} · ${person.role} · ${person.tier} tier`}</span></p>
          <Button variant="ghost" icon={<UserX size={16} />} onClick={() => setCancelSession(true)}>Cancel Session</Button>
        </Card>
        {rows.length === 0 && <Card className="item-entry-empty">
          <BoxSelect size={28} />
          <p><strong>No items added yet</strong><small>Add each item the visitor is handing over, one at a time.</small></p>
          <button className="add-item-button" onClick={() => setRows([{ id: Date.now(), category: '', quantity: 1, note: '' }])}><Plus /> Add item</button>
        </Card>}
        {rows.length > 0 && <>
          <div className="flex flex-col gap-[11px]">{rows.map((row, index) => <Card className="overflow-hidden" key={row.id}>
            <div className="item-entry-head"><span>Item {index + 1}</span>{rows.length > 1 && <button onClick={() => setRows(rows.filter((item) => item.id !== row.id))}><Trash2 /> Remove</button>}</div>
            <div className="item-entry-fields"><label><span>Category</span><select className={row.category === '' ? 'select-placeholder' : ''} value={row.category} onChange={(e) => update(row.id, { category: e.target.value })}><option value="" disabled>Select category...</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><label><span>Quantity</span><QuantityStepper value={row.quantity} onChange={(quantity) => update(row.id, { quantity })} /></label><label className="entry-note"><span>Note (optional)</span><input placeholder="Condition, brand, model..." value={row.note} onChange={(e) => update(row.id, { note: e.target.value })} /></label></div>
          </Card>)}</div>
          <button className="add-item-button" onClick={() => setRows([...rows, { id: Date.now(), category: '', quantity: 1, note: '' }])}><Plus /> Add another item</button>
        </>}
      </div>
      <Card className="submission-summary">
        <h3>Submission summary</h3>
        <div className="total-count"><span>{total}</span><p><strong>Total items</strong><small>{validRows.length === 0 ? 'No items added yet' : `across ${validRows.length} ${validRows.length === 1 ? 'category' : 'categories'}`}</small></p></div>
        <div className="points-estimate"><Sparkles size={16} /><p><strong>{anonymous ? 'No points — walk-in' : `+ ${estimatedPoints} pts`}</strong><small>{anonymous ? 'Visitor has no account to credit' : 'Estimated reward for this submission'}</small></p></div>
        <div className="summary-lines">{validRows.map((row) => <div key={row.id}><span>{row.category}</span><strong>× {row.quantity}</strong></div>)}</div>
        <div className="policy-check"><Checkbox checked={policy} onChange={() => setPolicy(!policy)} label="User acknowledged non-returnable policy" /><p>Confirm the user understands that accepted items cannot be returned.</p></div>
        <Button size="lg" full disabled={!policy || rows.length === 0 || hasIncompleteRow} onClick={() => setConfirm(true)}>Register {total} items</Button>
      </Card>
    </div>
    <Modal open={confirm} title={`Register ${total} items?`} onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Review items</Button><Button onClick={() => onSubmit(total, validRows)}>Confirm & register</Button></>}><div className="register-confirm"><span><ClipboardList /></span><p>This will create {total} unique item records for {person.name} and generate a printable QR label for each item.</p></div></Modal>
    <Modal open={cancelSession} title="Cancel this session?" onClose={() => setCancelSession(false)} actions={<><Button variant="secondary" onClick={() => setCancelSession(false)}>Keep working</Button><Button variant="danger" onClick={() => { setCancelSession(false); onReject() }}>Cancel session</Button></>}>
      <div className="register-confirm"><span className="rejection-warning"><AlertTriangle /></span><p>This sends {person.anonymous ? 'this walk-in visitor' : person.name} back to the queue without saving any items entered so far. Use this if the visitor is unavailable or the handover can't continue.</p></div>
    </Modal>
  </>
}

export function SubmissionSuccess({ count, rows, onNext, notify, personName }: { count: number; rows: ReceiveRow[]; onNext: () => void; notify: (message: string) => void; personName: string }) {
  const labels = Array.from({ length: count }, (_, index) => ({ id: `APC-2026-${String(124 + index).padStart(5, '0')}`, category: rows[index % rows.length]?.category || 'Item' }))
  return <div className="max-w-[980px] mx-auto">
    <div className="success-hero"><span><ShieldCheck /></span><h2>{count} items registered</h2><p>{personName}'s submission is complete. Ready to serve the next visitor.</p></div>
    <div className="success-actions"><Button size="lg" variant="secondary" icon={<Printer />} onClick={() => notify('All QR labels sent to booth printer')}>Print all labels</Button><Button size="lg" onClick={onNext}>Next in queue <ChevronRight /></Button></div>
    <div className="label-grid">{labels.map((label) => <Card className="qr-label" key={label.id}><div><QRArt /></div><span><strong>{label.id}</strong><small>{label.category}</small></span><StatusBadge>Registered</StatusBadge></Card>)}</div>
  </div>
}
