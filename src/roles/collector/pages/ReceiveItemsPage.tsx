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
  const fieldLabel = 'flex flex-col gap-[7px]'
  const fieldCaption = 'text-[#475569] text-[13px] font-semibold'
  const fieldControlBase = 'w-full h-[44px] px-[10px] border border-[#CBD5E1] rounded-[8px] bg-[#fff] text-[14px]'
  const addItemBtnBase = 'w-full min-h-[49px] flex items-center justify-center gap-[7px] border border-dashed border-[#9bc6a2] rounded-[10px] text-[var(--primary)] bg-[#f7fcf8] text-[14px] font-semibold [&_svg]:w-[18px]'
  return <>
    <PageHeading variant="collector" title="Receive Items" description="Add each item they're handing over." onBack={onBack} backLabel="Back to Live Queue" />
    <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(260px,0.65fr)] max-[1020px]:grid-cols-1 gap-[18px] items-start">
      <div>
        <Card className="min-h-[68px] py-[10px] px-[14px] flex items-center gap-[11px] mb-[13px] max-[430px]:[&>.button]:text-[0px] max-[430px]:[&>.button]:w-10 max-[430px]:[&>.button]:p-0">
          <Avatar name={person.name} />
          <p className="flex-1 flex flex-col gap-1 m-0"><strong className="text-[14px]">{person.name}</strong><span className="text-[var(--muted)] text-[13px]">{anonymous ? 'No account · No reward points' : `${person.id} · ${person.role} · ${person.tier} tier`}</span></p>
          <Button variant="ghost" icon={<UserX size={16} />} onClick={() => setCancelSession(true)}>Cancel Session</Button>
        </Card>
        {rows.length === 0 && <Card className="flex flex-col items-center gap-[11px] py-9 px-6 border border-dashed border-[var(--border)] bg-[#F8FAFC] text-[var(--muted)] text-center [&_svg]:text-[#94A3B8]">
          <BoxSelect size={28} />
          <p className="m-0 flex flex-col gap-1"><strong className="text-[var(--text)] text-[15px]">No items added yet</strong><small className="text-[var(--muted)] text-[13px]">Add each item the visitor is handing over, one at a time.</small></p>
          <button className={`${addItemBtnBase} mt-[5px] max-w-[260px]`} onClick={() => setRows([{ id: Date.now(), category: '', quantity: 1, note: '' }])}><Plus /> Add item</button>
        </Card>}
        {rows.length > 0 && <>
          <div className="flex flex-col gap-[11px]">{rows.map((row, index) => <Card className="overflow-hidden" key={row.id}>
            <div className="min-h-[42px] px-[15px] flex justify-between items-center bg-[#f8faf9] border-b border-[var(--border)]"><span className="text-[14px] font-bold">Item {index + 1}</span>{rows.length > 1 && <button className="border-0 bg-transparent text-[var(--danger)] flex items-center gap-[5px] text-[13px] [&_svg]:w-[15px]" onClick={() => setRows(rows.filter((item) => item.id !== row.id))}><Trash2 /> Remove</button>}</div>
            <div className="item-entry-fields grid grid-cols-[minmax(170px,1.1fr)_150px_1.3fr] gap-3 p-[15px] max-[700px]:grid-cols-[1fr_130px] max-[430px]:grid-cols-1">
              <label className={fieldLabel}><span className={fieldCaption}>Category</span><select className={`${fieldControlBase} ${row.category === '' ? 'text-[#94A3B8]' : 'text-[var(--text)]'}`} value={row.category} onChange={(e) => update(row.id, { category: e.target.value })}><option value="" disabled>Select category...</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
              <label className={fieldLabel}><span className={fieldCaption}>Quantity</span><QuantityStepper value={row.quantity} onChange={(quantity) => update(row.id, { quantity })} /></label>
              <label className={`${fieldLabel} max-[700px]:col-span-full`}><span className={fieldCaption}>Note (optional)</span><input className={`${fieldControlBase} text-[var(--text)]`} placeholder="Condition, brand, model..." value={row.note} onChange={(e) => update(row.id, { note: e.target.value })} /></label>
            </div>
          </Card>)}</div>
          <button className={`${addItemBtnBase} mt-[11px]`} onClick={() => setRows([...rows, { id: Date.now(), category: '', quantity: 1, note: '' }])}><Plus /> Add another item</button>
        </>}
      </div>
      <Card className="sticky top-[92px] max-[1020px]:static max-[1020px]:order-2 p-5">
        <h3 className="text-[15px] mb-[17px]">Submission summary</h3>
        <div className="flex items-center gap-3 p-[14px] rounded-[9px] bg-[var(--primary-light)]"><span className="text-[30px] text-[var(--primary)] font-bold">{total}</span><p className="flex flex-col gap-[3px] m-0"><strong className="text-[14px]">Total items</strong><small className="text-[var(--muted)] text-[13px]">{validRows.length === 0 ? 'No items added yet' : `across ${validRows.length} ${validRows.length === 1 ? 'category' : 'categories'}`}</small></p></div>
        <div className="flex items-center gap-[10px] py-[11px] px-[14px] mt-[11px] rounded-[9px] text-[#92400E] bg-[#FFFBEB]"><Sparkles size={16} /><p className="flex flex-col gap-[2px] m-0"><strong className="text-[14px]">{anonymous ? 'No points — walk-in' : `+ ${estimatedPoints} pts`}</strong><small className="text-[#92610A] text-[12px]">{anonymous ? 'Visitor has no account to credit' : 'Estimated reward for this submission'}</small></p></div>
        <div className="my-[15px]">{validRows.map((row) => <div className="flex justify-between py-2 border-b border-[var(--border)] text-[13px]" key={row.id}><span className="text-[var(--muted)]">{row.category}</span><strong>× {row.quantity}</strong></div>)}</div>
        <div className="p-[13px] mb-[15px] rounded-[8px] bg-[#F1F5F9]"><Checkbox checked={policy} onChange={() => setPolicy(!policy)} label="User acknowledged non-returnable policy" /><p className="mt-[7px] mb-0 ml-[25px] text-[#475569] text-[13px] leading-[1.5]">Confirm the user understands that accepted items cannot be returned.</p></div>
        <Button size="lg" full disabled={!policy || rows.length === 0 || hasIncompleteRow} onClick={() => setConfirm(true)}>Register {total} items</Button>
      </Card>
    </div>
    <Modal open={confirm} title={`Register ${total} items?`} onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Review items</Button><Button onClick={() => onSubmit(total, validRows)}>Confirm & register</Button></>}><div className="flex gap-[13px] items-start"><span className="w-[43px] h-[43px] grid place-items-center text-[var(--primary)] bg-[var(--primary-light)] rounded-[10px] flex-none"><ClipboardList /></span><p className="text-[var(--muted)] text-[14px] leading-[1.65]">This will create {total} unique item records for {person.name} and generate a printable QR label for each item.</p></div></Modal>
    <Modal open={cancelSession} title="Cancel this session?" onClose={() => setCancelSession(false)} actions={<><Button variant="secondary" onClick={() => setCancelSession(false)}>Keep working</Button><Button variant="danger" onClick={() => { setCancelSession(false); onReject() }}>Cancel session</Button></>}>
      <div className="flex gap-[13px] items-start"><span className="w-[59px] h-[59px] mx-auto mb-[11px] grid place-items-center text-[var(--danger)] bg-[#feecec] rounded-full flex-none"><AlertTriangle /></span><p className="text-[var(--muted)] text-[14px] leading-[1.65]">This sends {person.anonymous ? 'this walk-in visitor' : person.name} back to the queue without saving any items entered so far. Use this if the visitor is unavailable or the handover can't continue.</p></div>
    </Modal>
  </>
}

