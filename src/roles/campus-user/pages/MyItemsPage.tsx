import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Leaf,
  MapPin,
  PackageCheck,
  Search,
  X,
} from 'lucide-react'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Modal } from '@/shared/components/Modal'
import { QRArt } from '@/shared/components/QRCode'
import { campusItems } from '../data'
import { ItemIcon } from '@/shared/components/ItemIcon'
import { PageHeading } from '@/shared/components/PageHeading'
import { Tabs } from '@/shared/components/Tabs'

export function ItemsScreen({ initialItemId, onClearInitial }: { initialItemId?: string | null; onClearInitial?: () => void } = {}) {
  const [tab, setTab] = useState('All')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<(typeof campusItems)[number] | null>(() => campusItems.find((i) => i.id === initialItemId) ?? null)
  const filtered = campusItems.filter((item) => {
    const statusMatch = tab === 'All' || (tab === 'In Progress' ? ['Under Assessment', 'In Repair'].includes(item.status) : tab === 'Reused' ? item.status === 'Reusable' : item.status === tab)
    return statusMatch && `${item.name} ${item.id}`.toLowerCase().includes(search.toLowerCase())
  })
  const itemsGridCols =
    'grid w-full grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(190px,1.3fr)_20px] max-[1100px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(170px,1.3fr)_20px] max-[767px]:grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-5 max-[767px]:gap-x-[10px] px-[22px] max-[767px]:px-4'
  if (selected) return <ItemDetail item={selected} onBack={() => { setSelected(null); onClearInitial?.() }} />
  return <>
    <PageHeading title="My Items" />
    <Card className="items-card overflow-hidden">
      <div className="items-controls flex justify-between items-stretch gap-4 px-[22px] border-b border-[var(--border)] max-[767px]:flex-col max-[767px]:px-4 max-[767px]:pt-3 max-[767px]:pb-0 max-[767px]:gap-[10px] [&_.tabs]:self-stretch [&_.tabs]:border-b-0 [&_.tabs]:p-0 [&_.tabs]:bg-transparent [&_.tabs]:gap-1 [&_.tabs]:overflow-y-hidden [&_.tabs_button]:h-[55px] max-[767px]:[&_.tabs_button]:h-[46px] [&_.tabs_button]:px-3 [&_.tabs_button]:border-0 [&_.tabs_button]:border-b-2 [&_.tabs_button]:rounded-none [&_.tabs_button]:bg-transparent [&_.tabs_button]:shadow-none [&_.tabs_button]:mb-0 [&_.tabs_button.active]:text-[#1D4ED8] [&_.tabs_button.active]:font-bold [&_.tabs_button.active]:border-b-[#1D4ED8] [&_.search-box]:self-center [&_.search-box]:flex-[0_1_280px] [&_.search-box]:max-w-[280px] [&_.search-box]:h-[38px] [&_.search-box]:border-[#CBD5E1] [&_.search-box]:rounded-[var(--r-control)] max-[767px]:[&_.search-box]:order-[-1] max-[767px]:[&_.search-box]:flex-auto max-[767px]:[&_.search-box]:max-w-none max-[767px]:[&_.search-box]:w-full"><Tabs tabs={['All', 'In Progress', 'Reused', 'Recycled', 'Not Accepted']} active={tab} onChange={setTab} /><label className="search-box"><Search size={17} /><input placeholder="Search ID or item..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      {!!filtered.length && <div className={`items-head ${itemsGridCols} h-10 bg-[var(--bench)] border-b border-[var(--border)] text-[13px] font-semibold text-[var(--muted)] max-[767px]:hidden`} aria-hidden="true"><span>Item</span><span>Submitted</span><span className="max-[1100px]:hidden">Booth</span><span className="text-right">Status and reward</span><span /></div>}
      <div className="items-list !pt-0">{filtered.map((item) => <button type="button" className={`group ${itemsGridCols} min-h-[68px] max-[767px]:min-h-[64px] max-[767px]:py-3 border-0 border-t border-[#EEF2F7] first:border-t-0 bg-[#fff] hover:bg-[#F8FAFC] text-[var(--text)] text-left text-[14px] cursor-pointer`} key={item.id} onClick={() => setSelected(item)} aria-label={`View tracking details for ${item.name}`}>
        <span className="item-cell-main flex items-center gap-3 min-w-0 [&_.item-icon]:flex-none"><ItemIcon category={item.category} status={item.status} /><span className="item-primary flex flex-col gap-[2px] min-w-0 [&_strong]:text-[15px] [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap [&_small]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:tabular-nums [&_small]:m-0"><strong>{item.name}</strong><small>{item.id}</small></span></span>
        <span className="item-date text-[var(--text)] tabular-nums max-[767px]:hidden">{item.date}</span>
        <span className="item-booth flex items-center gap-[6px] text-[var(--text)] min-w-0 [&_svg]:flex-none [&_svg]:text-[var(--muted)] max-[1100px]:hidden"><MapPin size={14} />{item.booth}</span>
        <span className="item-outcome flex items-center justify-end gap-[10px] flex-nowrap max-[767px]:flex-col max-[767px]:items-end max-[767px]:gap-1"><StatusBadge>{item.status}</StatusBadge><span className="points-earned min-w-[56px] max-[767px]:min-w-0 text-right text-[14px] max-[767px]:text-[13px] font-semibold text-[var(--muted)] tabular-nums whitespace-nowrap shrink-0">+{item.points} pts</span></span>
        <ChevronRight size={17} className="item-chevron text-[#B4BEB7] justify-self-end group-hover:text-[var(--board)]" />
      </button>)}</div>
      {!filtered.length && <div className="empty-state"><Search size={28} /><strong>No matching items</strong><span>Try another filter or search term.</span></div>}
    </Card>
  </>
}

