import { useEffect, useState } from 'react'
import { useAppState } from '@/state/AppContext'
import { ApiError } from '@/services/mockApi'
import type { Redemption, RewardIconKey } from '@/types'
import {
  ArrowUpRight,
  Award,
  Box,
  CircleDollarSign,
  Gift,
  Leaf,
} from 'lucide-react'
import { PageHeading } from '@/shared/components/PageHeading'
import { Tabs } from '@/shared/components/Tabs'
import { RewardsCatalogue } from '../components/rewards/RewardsCatalogue'
import { PointsHistoryView, RedemptionsView } from '../components/rewards/RedemptionsView'
import { ClaimTicketModal, RedeemConfirmModal } from '../components/rewards/RewardModals'

function useIsMobile(query = '(max-width: 767px)') {
  const [match, setMatch] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  )
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

export const REWARD_ICONS: Record<RewardIconKey, typeof Gift> = {
  tumbler: CircleDollarSign,
  tote: Gift,
  voucher: Award,
  organizer: Box,
}

export function RewardsScreen({ notify: _notify }: { notify: (message: string) => void }) {
  const { data, redeem, pending } = useAppState()
  const [tab, setTab] = useState('Catalogue')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [claim, setClaim] = useState<Redemption | null>(null)
  const [sort, setSort] = useState('Recommended')
  const [category, setCategory] = useState('All')
  const [stockFilter, setStockFilter] = useState('All Items')
  const mobile = useIsMobile()
  const balance = data.user.availablePoints
  const selected = data.rewards.find((r) => r.id === selectedId) ?? null
  const close = () => {
    if (!pending) {
      setSelectedId(null)
      setError('')
    }
  }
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

  return (
    <>
      <PageHeading
        title="Rewards"
        action={
          <div className="rewards-tabs m-0 flex-none [&_.tabs]:inline-flex [&_.tabs]:w-auto [&_.tabs]:p-1 [&_.tabs]:gap-[2px] [&_.tabs]:border-0 [&_.tabs]:rounded-full [&_.tabs]:bg-[#F1F5F9] [&_.tabs]:overflow-visible max-[639px]:[&_.tabs]:p-[3px] [&_.tabs_button]:h-9 [&_.tabs_button]:px-[18px] [&_.tabs_button]:border-0 [&_.tabs_button]:rounded-full [&_.tabs_button]:bg-transparent [&_.tabs_button]:text-[#475569] [&_.tabs_button]:text-[14px] [&_.tabs_button]:font-medium max-[767px]:[&_.tabs_button]:h-[34px] max-[767px]:[&_.tabs_button]:px-4 max-[767px]:[&_.tabs_button]:text-[14px] max-[767px]:[&_.tabs_button]:flex-none max-[639px]:[&_.tabs_button]:h-7 max-[639px]:[&_.tabs_button]:px-[10px] max-[639px]:[&_.tabs_button]:text-[12px] max-[639px]:[&_.tabs_button]:whitespace-nowrap [&_.tabs_button.active]:bg-[#fff] [&_.tabs_button.active]:text-[#2563EB] [&_.tabs_button.active]:font-semibold [&_.tabs_button.active]:shadow-[0_1px_2px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.06)] [&_.tabs_button.active]:border-b-0">
            <Tabs
              tabs={['Catalogue', 'My Redemptions']}
              active={tab === 'Points History' ? '' : tab}
              onChange={setTab}
            />
          </div>
        }
      />
      {tab !== 'My Redemptions' && (
        <div className="points-hero relative overflow-hidden flex items-center justify-between gap-5 min-h-0 rounded-[var(--r-panel)] bg-[image:var(--apc-gradient)] text-[#fff] py-6 px-8 mb-0 [&>*]:relative [&>*]:z-[1] [&_::selection]:bg-[rgba(147,197,253,0.35)] [&_::selection]:text-[#fff] before:content-[''] before:absolute before:inset-0 before:pointer-events-none before:opacity-50 before:[background-image:radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] before:[background-size:18px_18px] before:[mask-image:linear-gradient(90deg,transparent_40%,#000)] after:content-[''] after:absolute after:right-[-60px] after:top-[-80px] after:w-[340px] after:h-[340px] after:rounded-full after:[background:radial-gradient(circle,rgba(96,165,250,0.28),transparent_65%)] after:pointer-events-none max-[767px]:flex-row max-[767px]:items-center max-[767px]:justify-between max-[767px]:min-h-[116px] max-[767px]:p-[18px] max-[767px]:rounded-[16px] max-[767px]:gap-3 [&_p]:text-[#F3F7FB] [&_small]:text-[#F3F7FB]">
          <div className="points-hero-main min-w-0 flex-1">
            <p className="flex items-center gap-2 m-0 mb-[6px] text-[14px] max-[767px]:text-[13px] whitespace-nowrap overflow-hidden text-ellipsis">
              <Leaf size={16} />{' '}
              <span className="hero-label-full max-[360px]:hidden">Available Green Points</span>
              <span className="hero-label-short hidden max-[360px]:inline">Green Points</span>
            </p>
            <h2 className="text-[#FFFFFF] text-[40px] max-[767px]:text-[30px] font-extrabold leading-[1.05] tracking-[-0.02em] m-0 bg-none tabular-nums">
              {balance.toLocaleString()}
            </h2>
          </div>
          {tab === 'Points History' ? (
            <button
              className="points-hero-cta shrink-0 whitespace-nowrap inline-flex items-center text-[#fff] cursor-pointer rounded-full border border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] h-auto py-[7px] px-[14px] text-[14px] font-medium gap-1 hover:bg-[rgba(255,255,255,0.18)] max-[767px]:py-[6px] max-[767px]:px-[14px] max-[767px]:text-[12px] max-[380px]:h-8 max-[380px]:px-[10px]"
              onClick={() => setTab('Catalogue')}
            >
              Back to catalogue
            </button>
          ) : (
            <button
              className="points-hero-cta shrink-0 whitespace-nowrap inline-flex items-center text-[#fff] cursor-pointer rounded-full border border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] h-auto py-[7px] px-[14px] text-[14px] font-medium gap-1 hover:bg-[rgba(255,255,255,0.18)] max-[767px]:py-[6px] max-[767px]:px-[14px] max-[767px]:text-[12px] max-[380px]:h-8 max-[380px]:px-[10px]"
              onClick={() => setTab('Points History')}
            >
              Points history <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      )}
      {tab === 'Catalogue' && (
        <RewardsCatalogue
          rewards={data.rewards}
          balance={balance}
          mobile={mobile}
          category={category}
          onCategoryChange={setCategory}
          stockFilter={stockFilter}
          onStockFilterChange={setStockFilter}
          sort={sort}
          onSortChange={setSort}
          onClearFilters={() => {
            setCategory('All')
            setStockFilter('All Items')
          }}
          rewardIcons={REWARD_ICONS}
          onSelectReward={(id) => {
            setError('')
            setSelectedId(id)
          }}
        />
      )}
      {tab === 'My Redemptions' && (
        <RedemptionsView
          redemptions={data.redemptions}
          mobile={mobile}
          onShowClaim={setClaim}
        />
      )}
      {tab === 'Points History' && <PointsHistoryView entries={data.pointsHistory} />}
      <RedeemConfirmModal
        selected={selected}
        balance={balance}
        pending={pending}
        error={error}
        onClose={close}
        onConfirm={confirm}
      />
      <ClaimTicketModal
        claim={claim}
        onClose={() => setClaim(null)}
        onViewRedemptions={() => {
          setClaim(null)
          setTab('My Redemptions')
        }}
      />
    </>
  )
}
