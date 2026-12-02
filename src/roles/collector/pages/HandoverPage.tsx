import { useState } from 'react'
import { ArrowRightLeft, CalendarDays, ScanLine, Search, ShieldCheck } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Checkbox } from '@/shared/components/Checkbox'
import { Card } from '@/shared/components/Card'
import { Avatar } from '@/shared/components/Avatar'
import { ItemIcon } from '@/shared/components/ItemIcon'
import { PageHeading } from '@/shared/components/PageHeading'
import { handoverItems } from '../data'

export function HandoverScreen({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<string[]>(handoverItems.slice(0, 3).map((item) => item.id))
  const [search, setSearch] = useState('')
  const filtered = handoverItems.filter((item) => `${item.id} ${item.item}`.toLowerCase().includes(search.toLowerCase()))
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  const fieldClass = 'flex flex-col gap-[7px] text-[#334155] text-[14px] text-left'
  const fieldCaptionClass = 'text-[#475569] text-[13px] font-semibold'
  const controlClass = 'w-full h-[44px] px-[10px] border border-[#CBD5E1] rounded-[8px] text-[var(--text)] bg-[#fff] text-[14px]'
  return <>
    <PageHeading variant="collector" title="Handover to Technician" description="Bundle registered items and record custody transfer." />
    <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(300px,0.65fr)] max-[1020px]:grid-cols-1 gap-[18px] items-start">
      <Card className="overflow-hidden">
        <div className="flex gap-[10px] p-[15px] max-[700px]:flex-col [&_.button]:min-h-[44px] max-[700px]:[&_.search-box]:min-h-[44px]"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><Button size="lg" variant="secondary" icon={<ScanLine />}>Scan item QR to select</Button></div>
        <div className="py-[11px] px-4 border-y border-[var(--border)] bg-[#f8faf9]"><Checkbox checked={selected.length === handoverItems.length} onChange={() => setSelected(selected.length === handoverItems.length ? [] : handoverItems.map((item) => item.id))} label={`Select all · ${handoverItems.length} waiting`} /></div>
        <div className="handover-list">{filtered.map((item) => <label className={`min-h-[70px] py-[10px] px-[15px] max-[430px]:p-[9px] grid grid-cols-[20px_auto_minmax(0,1fr)_80px] max-[767px]:grid-cols-[20px_minmax(0,1fr)_auto] max-[767px]:gap-[10px] max-[767px]:[&>:nth-child(2)]:hidden max-[767px]:[&_strong]:truncate max-[767px]:[&_small]:truncate items-center gap-[11px] border-b border-[var(--border)] cursor-pointer ${selected.includes(item.id) ? 'bg-[#f5fbf6]' : ''}`} key={item.id}><input className="w-[17px] h-[17px] accent-[var(--primary)]" type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /><ItemIcon category={item.category} /><p className="flex flex-col gap-1 m-0"><strong className="text-[14px]">{item.item}</strong><small className="text-[var(--muted)] text-[13px]">{item.id} · {item.user}</small></p><span className="text-[var(--muted)] text-[13px] max-[430px]:hidden">{item.time}</span></label>)}</div>
      </Card>
      <Card className="sticky top-[92px] max-[1020px]:static p-5 flex flex-col gap-[15px]">
        <div className="flex gap-[11px] items-center pb-[15px] border-b border-[var(--border)]"><span className="w-[39px] h-[39px] grid place-items-center rounded-[9px] text-[var(--primary)] bg-[var(--primary-light)]"><ArrowRightLeft /></span><div><h3 className="text-[15px] m-0 mb-1">Transfer details</h3><p className="text-[var(--muted)] text-[13px] m-0">{selected.length} items selected</p></div></div>
        <label className={fieldClass}><span className={fieldCaptionClass}>Select technician</span><select className={controlClass}><option>Technician Lim</option><option>Technician Farah</option><option>Technician Kumar</option></select></label>
        <div className="flex gap-[9px] items-center p-[10px] rounded-[8px] bg-[#f7f9f7]"><Avatar name="Technician Lim" small /><p className="flex-1 flex flex-col gap-[3px] m-0"><strong className="text-[13px]">Technician Lim</strong><small className="text-[var(--muted)] text-[13px]">Assessment Team · Available</small></p><span className="w-[7px] h-[7px] rounded-full bg-[#36a94a]" /></div>
        <label className={fieldClass}><span className={fieldCaptionClass}>Date & time</span><div className="relative"><CalendarDays className="w-4 absolute left-[10px] top-[14px] text-[var(--muted)]" /><input className={`${controlClass} pl-[34px]`} value="12 Nov 2025, 4:42 PM" readOnly /></div></label>
        <label className={fieldClass}><span className={fieldCaptionClass}>Handover notes (optional)</span><textarea className="min-h-[80px] resize-y p-[11px] border border-[#CBD5E1] rounded-[8px] text-[14px]" placeholder="Add handling notes..." /></label>
        <div className="p-[11px] flex gap-2 text-[#1E40AF] bg-[#F1F5F9] rounded-[8px] text-[13px] leading-[1.5] [&_svg]:w-4 [&_svg]:flex-none"><ShieldCheck /> Both parties should verify the physical item count before confirming.</div>
        <Button size="lg" full disabled={!selected.length} onClick={() => { notify(`${selected.length} items handed over to Technician Lim`); setSelected([]) }}>Confirm handover ({selected.length} items)</Button>
      </Card>
    </div>
  </>
}
