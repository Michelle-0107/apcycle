import { useState } from 'react'
import { ArrowRightLeft, CalendarDays, ScanLine, Search, ShieldCheck } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Checkbox } from '../../../shared/components/Checkbox'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { ItemIcon } from '../../../shared/components/ItemIcon'
import { CollectorPageHeading } from '../components/CollectorPageHeading'
import { handoverItems } from '../data'

export function HandoverScreen({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<string[]>(handoverItems.slice(0, 3).map((item) => item.id))
  const [search, setSearch] = useState('')
  const filtered = handoverItems.filter((item) => `${item.id} ${item.item}`.toLowerCase().includes(search.toLowerCase()))
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  return <>
    <CollectorPageHeading title="Handover to Technician" description="Bundle registered items and record custody transfer." />
    <div className="handover-layout">
      <Card className="handover-table">
        <div className="handover-toolbar"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><Button size="lg" variant="secondary" icon={<ScanLine />}>Scan item QR to select</Button></div>
        <div className="select-all"><Checkbox checked={selected.length === handoverItems.length} onChange={() => setSelected(selected.length === handoverItems.length ? [] : handoverItems.map((item) => item.id))} label={`Select all · ${handoverItems.length} waiting`} /></div>
        <div className="handover-list">{filtered.map((item) => <label className={selected.includes(item.id) ? 'selected' : ''} key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /><ItemIcon category={item.category} /><p><strong>{item.item}</strong><small>{item.id} · {item.user}</small></p><span>{item.time}</span></label>)}</div>
      </Card>
      <Card className="handover-panel">
        <div className="panel-title"><span><ArrowRightLeft /></span><div><h3>Transfer details</h3><p>{selected.length} items selected</p></div></div>
        <label className="collector-field"><span>Select technician</span><select><option>Technician Lim</option><option>Technician Farah</option><option>Technician Kumar</option></select></label>
        <div className="technician-preview"><Avatar name="Technician Lim" small /><p><strong>Technician Lim</strong><small>Assessment Team · Available</small></p><span className="online-dot" /></div>
        <label className="collector-field"><span>Date & time</span><div className="field-with-icon"><CalendarDays /><input value="12 Nov 2025, 4:42 PM" readOnly /></div></label>
        <label className="collector-field"><span>Handover notes (optional)</span><textarea placeholder="Add handling notes..." /></label>
        <div className="handover-reminder"><ShieldCheck /> Both parties should verify the physical item count before confirming.</div>
        <Button size="lg" full disabled={!selected.length} onClick={() => { notify(`${selected.length} items handed over to Technician Lim`); setSelected([]) }}>Confirm handover ({selected.length} items)</Button>
      </Card>
    </div>
  </>
}
