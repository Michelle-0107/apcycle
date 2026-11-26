import { useState } from 'react'
import {
  AlertTriangle,
  AlertOctagon,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  Coins,
  Laptop,
  Recycle,
  Sparkles,
  User,
  Wrench,
  Weight,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { QRArt } from '../../../shared/components/QRCode'
import type { Classification } from '../types'
import { RadioCards } from '../components/RadioCards'
import { OutcomeFollowUp } from '../components/OutcomeFollowUp'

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
