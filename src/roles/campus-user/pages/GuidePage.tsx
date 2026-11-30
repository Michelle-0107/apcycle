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
  type LucideIcon,
} from 'lucide-react'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Modal } from '../../../shared/components/Modal'
import { Button } from '../../../shared/components/Button'

interface CategoryDetail {
  icon: LucideIcon
  included: string[]
  excluded: string[]
  prep: string[]
}

const CATEGORY_DETAILS: Record<string, CategoryDetail> = {
  Phones: {
    icon: Smartphone,
    included: ['Smartphones (any condition)', 'Basic/feature phones', 'Phone SIM trays (left in device)'],
    excluded: ['Plain plastic/silicone phone cases without electronics', 'Phones that are wet or actively leaking chemicals'],
    prep: ['Sign out of iCloud/Google account', 'Factory reset the device', 'Remove SIM and SD cards', 'Back up any photos or files you want to keep'],
  },
  Laptops: {
    icon: Laptop,
    included: ['Laptops and notebooks (any condition)', 'Original charger/power brick, if you still have it'],
    excluded: ['Laptop bags or sleeves (no electronics)', 'Swollen or physically damaged batteries left inside — flag to a collector first'],
    prep: ['Sign out of iCloud/Google/Microsoft accounts', 'Factory reset or securely wipe the drive', 'Remove SIM/SD cards if present', 'Unpair Bluetooth accessories'],
  },
  Batteries: {
    icon: Zap,
    included: ['Power banks', 'Laptop batteries', 'Camera batteries', 'AA/AAA household batteries'],
    excluded: ['Swollen, leaking, or visibly damaged batteries dropped in loose/unsealed', 'Batteries taped to or still inside a device without warning a collector'],
    prep: ['Tape both terminals of loose batteries', 'Place in a clear bag so collectors can see them', 'Do not drop swollen/leaking batteries directly into standard bins — hand them to a collector in person'],
  },
  'Chargers & cables': {
    icon: Cable,
    included: ['Phone/laptop charging bricks', 'USB-A, USB-C, Lightning and micro-USB cables', 'Power strips and extension cords'],
    excluded: ['Cables cut or spliced for parts', 'Chargers with exposed, frayed wiring — hand these to a collector directly rather than leaving in a bin'],
    prep: ['Coil cables neatly to avoid tangling', 'Bundle a charger with its matching device if dropping off together'],
  },
  Accessories: {
    icon: MousePointer2,
    included: ['Wired/wireless earphones', 'Mice', 'Keyboards', 'USB flash drives', 'External hard drives', 'Routers'],
    excluded: ['Plain plastic/silicone phone cases without electronics', 'Non-electronic bags, straps, or stands'],
    prep: ['Wipe personal data from flash drives and external hard drives', 'Remove batteries from wireless mice/keyboards if removable', 'Reset routers to factory settings'],
  },
  Tablets: {
    icon: Tablet,
    included: ['Tablets and e-readers (any condition)', 'Tablet styluses/pens'],
    excluded: ['Plain cases or screen protectors without electronics', 'Tablets that are wet or actively leaking chemicals'],
    prep: ['Sign out of iCloud/Google account', 'Factory reset device', 'Remove SIM/SD cards', 'Back up any photos or files you want to keep'],
  },
}

