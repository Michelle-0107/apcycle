import { useState } from 'react'
import {
  AlertTriangle,
  AlertOctagon,
  Building2,
  CheckCircle2,
  Layers,
  Recycle,
  RotateCcw,
  User,
  Wrench,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import type { Classification } from '../types'

export function OutcomeFollowUp({ classification, notify, setClassification }: { classification: Classification; notify: (message: string) => void; setClassification: (value: Classification) => void }) {
  const [updates, setUpdates] = useState(['Initial inspection complete, replacement battery ordered.'])
  const [newUpdate, setNewUpdate] = useState('')
  if (classification === 'Reusable') return <Card className="follow-up-panel reusable-panel"><div className="follow-up-title"><span><Building2 /></span><div><h3>Reuse allocation</h3><p>Assign this ready-to-use item to a new recipient.</p></div></div><div className="follow-up-form"><label><span>Allocate to</span><select><option>Department</option><option>Student club</option><option>Individual</option></select></label><label><span>Recipient name</span><input placeholder="e.g. School of Computing" /></label><label><span>Purpose</span><input placeholder="Teaching, event, student use..." /></label><label><span>Allocation date</span><input type="date" defaultValue="2025-11-14" /></label></div><Button onClick={() => notify('Reuse allocation saved')}>Save allocation</Button></Card>
  if (classification === 'Repairable') return <Card className="follow-up-panel repair-panel"><div className="follow-up-title"><span><Wrench /></span><div><h3>Repair tracker</h3><p>Document progress until the item is ready for reuse.</p></div></div><div className="repair-updates">{updates.map((update, index) => <div key={update}><i>{index + 1}</i><p><strong>{update}</strong><small>Technician Lim · Today, 10:{20 + index * 8}</small></p></div>)}</div><div className="add-update"><input placeholder="Add a repair progress note..." value={newUpdate} onChange={(e) => setNewUpdate(e.target.value)} /><Button variant="secondary" onClick={() => { if (newUpdate) { setUpdates([...updates, newUpdate]); setNewUpdate('') } }}>Add update</Button></div><div className="repair-actions"><Button onClick={() => { setClassification('Reusable'); notify('Repair successful, continue with allocation') }} icon={<CheckCircle2 />}>Mark repair successful</Button><Button variant="danger" onClick={() => { setClassification('Recyclable'); notify('Repair failed, item moved to Recyclable') }} icon={<RotateCcw />}>Mark repair failed</Button></div></Card>
  if (classification === 'Recyclable') return <Card className="follow-up-panel recycle-panel"><div className="follow-up-title"><span><Recycle /></span><div><h3>Add to recycling batch</h3><p>Group this item for certified recycling pickup.</p></div></div><label className="collector-field"><span>Open batch</span><select><option>BAT-2026-018 · Small electronics · 24 items</option><option>BAT-2026-021 · Mixed devices · 11 items</option><option>Create a new batch</option></select></label><div className="batch-preview"><Layers /><div><strong>BAT-2026-018</strong><span>Estimated batch weight after adding: 18.9 kg</span></div></div><Button onClick={() => notify('Item added to recycling batch BAT-2026-018')}>Confirm batch assignment</Button></Card>
  return <Card className="follow-up-panel rejected-panel"><div className="follow-up-title"><span><AlertOctagon /></span><div><h3>Not accepted details</h3><p>Record why the item cannot enter the recovery process.</p></div></div><label className="collector-field"><span>Reason</span><select><option>Hazardous or leaking battery</option><option>Not an electronic item</option><option>Item exceeds accepted size</option><option>Contaminated device</option></select></label><label className="collector-field"><span>Assessment notes</span><textarea placeholder="Document the reason and condition..." /></label><div className="nonreturn-notice"><AlertTriangle /> User will be notified that this item cannot be returned.</div></Card>
}
