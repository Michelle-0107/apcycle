import { useState } from 'react'
import {
  AlertTriangle,
  AlertOctagon,
  Building2,
  CheckCircle2,
  Layers,
  Recycle,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import type { Classification } from '../types'

const TITLE_ROW = 'flex gap-[11px] items-center pb-4 mb-4 border-b border-[var(--border)]'
const TITLE_ICON = 'w-[41px] h-[41px] grid place-items-center rounded-[9px]'
const INPUT_FIELD = 'h-10 px-[10px] border border-[#CBD5E1] rounded-[8px] text-[var(--text)] bg-[#fff] text-[13px]'
const FIELD_LABEL = 'flex flex-col gap-[7px] text-[#334155] text-[14px] text-left mb-3'
const FIELD_SPAN = 'text-[#475569] text-[13px] font-semibold'

export function OutcomeFollowUp({ classification, notify, setClassification }: { classification: Classification; notify: (message: string) => void; setClassification: (value: Classification) => void }) {
  const [updates, setUpdates] = useState(['Initial inspection complete, replacement battery ordered.'])
  const [newUpdate, setNewUpdate] = useState('')
  if (classification === 'Reusable') {
    return (
      <Card className="p-5">
        <div className={TITLE_ROW}>
          <span className={`${TITLE_ICON} text-[var(--primary)] bg-[var(--primary-light)]`}><Building2 /></span>
          <div>
            <h3 className="text-[15px] m-0 mb-1">Reuse allocation</h3>
            <p className="text-[var(--muted)] text-[13px] m-0">Assign this ready-to-use item to a new recipient.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 max-[700px]:grid-cols-1 gap-3 mb-[15px]">
          <label className="flex flex-col gap-[6px]">
            <span className={FIELD_SPAN}>Allocate to</span>
            <select className={INPUT_FIELD}><option>Department</option><option>Student club</option><option>Individual</option></select>
          </label>
          <label className="flex flex-col gap-[6px]">
            <span className={FIELD_SPAN}>Recipient name</span>
            <input className={INPUT_FIELD} placeholder="e.g. School of Computing" />
          </label>
          <label className="flex flex-col gap-[6px]">
            <span className={FIELD_SPAN}>Purpose</span>
            <input className={INPUT_FIELD} placeholder="Teaching, event, student use..." />
          </label>
          <label className="flex flex-col gap-[6px]">
            <span className={FIELD_SPAN}>Allocation date</span>
            <input className={INPUT_FIELD} type="date" defaultValue="2025-11-14" />
          </label>
        </div>
        <Button onClick={() => notify('Reuse allocation saved')}>Save allocation</Button>
      </Card>
    )
  }
  if (classification === 'Repairable') {
    return (
      <Card className="p-5">
        <div className={TITLE_ROW}>
          <span className={`${TITLE_ICON} text-[var(--primary)] bg-[var(--primary-light)]`}><Wrench /></span>
          <div>
            <h3 className="text-[15px] m-0 mb-1">Repair tracker</h3>
            <p className="text-[var(--muted)] text-[13px] m-0">Document progress until the item is ready for reuse.</p>
          </div>
        </div>
        <div className="repair-updates mb-[13px] [&>div]:flex [&>div]:items-start [&>div]:gap-3 [&>div]:min-h-0 [&>div]:pb-[14px] [&_i]:w-7 [&_i]:h-7 [&_i]:flex-none [&_i]:border-2 [&_i]:border-[#CBD5E1] [&_i]:bg-[#fff] [&_i]:text-[var(--board)] [&_i]:font-bold [&_strong]:text-[15px]">
          {updates.map((update, index) => (
            <div className="flex" key={update}>
              <i className="grid place-items-center rounded-full text-[13px] not-italic">{index + 1}</i>
              <p className="flex flex-col gap-1 mt-[2px] mb-0">
                <strong>{update}</strong>
                <small className="text-[var(--muted)] text-[13px]">Technician Lim · Today, 10:{20 + index * 8}</small>
              </p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_auto] max-[430px]:grid-cols-1 gap-2 mb-[14px]">
          <input className={INPUT_FIELD} placeholder="Add a repair progress note..." value={newUpdate} onChange={(e) => setNewUpdate(e.target.value)} />
          <Button variant="secondary" onClick={() => { if (newUpdate) { setUpdates([...updates, newUpdate]); setNewUpdate('') } }}>Add update</Button>
        </div>
        <div className="flex max-[700px]:flex-col gap-[9px] [&_.button]:flex-1">
          <Button onClick={() => { setClassification('Reusable'); notify('Repair successful, continue with allocation') }} icon={<CheckCircle2 />}>Mark repair successful</Button>
          <Button variant="danger" onClick={() => { setClassification('Recyclable'); notify('Repair failed, item moved to Recyclable') }} icon={<RotateCcw />}>Mark repair failed</Button>
        </div>
      </Card>
    )
  }
  if (classification === 'Recyclable') {
    return (
      <Card className="p-5">
        <div className={TITLE_ROW}>
          <span className={`${TITLE_ICON} text-[var(--primary)] bg-[var(--primary-light)]`}><Recycle /></span>
          <div>
            <h3 className="text-[15px] m-0 mb-1">Add to recycling batch</h3>
            <p className="text-[var(--muted)] text-[13px] m-0">Group this item for certified recycling pickup.</p>
          </div>
        </div>
        <label className={FIELD_LABEL}>
          <span className={FIELD_SPAN}>Open batch</span>
          <select className="w-full h-[44px] px-[10px] border border-[#CBD5E1] rounded-[8px] text-[var(--text)] bg-[#fff] text-[14px]">
            <option>BAT-2026-018 · Small electronics · 24 items</option>
            <option>BAT-2026-021 · Mixed devices · 11 items</option>
            <option>Create a new batch</option>
          </select>
        </label>
        <div className="p-3 my-3 flex items-center gap-[10px] rounded-[8px] bg-[#f6f9f7] [&_svg]:text-[var(--accent)]">
          <Layers />
          <div className="flex flex-col gap-[3px]">
            <strong className="text-[13px]">BAT-2026-018</strong>
            <span className="text-[var(--muted)] text-[13px]">Estimated batch weight after adding: 18.9 kg</span>
          </div>
        </div>
        <Button onClick={() => notify('Item added to recycling batch BAT-2026-018')}>Confirm batch assignment</Button>
      </Card>
    )
  }
  return (
    <Card className="p-5">
      <div className={TITLE_ROW}>
        <span className={`${TITLE_ICON} text-[var(--danger)] bg-[#fde7e7]`}><AlertOctagon /></span>
        <div>
          <h3 className="text-[15px] m-0 mb-1">Not accepted details</h3>
          <p className="text-[var(--muted)] text-[13px] m-0">Record why the item cannot enter the recovery process.</p>
        </div>
      </div>
      <label className={FIELD_LABEL}>
        <span className={FIELD_SPAN}>Reason</span>
        <select className="w-full h-[44px] px-[10px] border border-[#CBD5E1] rounded-[8px] text-[var(--text)] bg-[#fff] text-[14px]">
          <option>Hazardous or leaking battery</option>
          <option>Not an electronic item</option>
          <option>Item exceeds accepted size</option>
          <option>Contaminated device</option>
        </select>
      </label>
      <label className={FIELD_LABEL}>
        <span className={FIELD_SPAN}>Assessment notes</span>
        <textarea className="min-h-[80px] resize-y p-[11px] border border-[#CBD5E1] rounded-[8px] text-[14px]" placeholder="Document the reason and condition..." />
      </label>
      <div className="flex items-center gap-2 p-[11px] mt-3 rounded-[8px] text-[var(--danger)] bg-[#fff0f0] text-[13px] font-semibold [&_svg]:w-4">
        <AlertTriangle /> User will be notified that this item cannot be returned.
      </div>
    </Card>
  )
}
