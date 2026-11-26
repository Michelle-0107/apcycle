import { useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  FileText,
  Layers,
  PackageCheck,
  Plus,
  Weight,
  Upload,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { adminBatches } from '../data'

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
