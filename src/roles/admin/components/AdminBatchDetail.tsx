import { useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  FileText,
  Layers,
  PackageCheck,
  Plus,
  Upload,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { adminBatches } from '../data'

export function AdminBatchDetail({ batch, onBack, notify }: { batch: typeof adminBatches[number]; onBack: () => void; notify: (message: string) => void }) {
  const stepMap: Record<string, number> = { Open: 0, Scheduled: 1, 'Picked Up': 2, Completed: 3 }
  const [step, setStep] = useState(stepMap[batch.status])
  const [file, setFile] = useState('')
  const steps = ['Open', 'Scheduled', 'Picked Up', 'Completed']
  const cardHeadCls =
    'admin-card-head min-h-[61px] py-[14px] px-[17px] flex items-center justify-between gap-3 border-b border-[var(--border)] [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0'
  const panelTitleCls =
    'flex gap-[11px] items-center pb-[15px] border-b border-[var(--border)] [&>span]:w-[39px] [&>span]:h-[39px] [&>span]:grid [&>span]:place-items-center [&>span]:rounded-[9px] [&>span]:text-[var(--primary)] [&>span]:bg-[var(--primary-light)] [&_h3]:text-[15px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0'
  const fieldClass = 'flex flex-col gap-[7px] text-[#334155] text-[14px] text-left'
  const fieldCaptionClass = 'text-[#475569] text-[13px] font-semibold'
  const selectClass = 'w-full h-[44px] px-[10px] border border-[#CBD5E1] rounded-[8px] text-[var(--text)] bg-[#fff] text-[14px]'
  const textareaClass = 'min-h-[80px] resize-y p-[11px] border border-[#CBD5E1] rounded-[8px] text-[14px]'
  return <>
    <button className="back-link mb-6" onClick={onBack}><ChevronLeft /> Back to batches</button>
    <div className="flex justify-between items-center mb-[18px] [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0 [&_p]:mb-[3px] [&_h2]:text-[22px] [&_h2]:m-0"><div><p>{batch.code}</p><h2>Mixed electronics recycling batch</h2></div><StatusBadge>{steps[step]}</StatusBadge></div>
    <Card className="admin-stepper py-[17px] px-[25px] flex items-center mb-4 max-[760px]:overflow-x-auto max-[760px]:p-[14px]">{steps.map((label, index) => <div className="flex-1 flex items-center relative max-[760px]:min-w-[135px]" key={label}><span className={`w-[30px] h-[30px] grid place-items-center z-[1] rounded-full text-[13px] font-bold [&_svg]:w-[13px] ${index <= step ? 'text-[#fff] bg-[var(--primary)]' : 'text-[var(--muted)] bg-[#e8ebe9]'}`}>{index < step ? <Check /> : index + 1}</span><strong className={`ml-[7px] text-[13px] ${index <= step ? 'text-[var(--primary)]' : 'text-[var(--muted)]'}`}>{label}</strong>{index < steps.length - 1 && <i className={`h-[2px] flex-1 mx-[10px] ${index <= step ? 'bg-[#9ccb9f]' : 'bg-[var(--border)]'}`} />}</div>)}</Card>
    <div className="batch-admin-layout grid grid-cols-[minmax(0,1.4fr)_minmax(300px,0.6fr)] gap-4 items-start max-[1050px]:grid-cols-1 [&>div]:flex [&>div]:flex-col [&>div]:gap-4"><div>
      <Card className="overflow-hidden [&_.icon-button]:text-[var(--danger)]"><div className={cardHeadCls}><div><h3>Batch items</h3><p>{batch.count} verified recyclable items · estimated {batch.weight}</p></div><Button size="sm" icon={<Plus />}>Add items</Button></div><div className="table-wrap"><table><thead><tr><th>Item ID</th><th>Category</th><th>Weight</th><th>Assessed by</th><th /></tr></thead><tbody>{[['APC-2026-00094', 'Computer Accessory', '0.8 kg'], ['APC-2026-00089', 'Tablet', '0.5 kg'], ['APC-2026-00072', 'Networking device', '0.4 kg'], ['APC-2026-00068', 'Mobile Phone', '0.2 kg']].map(([id, category, weight]) => <tr key={id}><td><strong>{id}</strong></td><td>{category}</td><td>{weight}</td><td>Technician Lim</td><td><button className="icon-button"><Trash2 /></button></td></tr>)}</tbody></table></div></Card>
      <Card className="batch-activity overflow-hidden pb-[15px]"><div className={cardHeadCls}><div><h3>Activity timeline</h3><p>Complete batch audit trail</p></div></div><div className="timeline [&>div]:grid [&>div]:relative [&>div]:before:content-[''] [&>div]:before:absolute [&>div:last-child]:before:hidden [&_i]:z-[1] [&>div>span]:flex [&>div>span]:flex-col">{['Batch created by Admin Sarah', '24 recyclable items added', ...(step >= 1 ? ['Pickup scheduled with GreenTech Recycling'] : []), ...(step >= 2 ? ['Pickup confirmed by Ahmad'] : []), ...(step >= 3 ? ['Proof of recycling recorded'] : [])].map((event, index, arr) => <div className={index === arr.length - 1 ? 'current' : ''} key={event}><i>{index === arr.length - 1 ? <Layers /> : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{index === 0 ? '10 Nov · 9:14 AM' : `${11 + index} Nov · 2:30 PM`}</small></span></div>)}</div></Card>
    </div><Card className="sticky top-[90px] max-[1050px]:static p-[18px] flex flex-col gap-[14px]">
      {step === 0 && <><div className={panelTitleCls}><span><CalendarDays /></span><div><h3>Schedule pickup</h3><p>Assign an approved recycling partner.</p></div></div><label className={fieldClass}><span className={fieldCaptionClass}>Recycler name</span><select className={selectClass}><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></label><Field label="Contact person" defaultValue="Nadia Hassan · +60 12-345 6789" /><Field label="Pickup date & time" type="datetime-local" defaultValue="2025-11-18T10:30" /><Button full onClick={() => { setStep(1); notify('Pickup scheduled') }}>Schedule pickup</Button></>}
      {step === 1 && <><div className={panelTitleCls}><span><PackageCheck /></span><div><h3>Confirm pickup</h3><p>Record the physical handover.</p></div></div><Field label="Actual total weight (kg)" type="number" defaultValue="17.8" /><Field label="Handover person" defaultValue="Ahmad Rahman" /><label className={fieldClass}><span className={fieldCaptionClass}>Handover notes</span><textarea className={textareaClass} placeholder="Vehicle, seal, or collection notes..." /></label><Button full onClick={() => { setStep(2); notify('Pickup confirmed') }}>Confirm pickup</Button></>}
      {step >= 2 && <><div className={panelTitleCls}><span><FileText /></span><div><h3>{step === 3 ? 'Recycling proof' : 'Record outcome'}</h3><p>Attach evidence from the recycling partner.</p></div></div><label className={fieldClass}><span className={fieldCaptionClass}>Outcome notes</span><textarea className={textareaClass} defaultValue={step === 3 ? 'All materials processed in accordance with certified recycling standards.' : ''} placeholder="Processing outcome and recovered materials..." /></label><label className="min-h-[125px] p-[18px] flex items-center justify-center flex-col gap-[6px] border-[1.5px] border-dashed border-[#a9c9ae] rounded-[10px] text-[var(--primary)] bg-[#f7fcf8] cursor-pointer text-center [&_input]:hidden [&_svg]:w-7 [&_svg]:h-7 [&_strong]:text-[13px] [&_span]:text-[var(--muted)] [&_span]:text-[13px]"><input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0]?.name || 'proof-of-recycling.pdf')} /><Upload /><strong>Drop PDF or image here</strong><span>or click to browse · Max 10 MB</span></label>{file && <div className="p-[10px] flex items-center gap-[9px] border border-[var(--border)] rounded-[8px] [&>svg]:text-[var(--danger)] [&_p]:flex-1 [&_p]:flex [&_p]:flex-col [&_p]:gap-[3px] [&_p]:m-0 [&_strong]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:text-[13px]"><FileText /><p><strong>{file}</strong><small>1.8 MB · Ready to upload</small></p><button className="icon-button" onClick={() => setFile('')}><X /></button></div>}{step === 2 && <Button full disabled={!file} onClick={() => { setStep(3); notify('Batch completed with recycling proof') }}>Complete batch</Button>}</>}
    </Card></div>
  </>
}
