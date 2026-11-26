import { useEffect, useRef, useState } from 'react'
import { useAppState } from '../../../state/AppContext'
import { ApiError } from '../../../services/mockApi'
import type { Redemption, RewardIconKey } from '../../../data/types'
import { formatDate, formatPoints } from '../../../lib/format'
import {
  Award,
  Box,
  ChevronDown,
  CircleDollarSign,
  Check,
  Gift,
  Leaf,
  Lock,
  QrCode,
  Recycle,
  Zap,
  ArrowUpRight,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Modal } from '../../../shared/components/Modal'
import { QRArt } from '../../../shared/components/QRCode'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Tabs } from '../../../shared/components/Tabs'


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
  return <div className="rewards-sort filter-select" ref={ref}>
    <button type="button" className="filter-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{label(value)}</button>
    <ChevronDown size={16} />
    {open && <ul className="filter-select-menu" role="listbox">{options.map((o) => <li key={o} role="option" aria-selected={o === value} className={o === value ? 'active' : ''} onClick={() => { onChange(o); setOpen(false) }}>{label(o)}</li>)}</ul>}
  </div>
}

export const REWARD_ICONS: Record<RewardIconKey, typeof Gift> = { tumbler: CircleDollarSign, tote: Gift, voucher: Award, organizer: Box }