export function GuideScreen() {
  const [open, setOpen] = useState('How to prepare your device')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const accepted = [{ n: 'Phones', i: Smartphone, t: 'Wipe data first' }, { n: 'Laptops', i: Laptop, t: 'Include charger if any' }, { n: 'Batteries', i: Zap, t: 'Tape terminals' }, { n: 'Chargers & cables', i: Cable, t: '' }, { n: 'Accessories', i: MousePointer2, t: '' }, { n: 'Tablets', i: Tablet, t: 'Wipe data first' }]
  const today = new Date().getDay()
  const booths: [string, string, number[]][] = [['Booth A – Block E', 'Mon–Fri · 10:00–17:00', [1, 2, 3, 4, 5]], ['Booth B – Atrium', 'Tue & Thu · 11:00–16:00', [2, 4]], ['Booth C – Library', 'Wed · 12:00–18:00', [3]]]
  const accordions: Record<string, ReactNode> = {
    'How to prepare your device': <ol><li>Back up and securely wipe all personal data.</li><li>Remove your SIM and memory cards.</li><li>Tape exposed battery terminals before drop-off.</li></ol>,
    'Battery safety': <p>Place loose batteries in a clear bag and tape both terminals. Tell a collector immediately if a battery is hot, leaking, or swollen.</p>,
    'What happens to my item': <div className="lifecycle"><span>Drop off</span><ChevronRight /><span>Assess</span><ChevronRight /><span>Repair / Reuse</span><ChevronRight /><span>Recycle</span></div>,
  }
  const detail = activeCategory ? CATEGORY_DETAILS[activeCategory] : null
  const DetailIcon = detail?.icon
  return <>
    <PageHeading title="Disposal Guide" />
    <div className="policy-banner"><AlertTriangle /><div><strong>Non-returnable drop-off policy</strong><p>Once your item is accepted by a collector, it cannot be returned under any circumstances. Back up your data before handover.</p></div></div>
    <div className="guide-grid">
      <div>
        <h3 className="content-title">Accepted items</h3>
        <div className="accepted-grid">{accepted.map(({ n, i: Icon, t }) => <Card key={n} className={`accepted-card ${t ? '' : 'accepted--bare'}`}>
          <button type="button" className="accepted-card-trigger" onClick={() => setActiveCategory(n)} aria-haspopup="dialog">
            <span><Icon /></span>
            <div><strong>{n}</strong>{t && <small>{t}</small>}</div>
            <ChevronRight className="accepted-card-chevron" size={18} />
          </button>
        </Card>)}</div>
      </div>
      <Card className="not-accepted"><h3>Not accepted</h3><ul><li>Non-electronic household items</li><li>Leaking or swollen batteries brought unsealed</li><li>Large appliances and white goods</li><li>Medical equipment or contaminated devices</li><li>Loose fluorescent lamps</li></ul></Card>
    </div>
    <div className="guide-lower">
      <div><h3 className="content-title">Prepare for drop-off</h3><div className="accordion">{Object.entries(accordions).map(([title, content]) => <div className={open === title ? 'open' : ''} key={title}><button onClick={() => setOpen(open === title ? '' : title)}><span>{title}</span>{open === title ? <ChevronUp /> : <ChevronDown />}</button>{open === title && <div className="accordion-content">{content}</div>}</div>)}</div></div>
      <div><h3 className="content-title">Booths & opening hours</h3><div className="booth-list">{booths.map(([name, hours, days]) => <Card key={name} className={days.includes(today) ? '' : 'booth--closed'}><span><MapPin /></span><div><strong>{name}</strong><small>{hours}</small></div>{days.includes(today) ? <StatusBadge>Open</StatusBadge> : <span className="booth-closed-pill">Closed</span>}</Card>)}</div></div>
    </div>
    <Modal
      open={!!activeCategory}
      title={activeCategory ?? ''}
      onClose={() => setActiveCategory(null)}
      actions={<Button onClick={() => setActiveCategory(null)}>Got it</Button>}
    >
      {detail && DetailIcon && <div className="category-detail">
        <div className="category-detail-head">
          <span className="category-detail-icon"><DetailIcon /></span>
          <strong>{activeCategory}</strong>
        </div>
        <div className="category-detail-section">
          <h4>What's included</h4>
          <ul className="category-detail-tags">{detail.included.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
        <div className="category-detail-callout">
          <AlertTriangle size={18} />
          <div>
            <strong>Not accepted / safety notes</strong>
            <ul>{detail.excluded.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </div>
        <div className="category-detail-section">
          <h4>Prep before drop-off</h4>
          <ol className="category-detail-prep">{detail.prep.map((item) => <li key={item}>{item}</li>)}</ol>
        </div>
      </div>}
    </Modal>
  </>
}
