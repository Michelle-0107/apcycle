import { useState } from 'react'
import { ChevronRight, Layers, PackageCheck, Plus, Weight, Trash2 } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { ItemIcon } from '../../../shared/components/ItemIcon'
import { TechnicianHeading } from '../components/TechnicianHeading'

export function RecyclingBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState('BAT-2026-018')
  const [items, setItems] = useState([
    ['APC-2026-00094', 'Damaged keyboard', '0.8 kg'], ['APC-2026-00089', 'Cracked tablet', '0.5 kg'], ['APC-2026-00072', 'Old router', '0.4 kg'],
  ])
  const batches = [['BAT-2026-018', 'Small electronics', '24 items', '17.6 kg'], ['BAT-2026-021', 'Mixed devices', '11 items', '26.3 kg'], ['BAT-2026-024', 'Batteries', '38 items', '9.2 kg']]
  return <>
    <TechnicianHeading title="Recycling Batches" description="Organise recyclable items for certified partner collection." action={<Button icon={<Plus />}>Create batch</Button>} />
    <div className="batches-layout">
      <div className="batch-list"><div className="batch-list-label"><span>Open batches</span><b>3</b></div>{batches.map(([id, name, count, weight]) => <Card className={selected === id ? 'active' : ''} key={id}><button onClick={() => setSelected(id)}><span className="batch-icon"><Layers /></span><div><small>{id}</small><strong>{name}</strong><p><span>{count}</span><span><Weight /> {weight}</span></p></div><StatusBadge>Open</StatusBadge><ChevronRight /></button></Card>)}</div>
      <Card className="batch-detail"><div className="batch-detail-head"><div><small>{selected}</small><h3>{batches.find((batch) => batch[0] === selected)?.[1]}</h3><p>Created by Technician Lim · 10 Nov 2025</p></div><StatusBadge>Open</StatusBadge></div><div className="batch-metrics"><div><PackageCheck /><span><strong>{items.length + 21}</strong><small>Items</small></span></div><div><Weight /><span><strong>17.6 kg</strong><small>Total weight</small></span></div></div><div className="batch-items-head"><div><h4>Items in this batch</h4><p>Add or remove items before closing the batch.</p></div><Button size="sm" icon={<Plus />} onClick={() => { setItems([...items, [`APC-2026-${String(130 + items.length).padStart(5, '0')}`, 'New recyclable item', '0.6 kg']]); notify('Recyclable item added to batch') }}>Add item</Button></div><div className="batch-items">{items.map(([id, name, weight]) => <div key={id}><ItemIcon category="Computer Accessory" /><p><strong>{name}</strong><small>{id}</small></p><span>{weight}</span><button className="icon-button" onClick={() => setItems(items.filter((item) => item[0] !== id))}><Trash2 /></button></div>)}</div><div className="batch-footer"><span>Showing {items.length} of {items.length + 21} items</span><Button variant="secondary">View all items</Button></div></Card>
    </div>
  </>
}