export function SubmissionSuccess({ count, rows, onNext, notify, personName }: { count: number; rows: ReceiveRow[]; onNext: () => void; notify: (message: string) => void; personName: string }) {
  const labels = Array.from({ length: count }, (_, index) => ({ id: `APC-2026-${String(124 + index).padStart(5, '0')}`, category: rows[index % rows.length]?.category || 'Item' }))
  return <div className="max-w-[980px] mx-auto">
    <div className="text-center pt-[18px] pb-5"><span className="w-[72px] h-[72px] mx-auto mb-[15px] grid place-items-center rounded-full text-[var(--primary)] bg-[var(--primary-light)] [&_svg]:w-[34px] [&_svg]:h-[34px]"><ShieldCheck /></span><h2 className="text-[25px] mb-[7px]">{count} items registered</h2><p className="text-[var(--muted)] text-[14px]">{personName}'s submission is complete. Ready to serve the next visitor.</p></div>
    <div className="flex justify-center gap-[10px] mb-[23px] max-[700px]:flex-col-reverse"><Button size="lg" variant="secondary" icon={<Printer />} onClick={() => notify('All QR labels sent to booth printer')}>Print all labels</Button><Button size="lg" onClick={onNext}>Next in queue <ChevronRight /></Button></div>
    <div className="grid grid-cols-2 max-[700px]:grid-cols-1 gap-3">{labels.map((label) => <Card className="min-h-[124px] p-[14px] max-[430px]:p-[10px] flex items-center gap-[14px]" key={label.id}><div className="w-[92px] h-[92px] max-[430px]:w-[78px] max-[430px]:h-[78px] p-[7px] border border-[var(--border)] rounded-[7px] flex-none"><QRArt /></div><span className="flex-1 flex flex-col gap-[7px]"><strong className="text-[14px]">{label.id}</strong><small className="text-[var(--muted)] text-[13px]">{label.category}</small></span><StatusBadge>Registered</StatusBadge></Card>)}</div>
  </div>
}