export function ItemDetail({ item, onBack }: { item: (typeof campusItems)[number]; onBack: () => void }) {
  const [tagOpen, setTagOpen] = useState(false)
  const rejected = item.status === 'Not Accepted'
  const journey: [string, string, string][] = rejected
    ? [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over for initial inspection', '12 Nov', '15:02'], ['Assessment: Not Accepted', '15 Nov', '09:30']]
    : [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over to Technician Lim', '12 Nov', '15:02'], ['Assessed: Repairable', '15 Nov', '09:30'], ['Repaired and quality checked', '16 Nov', '09:30'], ['Allocated for reuse', '17 Nov', '09:30']]
  const lastUpdated = `${journey[journey.length - 1][1]} ${item.date.split(' ').pop()}`
  const details = [['Category', item.category], ['Weight', item.weight], ['Submitted', item.date], ['Drop-off', item.booth]]
  return <>
    <button className="back-link mb-6" onClick={onBack}><ChevronLeft size={17} /> Back to all items</button>
    <div className="detail-header flex items-center gap-3 mb-6 max-[767px]:flex-wrap">
      <ItemIcon category={item.category} status={item.status} className="w-12 h-12" />
      <div className="flex-1 min-w-0 [&_h2]:text-[26px] [&_h2]:leading-[1.2] [&_h2]:m-0 max-[767px]:[&_h2]:text-[22px] [&_p]:m-0 [&_p]:text-[14px] [&_p]:text-[var(--muted)] [&_p]:[font-variant-numeric:tabular-nums]"><div className="flex flex-wrap items-center gap-x-2 gap-y-[6px]"><h2>{item.name}</h2></div><p>{item.id}</p></div>
      <span className="inline-flex flex-shrink-0 ml-auto self-center [&>*]:!text-[12px] [&>*]:!py-[3px] [&>*]:!px-[10px] [&>*]:!rounded-full [&>*]:leading-[1.5] [&>*]:whitespace-nowrap"><StatusBadge>{item.status}</StatusBadge></span>
    </div>
    {rejected && <div className="danger-box flex gap-3 mb-[18px] py-[14px] px-4 border border-[#f3c4c4] rounded-[10px] text-[var(--danger)] bg-[#fff7f7] [&_svg]:flex-none [&_strong]:text-[14px] [&_p]:text-[#985353] [&_p]:text-[13px] [&_p]:mt-1 [&_p]:mb-0"><AlertTriangle size={20} /><div><strong>This item was not accepted</strong><p>The battery casing was swollen and brought without a safety seal. This item cannot be returned.</p></div></div>}
    <div className="item-detail-grid grid grid-cols-2 gap-5 items-stretch max-[1000px]:grid-cols-1 [&>.card]:h-full max-[1000px]:[&>.card]:h-auto">
      <Card className="flex flex-col justify-start after:content-[''] after:block after:h-[22px] after:flex-none max-[1000px]:after:hidden">
        <div className="section-heading !flex !justify-between !items-center gap-3"><div><h3>Item information</h3><p>What you handed in and where</p></div><button className="inline-flex items-center flex-shrink-0 gap-[6px] h-9 py-0 pr-[14px] pl-2 border border-[var(--border)] rounded-[8px] bg-[#fff] text-[var(--solder)] text-[14px] font-semibold transition-[border-color] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--board)] max-[640px]:!py-[6px] max-[640px]:!px-[10px] max-[640px]:!text-[12px]" onClick={() => setTagOpen(true)} title="View item tag" aria-label="View item tag"><span className="block w-[22px] h-[22px]"><QRArt value={item.id} /></span>View item tag</button></div>
        <dl className="grid !grid-cols-2 gap-x-6 gap-y-7 m-0 w-auto justify-stretch flex-none pt-7 px-[22px] pb-5 content-start max-[1000px]:!grid-cols-4 max-[767px]:gap-x-5 max-[767px]:gap-y-[18px] max-[640px]:!grid-cols-2 max-[640px]:py-5 max-[640px]:px-4 max-[640px]:gap-y-5 [&>div]:flex [&>div]:flex-col [&>div]:gap-1 [&>div]:min-w-0 [&_dt]:text-[13px] [&_dt]:text-[var(--muted)] [&_dd]:m-0 [&_dd]:text-[16px] [&_dd]:font-bold [&_dd]:text-[var(--text)] [&_dd]:whitespace-nowrap [&_dd]:overflow-hidden [&_dd]:text-ellipsis">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="impact-banner bg-[#EFF6FF] rounded-[12px] items-center box-border w-[calc(100%-44px)] mx-[22px] !mt-auto !mb-auto max-[1000px]:!mb-[22px] max-[767px]:w-[calc(100%-32px)] max-[767px]:mx-4 max-[767px]:mb-4 py-4 px-[18px] max-[767px]:py-[14px] max-[767px]:px-4 !grid !grid-cols-2 !gap-0 [&>div]:!flex [&>div]:!items-center [&>div]:!gap-[10px] [&>div]:min-w-0 [&>div:first-child]:pl-0 [&>div:first-child]:pr-4 [&>div+div]:border-l [&>div+div]:border-[rgba(37,99,235,0.15)] [&>div+div]:pl-4 max-[640px]:[&>div]:pl-3 [&>div]:before:hidden [&>div]:after:hidden [&>div>span]:flex-none [&>div>span]:w-[34px] [&>div>span]:h-[34px] [&>div>span]:rounded-full [&>div>span]:grid [&>div>span]:place-items-center [&>div>span]:bg-[#fff] [&>div>span]:text-[var(--board)] [&>div>span_svg]:w-4 [&>div>span_svg]:h-4 [&_p]:m-0 [&_p]:flex [&_p]:flex-col [&_p]:gap-[2px] [&_strong]:leading-[1.2] [&_strong]:text-[var(--solder)] [&_strong]:[font-variant-numeric:proportional-nums] [&_strong]:text-[17px] [&_small]:text-[14px] [&_small]:text-[#475569]">
          <div><span><Coins size={18} /></span><p><strong>{item.points} points</strong><small>Points earned</small></p></div>
          <div><span><Leaf size={18} /></span><p><strong>{item.co2}</strong><small>CO₂ saved</small></p></div>
        </div>
      </Card>
      <Card className="timeline-card item-journey pb-0"><div className="section-heading"><div><h3>Item journey</h3><p>Last updated {lastUpdated}</p></div></div>
        <div className="timeline pt-5 px-[22px] pb-2 [&>div]:grid [&>div]:relative [&>div]:before:content-[''] [&>div]:before:absolute [&>div:last-child]:before:hidden [&_i]:z-[1] [&>div>span]:flex [&>div>span]:flex-col [&>div]:pb-[14px] [&>div]:before:w-[2px] [&>div]:before:left-[13px] [&>div]:before:top-7 [&>div]:before:bottom-0 [&>div]:before:bg-[#DBE3EE] [&>div.done]:before:bg-[var(--board)] [&>div.done_i]:bg-[var(--board)] [&>div.done_i]:border-[var(--board)] [&>div.done_i]:text-[#fff] [&>div.current_i]:bg-[#fff] [&_strong]:text-[15px]">{journey.map(([event, day, time], index) => {
          const current = index === journey.length - 1
          return <div className={current ? 'current' : 'done'} key={event}><i>{current ? (rejected ? <X size={14} strokeWidth={3} /> : <PackageCheck size={14} />) : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{day} · {time}</small></span></div>
        })}</div>
      </Card>
    </div>
    <Modal open={tagOpen} title="Item tag" onClose={() => setTagOpen(false)}>
      <div className="flex flex-col items-center text-center pt-1 pb-2 [&_strong]:text-[17px] [&_strong]:text-[var(--solder)] [&_p]:mt-[2px] [&_p]:mb-0 [&_p]:text-[var(--muted)] [&_p]:[font-variant-numeric:tabular-nums]"><div className="large-qr w-[240px] h-[240px] p-3 mt-0 mb-4 border border-[var(--border)] rounded-[14px] shadow-none"><QRArt value={item.id} /></div><strong>{item.name}</strong><p>{item.id}</p></div>
    </Modal>
  </>
}
