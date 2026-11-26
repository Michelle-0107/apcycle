import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Cable,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Laptop,
  MapPin,
  MousePointer2,
  Recycle,
  Smartphone,
  Tablet,
  Zap,
} from 'lucide-react'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { PageHeading } from '../../../shared/components/PageHeading'

export function GuideScreen() {
  const [open, setOpen] = useState('How to prepare your device')
  const accepted = [{ n: 'Phones', i: Smartphone, t: 'Wipe data first' }, { n: 'Laptops', i: Laptop, t: 'Include charger if any' }, { n: 'Batteries', i: Zap, t: 'Tape terminals' }, { n: 'Chargers & cables', i: Cable, t: '' }, { n: 'Accessories', i: MousePointer2, t: '' }, { n: 'Tablets', i: Tablet, t: 'Wipe data first' }]
  const today = new Date().getDay()
  const booths: [string, string, number[]][] = [['Booth A – Block E', 'Mon–Fri · 10:00–17:00', [1, 2, 3, 4, 5]], ['Booth B – Atrium', 'Tue & Thu · 11:00–16:00', [2, 4]], ['Booth C – Library', 'Wed · 12:00–18:00', [3]]]
  const accordions: Record<string, ReactNode> = {
    'How to prepare your device': <ol><li>Back up and securely wipe all personal data.</li><li>Remove your SIM and memory cards.</li><li>Tape exposed battery terminals before drop-off.</li></ol>,
    'Battery safety': <p>Place loose batteries in a clear bag and tape both terminals. Tell a collector immediately if a battery is hot, leaking, or swollen.</p>,
    'What happens to my item': <div className="lifecycle"><span>Drop off</span><ChevronRight /><span>Assess</span><ChevronRight /><span>Repair / Reuse</span><ChevronRight /><span>Recycle</span></div>,
  }
  return <>
    <PageHeading title="Disposal Guide" />
    <div className="policy-banner"><AlertTriangle /><div><strong>Non-returnable drop-off policy</strong><p>Once your item is accepted by a collector, it cannot be returned under any circumstances. Back up your data before handover.</p></div></div>
    <div className="guide-grid">
      <div>
        <h3 className="content-title">Accepted items</h3><div className="accepted-grid">{accepted.map(({ n, i: Icon, t }) => <Card key={n} className={t ? '' : 'accepted--bare'}><span><Icon /></span><div><strong>{n}</strong>{t && <small>{t}</small>}</div></Card>)}</div>
      </div>
      <Card className="not-accepted"><h3>Not accepted</h3><ul><li>Non-electronic household items</li><li>Leaking or swollen batteries brought unsealed</li><li>Large appliances and white goods</li><li>Medical equipment or contaminated devices</li><li>Loose fluorescent lamps</li></ul></Card>
    </div>
    <div className="guide-lower">
      <div><h3 className="content-title">Prepare for drop-off</h3><div className="accordion">{Object.entries(accordions).map(([title, content]) => <div className={open === title ? 'open' : ''} key={title}><button onClick={() => setOpen(open === title ? '' : title)}><span>{title}</span>{open === title ? <ChevronUp /> : <ChevronDown />}</button>{open === title && <div className="accordion-content">{content}</div>}</div>)}</div></div>
      <div><h3 className="content-title">Booths & opening hours</h3><div className="booth-list">{booths.map(([name, hours, days]) => <Card key={name} className={days.includes(today) ? '' : 'booth--closed'}><span><MapPin /></span><div><strong>{name}</strong><small>{hours}</small></div>{days.includes(today) ? <StatusBadge>Open</StatusBadge> : <span className="booth-closed-pill">Closed</span>}</Card>)}</div></div>
    </div>
  </>
}
