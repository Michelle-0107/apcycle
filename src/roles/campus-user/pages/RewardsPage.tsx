import { useEffect, useRef, useState } from 'react'
import { useAppState } from '@/state/AppContext'
import { ApiError } from '@/services/mockApi'
import type { Redemption, RewardIconKey } from '@/types'
import { formatDate, formatPoints } from '@/lib/format'
import {
  Award,
  Box,
  ChevronDown,
  CircleDollarSign,
  Gift,
  Leaf,
  Lock,
  QrCode,
  Zap,
  ArrowUpRight,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Modal } from '@/shared/components/Modal'
import { QRArt } from '@/shared/components/QRCode'
import { PageHeading } from '@/shared/components/PageHeading'
import { Tabs } from '@/shared/components/Tabs'


function useIsMobile(query = '(max-width: 767px)') {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}


function FilterSelect({ value, onChange, options, label, ariaLabel }: { value: string; onChange: (v: string) => void; options: string[]; label: (o: string) => string; ariaLabel: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return <div className="rewards-sort filter-select group relative inline-flex items-center m-0 min-w-0 gap-2 text-[14px] text-[var(--muted)] flex-none max-[767px]:last:flex-1 max-[767px]:last:min-w-0" ref={ref}>
    <button type="button" className="filter-select-trigger h-[34px] pl-[10px] pr-6 rounded-full border border-[#CBD5E1] bg-[#fff] text-[#334155] text-[12px] font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-full w-full text-left cursor-pointer [font-family:inherit] aria-[expanded=true]:border-[#2563EB] aria-[expanded=true]:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{label(value)}</button>
    <ChevronDown size={16} className="absolute right-2 pointer-events-none text-[#334155] max-[767px]:right-[7px] max-[767px]:w-[13px] max-[767px]:h-[13px]" />
    {open && <ul className="filter-select-menu absolute top-[calc(100%+6px)] left-0 group-last:left-auto group-last:right-0 z-50 min-w-full m-0 p-1 list-none bg-[#fff] border border-[#E2E8F0] rounded-[12px] shadow-[0_10px_24px_rgba(15,23,42,0.12)]" role="listbox">{options.map((o) => <li key={o} role="option" aria-selected={o === value} className={`py-2 px-3 text-[13px] text-[#334155] rounded-[8px] whitespace-nowrap cursor-pointer hover:bg-[#F1F5F9] ${o === value ? 'active bg-[#EFF6FF] text-[#2563EB] font-semibold' : ''}`} onClick={() => { onChange(o); setOpen(false) }}>{label(o)}</li>)}</ul>}
  </div>
}

export const REWARD_ICONS: Record<RewardIconKey, typeof Gift> = { tumbler: CircleDollarSign, tote: Gift, voucher: Award, organizer: Box }

const STOCK_PILL_TONE: Record<string, string> = {
  ok: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  low: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  critical: 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA]',
  out: 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]',
}

const CATEGORY_IMAGE_BG: Record<string, string> = {
  voucher: 'bg-[#FFFBEB]',
  tech: 'bg-[#EEF2FF]',
  merchandise: 'bg-[#EFF6FF]',
}

const CATEGORY_ICON_COLOR: Record<string, string> = {
  voucher: '[&_svg]:text-[#D97706]',
  tech: '[&_svg]:text-[#4F46E5]',
}

