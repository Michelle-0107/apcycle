import type { Reward, RewardIconKey } from '@/types'
import { Gift, Leaf, Lock, Zap } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { FilterSelect } from './FilterSelect'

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

const stockLevel = (n: number) =>
  n === 0 ? 'out' : n <= 3 ? 'critical' : n <= 6 ? 'low' : 'ok'

export function RewardsCatalogue({
  rewards,
  balance,
  mobile,
  category,
  onCategoryChange,
  stockFilter,
  onStockFilterChange,
  sort,
  onSortChange,
  onClearFilters,
  rewardIcons,
  onSelectReward,
}: {
  rewards: Reward[]
  balance: number
  mobile: boolean
  category: string
  onCategoryChange: (value: string) => void
  stockFilter: string
  onStockFilterChange: (value: string) => void
  sort: string
  onSortChange: (value: string) => void
  onClearFilters: () => void
  rewardIcons: Record<RewardIconKey, typeof Gift>
  onSelectReward: (id: string) => void
}) {
  const categories = ['All', ...Array.from(new Set(rewards.map((r) => r.category)))]
  const stockOk = (n: number) =>
    stockFilter === 'In Stock'
      ? n > 0
      : stockFilter === 'Low Stock'
        ? n > 0 && n <= 5
        : stockFilter === 'Plenty Available'
          ? n > 10
          : true
  const shown = [...rewards]
    .filter((item) => category === 'All' || item.category === category)
    .filter((item) => stockOk(item.stock))
    .sort((x, y) =>
      sort === 'Points: Low to High'
        ? x.cost - y.cost
        : sort === 'Points: High to Low'
          ? y.cost - x.cost
          : sort === 'Stock: Low to High'
            ? x.stock - y.stock
            : sort === 'Stock: High to Low'
              ? y.stock - x.stock
              : 0,
    )
  const filtersActive = category !== 'All' || stockFilter !== 'All Items'

  return (
    <>
      <div className="rewards-filterbar flex flex-row flex-nowrap justify-end items-center gap-2 my-5 mb-4 max-[767px]:flex max-[767px]:flex-nowrap max-[767px]:gap-[6px] max-[767px]:justify-stretch max-[767px]:my-5 max-[767px]:mb-[14px]">
        <FilterSelect
          value={category}
          onChange={onCategoryChange}
          options={categories}
          ariaLabel="Filter by type"
          label={(c) => (mobile ? (c === 'All' ? 'All Types' : c) : `Type: ${c}`)}
        />
        <FilterSelect
          value={stockFilter}
          onChange={onStockFilterChange}
          options={['All Items', 'In Stock', 'Low Stock', 'Plenty Available']}
          ariaLabel="Filter by stock"
          label={(o) =>
            mobile
              ? o === 'All Items'
                ? 'All Stock'
                : o === 'Low Stock'
                  ? 'Low (\u2264 5)'
                  : o === 'Plenty Available'
                    ? 'Plenty (> 10)'
                    : 'In stock'
              : `Stock: ${o === 'Low Stock' ? 'Low (\u2264 5)' : o === 'Plenty Available' ? 'Plenty (> 10)' : o === 'In Stock' ? 'In stock' : 'All'}`
          }
        />
        <FilterSelect
          value={sort}
          onChange={onSortChange}
          options={[
            'Recommended',
            'Points: Low to High',
            'Points: High to Low',
            'Stock: Low to High',
            'Stock: High to Low',
          ]}
          ariaLabel="Sort rewards"
          label={(o) => (mobile ? o : `Sort: ${o}`)}
        />
      </div>
      <div className="reward-grid grid grid-cols-4 max-[1050px]:grid-cols-2 max-[767px]:grid-cols-2 max-[460px]:grid-cols-1 max-[380px]:grid-cols-1 gap-5 max-[767px]:gap-[10px] mt-0">
        {shown.map((item) => {
          const RewardIcon = rewardIcons[item.icon] ?? Gift
          const level = stockLevel(item.stock)
          const short = item.cost - balance
          const catSlug = item.category.toLowerCase().replace(/[^a-z]+/g, '-')
          return (
            <Card className={`reward-card reward-card--${catSlug} flex flex-col overflow-hidden`} key={item.id}>
              <div
                className={`reward-image h-[132px] max-[767px]:h-[108px] relative flex flex-col items-center justify-center p-3 ${CATEGORY_IMAGE_BG[catSlug] || 'bg-[#EFF6FF]'}`}
              >
                <span className="reward-category absolute top-3 left-3 right-auto z-[1] inline-flex items-center gap-1 text-[11px] font-semibold leading-[1.3] tracking-normal py-1 px-2 rounded-full w-auto h-auto max-w-[calc(50%-14px)] whitespace-nowrap overflow-hidden text-ellipsis bg-[rgba(255,255,255,0.85)] text-[var(--solder)]">
                  <span className="cat-full max-[767px]:hidden">{item.category}</span>
                  <span className="cat-short hidden max-[767px]:inline">
                    {item.category === 'Merchandise' ? 'Merch' : item.category}
                  </span>
                </span>
                <span
                  className={`stock-pill stock-pill--${level} absolute top-3 right-3 left-auto z-[1] inline-flex items-center gap-1 text-[11px] font-semibold leading-[1.3] tracking-normal py-1 px-2 rounded-full w-auto h-auto max-w-[calc(50%-14px)] whitespace-nowrap overflow-hidden text-ellipsis border [&_svg]:w-3 [&_svg]:h-3 [&_svg]:flex-none ${STOCK_PILL_TONE[level]}`}
                >
                  {level === 'out' ? (
                    'Sold out'
                  ) : level === 'critical' ? (
                    <>
                      <Zap size={12} /> Only {item.stock} left
                    </>
                  ) : (
                    `${item.stock} left`
                  )}
                </span>
                <span
                  className={`reward-icon w-16 h-16 max-[767px]:w-[52px] max-[767px]:h-[52px] rounded-full grid place-items-center bg-[#fff] text-[0px] mt-[14px] [&_svg]:w-7 [&_svg]:h-7 ${CATEGORY_ICON_COLOR[catSlug] || '[&_svg]:text-[#2563EB]'}`}
                >
                  <RewardIcon />
                </span>
              </div>
              <div className="p-4 flex flex-col flex-1">
                <h3 className="min-h-0 text-[15px] m-0 mb-1">{item.name}</h3>
                <p className="reward-note m-0 mb-3 text-[13px] leading-[1.45] text-[var(--muted)] line-clamp-2 min-h-[2.5rem]">
                  {item.description}
                </p>
                <strong className="mt-auto mb-3 text-[14px] text-[var(--board)]">
                  <Leaf size={15} /> {item.cost.toLocaleString()} points
                </strong>
                <Button
                  full
                  className="h-auto min-h-10 py-2 px-[10px] whitespace-normal leading-[1.3] text-center max-[767px]:gap-[5px] max-[767px]:[&_svg]:w-[13px] max-[767px]:[&_svg]:h-[13px] max-[767px]:[&_svg]:flex-none bg-[#2563EB] text-[#fff] hover:bg-[#1D4ED8] disabled:bg-[#F1F5F9] disabled:text-[#64748B] disabled:border disabled:border-[#E2E8F0] disabled:shadow-none disabled:cursor-not-allowed disabled:opacity-100 disabled:transform-none disabled:gap-[6px] disabled:[&_svg]:text-[#94A3B8]"
                  disabled={short > 0 || item.stock === 0}
                  onClick={() => onSelectReward(item.id)}
                >
                  {item.stock === 0 ? (
                    'Out of stock'
                  ) : short > 0 ? (
                    <>
                      <Lock size={14} />{' '}
                      <span className="lbl-full max-[767px]:hidden">
                        Need {short.toLocaleString()} more points
                      </span>
                      <span className="lbl-short hidden max-[767px]:inline">
                        Need {short.toLocaleString()} pts
                      </span>
                    </>
                  ) : (
                    'Redeem'
                  )}
                </Button>
              </div>
            </Card>
          )
        })}
        {!shown.length && (
          <div className="empty-state">
            <Gift size={28} />
            <strong>{filtersActive ? 'No rewards match these filters' : 'Nothing to redeem yet'}</strong>
            <span>
              {filtersActive
                ? 'Try another category or stock level.'
                : 'Recycle a few more items to unlock rewards.'}
            </span>
            {filtersActive && (
              <Button className="mt-[10px]" variant="secondary" size="sm" onClick={onClearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