export function RewardsScreen({ notify, onEarnMore }: { notify: (message: string) => void; onEarnMore?: () => void }) {
  const { data, redeem, pending } = useAppState()
  const [tab, setTab] = useState('Catalogue')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [claim, setClaim] = useState<Redemption | null>(null)
  const [sort, setSort] = useState('Recommended')
  void onEarnMore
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
    <PageHeading title="Rewards" action={<div className="rewards-tabs"><Tabs tabs={['Catalogue', 'My Redemptions']} active={tab === 'Points History' ? '' : tab} onChange={setTab} /></div>} />
    {tab !== 'My Redemptions' && <div className="points-hero">
      <div className="points-hero-main">
        <p><Leaf size={16} /> <span className="hero-label-full">Available Green Points</span><span className="hero-label-short">Green Points</span></p>
        <h2>{balance.toLocaleString()}</h2>
      </div>
      {tab === 'Points History'
        ? <button className="points-hero-cta" onClick={() => setTab('Catalogue')}>Back to catalogue</button>
        : <button className="points-hero-cta" onClick={() => setTab('Points History')}>Points history <ArrowUpRight size={14} /></button>}
    </div>}
    {tab === 'Catalogue' && <div className="rewards-filterbar">
      <FilterSelect value={category} onChange={setCategory} options={categories} ariaLabel="Filter by type" label={(c) => mobile ? (c === 'All' ? 'All Types' : c) : `Type: ${c}`} />
      <FilterSelect value={stockFilter} onChange={setStockFilter} options={['All Items', 'In Stock', 'Low Stock', 'Plenty Available']} ariaLabel="Filter by stock" label={(o) => mobile ? (o === 'All Items' ? 'All Stock' : o === 'Low Stock' ? 'Low (\u2264 5)' : o === 'Plenty Available' ? 'Plenty (> 10)' : 'In stock') : `Stock: ${o === 'Low Stock' ? 'Low (\u2264 5)' : o === 'Plenty Available' ? 'Plenty (> 10)' : o === 'In Stock' ? 'In stock' : 'All'}`} />
      <FilterSelect value={sort} onChange={setSort} options={['Recommended', 'Points: Low to High', 'Points: High to Low', 'Stock: Low to High', 'Stock: High to Low']} ariaLabel="Sort rewards" label={(o) => mobile ? o : `Sort: ${o}`} />
    </div>}
    {tab === 'Catalogue' && <div className="reward-grid">{shown.map((item) => {
      const RewardIcon = REWARD_ICONS[item.icon] ?? Gift
      const level = stockLevel(item.stock)
      const short = item.cost - balance
      return <Card className={`reward-card reward-card--${item.category.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={item.id}>
        <div className="reward-image">
          <span className="reward-category"><span className="cat-full">{item.category}</span><span className="cat-short">{item.category === 'Merchandise' ? 'Merch' : item.category}</span></span>
          <span className={`stock-pill stock-pill--${level}`}>{level === 'out' ? 'Sold out' : level === 'critical' ? <><Zap size={12} /> Only {item.stock} left</> : `${item.stock} left`}</span>
          <span className="reward-icon"><RewardIcon /></span>
        </div>
        <div>
          <h3>{item.name}</h3>
          <p className="reward-note">{item.description}</p>
          <strong><Leaf size={15} /> {item.cost.toLocaleString()} points</strong>
          <Button full disabled={short > 0 || item.stock === 0} onClick={() => { setError(''); setSelectedId(item.id) }}>{item.stock === 0 ? 'Out of stock' : short > 0 ? <><Lock size={14} /> <span className="lbl-full">Need {short.toLocaleString()} more points</span><span className="lbl-short">Need {short.toLocaleString()} pts</span></> : 'Redeem'}</Button>
        </div>
      </Card>
    })}{!shown.length && <div className="empty-state"><Gift size={28} /><strong>{filtersActive ? 'No rewards match these filters' : 'Nothing to redeem yet'}</strong><span>{filtersActive ? 'Try another category or stock level.' : 'Recycle a few more items to unlock rewards.'}</span>{filtersActive && <Button variant="secondary" size="sm" onClick={() => { setCategory('All'); setStockFilter('All Items') }}>Clear filters</Button>}</div>}</div>}
    {tab === 'My Redemptions' && <Card className="activity-card">{data.redemptions.length
      ? mobile ? <ul className="redemption-list">{data.redemptions.map((r) => <li key={r.id} className={r.status !== 'Claimed' ? 'clickable' : ''} role={r.status !== 'Claimed' ? 'button' : undefined} tabIndex={r.status !== 'Claimed' ? 0 : undefined} onClick={() => { if (r.status !== 'Claimed') setClaim(r) }} onKeyDown={(e) => { if (r.status !== 'Claimed' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setClaim(r) } }}><div className="rl-main"><strong>{r.rewardName}</strong><small>{r.claimCode} · {formatDate(r.createdAt)}</small></div><div className="rl-side"><span className="rl-cost">-{r.cost.toLocaleString()} pts</span><StatusBadge>{r.status}</StatusBadge></div></li>)}</ul>
      : <div className="table-wrap"><table className="redemptions-table"><thead><tr><th>Reward</th><th>Redeemed</th><th>Points</th><th>Status</th><th className="col-action">Action</th></tr></thead><tbody>{data.redemptions.map((r) => <tr key={r.id}><td><strong>{r.rewardName}</strong><small>{r.claimCode}</small></td><td>{formatDate(r.createdAt)}</td><td>{r.cost.toLocaleString()}</td><td><StatusBadge>{r.status}</StatusBadge></td><td className="redemption-action">{r.status !== 'Claimed' && <Button size="sm" variant="secondary" icon={<QrCode size={15} />} onClick={() => setClaim(r)}>Show code</Button>}</td></tr>)}</tbody></table></div>
      : <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>Rewards you redeem will show up here.</span></div>}</Card>}
    {tab === 'Points History' && <Card className="points-history">{data.pointsHistory.map((entry) => <div key={entry.id}><span className={entry.delta >= 0 ? 'positive' : 'negative'}>{formatPoints(entry.delta)}</span><p><strong>{entry.description}</strong><small>{formatDate(entry.createdAt)}</small></p><Leaf size={18} /></div>)}</Card>}
    <Modal open={!!selected} title="Confirm redemption" onClose={close} actions={<><Button variant="secondary" disabled={pending} onClick={close}>Cancel</Button><Button loading={pending} disabled={pending} onClick={confirm}>{pending ? 'Redeeming' : 'Confirm redemption'}</Button></>}>
      {selected && <div className="redeem-confirm">
        <Gift size={35} />
        <p>Redeem <strong>{selected.name}</strong> for <strong>{selected.cost.toLocaleString()} points</strong>?</p>
        <dl className="redeem-summary">
          <div><dt>Available now</dt><dd>{balance.toLocaleString()}</dd></div>
          <div><dt>After redeeming</dt><dd>{(balance - selected.cost).toLocaleString()}</dd></div>
        </dl>
        <small>{selected.fulfillment === 'digital' ? `You’ll get a code to show at ${selected.claimLocation.toLowerCase()}.` : `You’ll get a code to collect it at the ${selected.claimLocation}.`} Your tier stays the same.</small>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>}
    </Modal>
    <Modal open={!!claim} title={claim?.fulfillment === 'digital' ? 'Your voucher is ready' : 'Your reward is ready'} onClose={() => setClaim(null)} actions={<><Button variant="secondary" onClick={() => { setClaim(null); setTab('My Redemptions') }}>View my redemptions</Button><Button onClick={() => setClaim(null)}>Done</Button></>}>
      {claim && <div className="claim-ticket">
        <span className={`status status--${claim.status.toLowerCase().replaceAll(' ', '-')}`}>{claim.status}</span>
        <div className="large-qr"><QRArt value={claim.claimCode} /></div>
        <strong className="claim-code">{claim.claimCode}</strong>
        <p><b>{claim.rewardName}</b></p>
        <p>{claim.fulfillment === 'digital'
          ? <>Show this code at <b>{claim.claimLocation.toLowerCase()}</b>. The cashier scans it and your RM10 is applied.</>
          : <>Bring this code to the <b>{claim.claimLocation}</b> to collect your item.</>}</p>
        <small>You can find this code any time under My Redemptions.</small>
      </div>}
    </Modal>
  </>
}