export function RewardsScreen({ notify: _notify }: { notify: (message: string) => void }) {
  const { data, redeem, pending } = useAppState()
  const [tab, setTab] = useState('Catalogue')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [claim, setClaim] = useState<Redemption | null>(null)
  const [sort, setSort] = useState('Recommended')
  const balance = data.user.availablePoints
  const selected = data.rewards.find((r) => r.id === selectedId) ?? null
  const stockLevel = (n: number) => n === 0 ? 'out' : n <= 3 ? 'critical' : n <= 6 ? 'low' : 'ok'
  const [category, setCategory] = useState('All')
  const mobile = useIsMobile()
  const [stockFilter, setStockFilter] = useState('All Items')
  const categories = ['All', ...Array.from(new Set(data.rewards.map((r) => r.category)))]
  const stockOk = (n: number) => stockFilter === 'In Stock' ? n > 0 : stockFilter === 'Low Stock' ? n > 0 && n <= 5 : stockFilter === 'Plenty Available' ? n > 10 : true
  const shown = [...data.rewards]
    .filter((item) => category === 'All' || item.category === category)
    .filter((item) => stockOk(item.stock))
    .sort((x, y) => sort === 'Points: Low to High' ? x.cost - y.cost : sort === 'Points: High to Low' ? y.cost - x.cost : sort === 'Stock: Low to High' ? x.stock - y.stock : sort === 'Stock: High to Low' ? y.stock - x.stock : 0)
  const filtersActive = category !== 'All' || stockFilter !== 'All Items'
  const close = () => { if (!pending) { setSelectedId(null); setError('') } }
  const confirm = async () => {
    if (!selected) return
    setError('')
    try {
      const redemption = await redeem(selected.id)
      setSelectedId(null)
      setClaim(redemption)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    }
  }
  return <>
    <PageHeading title="Rewards" action={<div className="rewards-tabs m-0 flex-none [&_.tabs]:inline-flex [&_.tabs]:w-auto [&_.tabs]:p-1 [&_.tabs]:gap-[2px] [&_.tabs]:border-0 [&_.tabs]:rounded-full [&_.tabs]:bg-[#F1F5F9] [&_.tabs]:overflow-visible max-[639px]:[&_.tabs]:p-[3px] [&_.tabs_button]:h-9 [&_.tabs_button]:px-[18px] [&_.tabs_button]:border-0 [&_.tabs_button]:rounded-full [&_.tabs_button]:bg-transparent [&_.tabs_button]:text-[#475569] [&_.tabs_button]:text-[14px] [&_.tabs_button]:font-medium max-[767px]:[&_.tabs_button]:h-[34px] max-[767px]:[&_.tabs_button]:px-4 max-[767px]:[&_.tabs_button]:text-[14px] max-[767px]:[&_.tabs_button]:flex-none max-[639px]:[&_.tabs_button]:h-7 max-[639px]:[&_.tabs_button]:px-[10px] max-[639px]:[&_.tabs_button]:text-[12px] max-[639px]:[&_.tabs_button]:whitespace-nowrap [&_.tabs_button.active]:bg-[#fff] [&_.tabs_button.active]:text-[#2563EB] [&_.tabs_button.active]:font-semibold [&_.tabs_button.active]:shadow-[0_1px_2px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.06)] [&_.tabs_button.active]:border-b-0"><Tabs tabs={['Catalogue', 'My Redemptions']} active={tab === 'Points History' ? '' : tab} onChange={setTab} /></div>} />
    {tab !== 'My Redemptions' && <div className="points-hero relative overflow-hidden flex items-center justify-between gap-5 min-h-0 rounded-[var(--r-panel)] text-[#fff] py-6 px-8 mb-0 [&>*]:relative [&>*]:z-[1] [&_::selection]:bg-[rgba(147,197,253,0.35)] [&_::selection]:text-[#fff] before:content-[''] before:absolute before:inset-0 before:pointer-events-none before:opacity-50 before:[background-image:radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] before:[background-size:18px_18px] before:[mask-image:linear-gradient(90deg,transparent_40%,#000)] after:content-[''] after:absolute after:right-[-60px] after:top-[-80px] after:w-[340px] after:h-[340px] after:rounded-full after:[background:radial-gradient(circle,rgba(96,165,250,0.28),transparent_65%)] after:pointer-events-none max-[767px]:min-h-[112px] max-[767px]:py-4 max-[767px]:px-5 max-[767px]:rounded-[16px] max-[767px]:gap-3">
      <div className="points-hero-main">
        <p className="flex items-center gap-2 m-0 mb-[6px] text-[14px] text-[rgba(255,255,255,0.78)]"><Leaf size={16} /> <span className="hero-label-full">Available Green Points</span><span className="hero-label-short">Green Points</span></p>
        <h2 className="text-[#FFFFFF] text-[40px] font-extrabold leading-[1.05] tracking-[-0.02em] m-0 bg-none tabular-nums">{balance.toLocaleString()}</h2>
      </div>
      {tab === 'Points History'
        ? <button className="points-hero-cta inline-flex items-center text-[#fff] cursor-pointer rounded-full border border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] h-auto py-[7px] px-[14px] text-[14px] font-medium gap-1 hover:bg-[rgba(255,255,255,0.18)] max-[767px]:py-[6px] max-[767px]:px-[14px] max-[767px]:text-[12px]" onClick={() => setTab('Catalogue')}>Back to catalogue</button>
        : <button className="points-hero-cta inline-flex items-center text-[#fff] cursor-pointer rounded-full border border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] h-auto py-[7px] px-[14px] text-[14px] font-medium gap-1 hover:bg-[rgba(255,255,255,0.18)] max-[767px]:py-[6px] max-[767px]:px-[14px] max-[767px]:text-[12px]" onClick={() => setTab('Points History')}>Points history <ArrowUpRight size={14} /></button>}
    </div>}
    {tab === 'Catalogue' && <div className="rewards-filterbar flex flex-row flex-nowrap justify-end items-center gap-2 my-5 mb-4 max-[767px]:flex max-[767px]:flex-nowrap max-[767px]:gap-[6px] max-[767px]:justify-stretch max-[767px]:my-5 max-[767px]:mb-[14px]">
      <FilterSelect value={category} onChange={setCategory} options={categories} ariaLabel="Filter by type" label={(c) => mobile ? (c === 'All' ? 'All Types' : c) : `Type: ${c}`} />
      <FilterSelect value={stockFilter} onChange={setStockFilter} options={['All Items', 'In Stock', 'Low Stock', 'Plenty Available']} ariaLabel="Filter by stock" label={(o) => mobile ? (o === 'All Items' ? 'All Stock' : o === 'Low Stock' ? 'Low (\u2264 5)' : o === 'Plenty Available' ? 'Plenty (> 10)' : 'In stock') : `Stock: ${o === 'Low Stock' ? 'Low (\u2264 5)' : o === 'Plenty Available' ? 'Plenty (> 10)' : o === 'In Stock' ? 'In stock' : 'All'}`} />
      <FilterSelect value={sort} onChange={setSort} options={['Recommended', 'Points: Low to High', 'Points: High to Low', 'Stock: Low to High', 'Stock: High to Low']} ariaLabel="Sort rewards" label={(o) => mobile ? o : `Sort: ${o}`} />
    </div>}
    {tab === 'Catalogue' && <div className="reward-grid grid grid-cols-4 max-[1050px]:grid-cols-2 max-[767px]:grid-cols-2 max-[460px]:grid-cols-1 max-[380px]:grid-cols-1 gap-5 max-[767px]:gap-[10px] mt-0">{shown.map((item) => {
      const RewardIcon = REWARD_ICONS[item.icon] ?? Gift
      const level = stockLevel(item.stock)
      const short = item.cost - balance
      const catSlug = item.category.toLowerCase().replace(/[^a-z]+/g, '-')
      return <Card className={`reward-card reward-card--${catSlug} flex flex-col overflow-hidden`} key={item.id}>
        <div className={`reward-image h-[132px] max-[767px]:h-[108px] relative flex flex-col items-center justify-center p-3 ${CATEGORY_IMAGE_BG[catSlug] || 'bg-[#EFF6FF]'}`}>
          <span className="reward-category absolute top-3 left-3 right-auto z-[1] inline-flex items-center gap-1 text-[12px] font-semibold leading-[1.3] tracking-normal py-1 px-[10px] rounded-full w-auto h-auto max-w-[calc(50%-18px)] whitespace-nowrap overflow-hidden text-ellipsis bg-[rgba(255,255,255,0.85)] text-[var(--solder)]"><span className="cat-full">{item.category}</span><span className="cat-short">{item.category === 'Merchandise' ? 'Merch' : item.category}</span></span>
          <span className={`stock-pill stock-pill--${level} absolute top-3 right-3 left-auto z-[1] inline-flex items-center gap-1 text-[12px] font-semibold leading-[1.3] tracking-normal py-1 px-[10px] rounded-full w-auto h-auto max-w-[calc(50%-18px)] whitespace-nowrap overflow-hidden text-ellipsis border [&_svg]:w-3 [&_svg]:h-3 [&_svg]:flex-none ${STOCK_PILL_TONE[level]}`}>{level === 'out' ? 'Sold out' : level === 'critical' ? <><Zap size={12} /> Only {item.stock} left</> : `${item.stock} left`}</span>
          <span className={`reward-icon w-16 h-16 max-[767px]:w-[52px] max-[767px]:h-[52px] rounded-full grid place-items-center bg-[#fff] text-[0px] mt-[14px] [&_svg]:w-7 [&_svg]:h-7 ${CATEGORY_ICON_COLOR[catSlug] || '[&_svg]:text-[#2563EB]'}`}><RewardIcon /></span>
        </div>
        <div className="p-4 flex flex-col flex-1">
          <h3 className="min-h-0 text-[15px] m-0 mb-1">{item.name}</h3>
          <p className="reward-note m-0 mb-3 text-[13px] text-[var(--muted)] line-clamp-2 min-h-[2.5rem]">{item.description}</p>
          <strong className="mt-auto mb-3 text-[14px] text-[var(--board)]"><Leaf size={15} /> {item.cost.toLocaleString()} points</strong>
          <Button full className="bg-[#2563EB] text-[#fff] hover:bg-[#1D4ED8] disabled:bg-[#F1F5F9] disabled:text-[#64748B] disabled:border disabled:border-[#E2E8F0] disabled:shadow-none disabled:cursor-not-allowed disabled:opacity-100 disabled:transform-none disabled:gap-[6px] disabled:[&_svg]:text-[#94A3B8]" disabled={short > 0 || item.stock === 0} onClick={() => { setError(''); setSelectedId(item.id) }}>{item.stock === 0 ? 'Out of stock' : short > 0 ? <><Lock size={14} /> <span className="lbl-full">Need {short.toLocaleString()} more points</span><span className="lbl-short">Need {short.toLocaleString()} pts</span></> : 'Redeem'}</Button>
        </div>
      </Card>
    })}{!shown.length && <div className="empty-state"><Gift size={28} /><strong>{filtersActive ? 'No rewards match these filters' : 'Nothing to redeem yet'}</strong><span>{filtersActive ? 'Try another category or stock level.' : 'Recycle a few more items to unlock rewards.'}</span>{filtersActive && <Button className="mt-[10px]" variant="secondary" size="sm" onClick={() => { setCategory('All'); setStockFilter('All Items') }}>Clear filters</Button>}</div>}</div>}
    {tab === 'My Redemptions' && <Card className="activity-card max-[767px]:max-w-full max-[767px]:overflow-hidden">{data.redemptions.length
      ? mobile ? <ul className="redemption-list list-none m-0 p-0">{data.redemptions.map((r) => <li key={r.id} className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 items-center py-[14px] px-4 border-b border-[#EEF2F7] last:border-b-0 ${r.status !== 'Claimed' ? 'clickable cursor-pointer active:bg-[#F8FAFC]' : ''}`} role={r.status !== 'Claimed' ? 'button' : undefined} tabIndex={r.status !== 'Claimed' ? 0 : undefined} onClick={() => { if (r.status !== 'Claimed') setClaim(r) }} onKeyDown={(e) => { if (r.status !== 'Claimed' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setClaim(r) } }}><div className="rl-main min-w-0 flex flex-col gap-1"><strong className="text-[14px] text-[#0F172A] overflow-hidden text-ellipsis whitespace-nowrap">{r.rewardName}</strong><small className="text-[12px] text-[#64748B]">{r.claimCode} · {formatDate(r.createdAt)}</small></div><div className="rl-side flex flex-col items-end gap-1 [&>*:last-child]:text-[11px] [&>*:last-child]:py-[2px] [&>*:last-child]:px-2 [&>*:last-child]:whitespace-nowrap"><span className="rl-cost text-[14px] font-bold text-[#0F172A] whitespace-nowrap">-{r.cost.toLocaleString()} pts</span><StatusBadge>{r.status}</StatusBadge></div></li>)}</ul>
      : <div className="table-wrap"><table className="redemptions-table w-full table-fixed [&_th:nth-child(1)]:w-[32%] [&_td:nth-child(1)]:w-[32%] [&_th:nth-child(2)]:w-[18%] [&_td:nth-child(2)]:w-[18%] [&_th:nth-child(3)]:w-[14%] [&_td:nth-child(3)]:w-[14%] [&_th:nth-child(4)]:w-[20%] [&_td:nth-child(4)]:w-[20%] [&_th:nth-child(5)]:w-[16%] [&_td:nth-child(5)]:w-[16%] [&_th:nth-child(5)]:text-right [&_td:nth-child(5)]:text-right"><thead><tr><th>Reward</th><th>Redeemed</th><th>Points</th><th>Status</th><th className="col-action">Action</th></tr></thead><tbody>{data.redemptions.map((r) => <tr key={r.id}><td><strong>{r.rewardName}</strong><small>{r.claimCode}</small></td><td>{formatDate(r.createdAt)}</td><td>{r.cost.toLocaleString()}</td><td><StatusBadge>{r.status}</StatusBadge></td><td className="redemption-action text-right whitespace-nowrap [&>*]:ml-auto">{r.status !== 'Claimed' && <Button size="sm" variant="secondary" icon={<QrCode size={15} />} onClick={() => setClaim(r)}>Show code</Button>}</td></tr>)}</tbody></table></div>
      : <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>Rewards you redeem will show up here.</span></div>}</Card>}
    {tab === 'Points History' && <Card className="points-history mt-5 overflow-hidden [&>div]:min-h-[65px] [&>div]:py-[10px] [&>div]:px-[17px] [&>div]:flex [&>div]:items-center [&>div]:gap-[13px] [&>div]:border-b [&>div]:border-[var(--border)] [&>div:last-child]:border-b-0 [&>div>span]:min-w-[46px] [&>div>span]:font-bold [&>div>span]:text-[14px] [&_.positive]:text-[var(--primary)] [&_.negative]:text-[var(--danger)] [&_p]:flex [&_p]:flex-1 [&_p]:flex-col [&_p]:gap-1 [&_p]:m-0 [&_strong]:text-[14px] [&_small]:text-[var(--muted)] [&_small]:text-[13px] [&_svg]:text-[#aab0ac]">{data.pointsHistory.map((entry) => <div key={entry.id}><span className={entry.delta >= 0 ? 'positive' : 'negative'}>{formatPoints(entry.delta)}</span><p><strong>{entry.description}</strong><small>{formatDate(entry.createdAt)}</small></p><Leaf size={18} /></div>)}</Card>}
    <Modal open={!!selected} title="Confirm redemption" onClose={close} actions={<><Button variant="secondary" disabled={pending} onClick={close}>Cancel</Button><Button loading={pending} disabled={pending} onClick={confirm}>{pending ? 'Redeeming' : 'Confirm redemption'}</Button></>}>
      {selected && <div className="redeem-confirm flex flex-col items-center text-center gap-[10px] [&>svg]:text-[var(--board)] [&>p]:m-0 [&>p]:text-[15px] [&>p]:leading-[1.5] [&>small]:text-[13px] [&>small]:text-[var(--muted)] [&>small]:leading-[1.45] [&_.field-error]:m-0">
        <Gift size={35} />
        <p>Redeem <strong>{selected.name}</strong> for <strong>{selected.cost.toLocaleString()} points</strong>?</p>
        <dl className="redeem-summary w-full grid grid-cols-2 mt-[6px] mb-0 mx-0 py-3 px-0 border-y border-[var(--border)] [&>div]:flex [&>div]:flex-col [&>div]:gap-[2px] [&>div+div]:border-l [&>div+div]:border-[var(--border)] [&_dt]:text-[13px] [&_dt]:text-[var(--muted)] [&_dd]:m-0 [&_dd]:text-[18px] [&_dd]:font-bold [&_dd]:text-[var(--solder)] [&_dd]:[font-variant-numeric:tabular-nums]">
          <div><dt>Available now</dt><dd>{balance.toLocaleString()}</dd></div>
          <div><dt>After redeeming</dt><dd>{(balance - selected.cost).toLocaleString()}</dd></div>
        </dl>
        <small>{selected.fulfillment === 'digital' ? `You’ll get a code to show at ${selected.claimLocation.toLowerCase()}.` : `You’ll get a code to collect it at the ${selected.claimLocation}.`} Your tier stays the same.</small>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>}
    </Modal>
    <Modal open={!!claim} title={claim?.fulfillment === 'digital' ? 'Your voucher is ready' : 'Your reward is ready'} onClose={() => setClaim(null)} actions={<><Button variant="secondary" onClick={() => { setClaim(null); setTab('My Redemptions') }}>View my redemptions</Button><Button onClick={() => setClaim(null)}>Done</Button></>}>
      {claim && <div className="claim-ticket flex flex-col items-center text-center gap-2 [&>p]:m-0 [&>p]:text-[15px] [&>p]:leading-[1.5] [&>p]:text-[var(--text)] [&>p]:max-w-[34ch] [&>small]:text-[13px] [&>small]:text-[var(--muted)]">
        <StatusBadge>{claim.status}</StatusBadge>
        <div className="large-qr w-[200px] h-[200px] p-3 mt-[6px] mb-1 mx-0 border border-[var(--border)] rounded-[14px] shadow-none"><QRArt value={claim.claimCode} /></div>
        <strong className="claim-code text-[22px] font-extrabold tracking-[0.06em] text-[var(--solder)] [font-variant-numeric:tabular-nums]">{claim.claimCode}</strong>
        <p><b>{claim.rewardName}</b></p>
        <p>{claim.fulfillment === 'digital'
          ? <>Show this code at <b>{claim.claimLocation.toLowerCase()}</b>. The cashier scans it and your RM10 is applied.</>
          : <>Bring this code to the <b>{claim.claimLocation}</b> to collect your item.</>}</p>
        <small>You can find this code any time under My Redemptions.</small>
      </div>}
    </Modal>
  </>
}
