import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { acceptsCheckIn } from '@/lib/timeDisplay'
import { Award, CalendarDays, ChevronRight, Leaf, Sparkles } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { kg, myt, units } from '@/lib/format'
import { getTier, getTierLabel } from '@/data/tiers'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ItemPhoto, ItemThumbnail } from '@/shared/components/uiHelpers'

type DisplayTier = 'Starter' | 'Bronze' | 'Silver' | 'Gold'

const tierCardAssets = `${import.meta.env.BASE_URL}images/tier-card/`

const TIER_STYLES: Record<
  DisplayTier,
  {
    cardClass: string
    monthlyPillClass: string
    avatarBorderClass: string
    avatarBadgeClass: string
    avatarBadgeIcon: string | null
    tierPillClass: string
    tierBadgeIcon: string | null
    trackBgClass: string
    barBgClass: string
    dotBgClass: string
    dotPillClass: string
    unreachedNodeBorderClass: string
    dividerClass: string
    linkClass: string
    arrowIcon: string
    bronzeLabelClass: string
    silverLabelClass: string
    goldLabelClass: string
  }
> = {
  Starter: {
    cardClass:
      'border-[#cbd5e1] bg-[linear-gradient(153.43deg,#f8fafc_0%,#eff6ff_100%)] max-[767px]:bg-[linear-gradient(143.57deg,#f8fafc_0%,#eff6ff_100%)]',
    monthlyPillClass: 'bg-[#f1f5f9] border-[#cbd5e1] text-[#334155]',
    avatarBorderClass: 'border-[#cbd5e1]',
    avatarBadgeClass: 'bg-[#f1f5f9] border-[#cbd5e1] text-[#334155]',
    avatarBadgeIcon: null,
    tierPillClass: 'bg-[#f1f5f9] border-[#cbd5e1] text-[#334155]',
    tierBadgeIcon: null,
    trackBgClass: 'bg-[#cbd5e199]',
    barBgClass: 'bg-[linear-gradient(to_right,#1d4ed8,#60a5fa)]',
    dotBgClass: 'bg-[#1d4ed8]',
    dotPillClass: 'bg-[#eff6ff] border-[#bfdbfe] text-[#1d4ed8]',
    unreachedNodeBorderClass: 'border-[#cbd5e1]',
    dividerClass: 'border-[#cbd5e1]',
    linkClass: 'text-[#1d4ed8]',
    arrowIcon: `${tierCardAssets}silver-arrow.svg`,
    bronzeLabelClass: 'font-normal text-[#475569]',
    silverLabelClass: 'font-normal text-[#475569]',
    goldLabelClass: 'font-normal text-[#475569]',
  },
  Bronze: {
    cardClass:
      'border-[#e5ba9e] bg-[linear-gradient(153.43deg,#f8fafc_0%,#fbf0e4_100%)] max-[767px]:bg-[linear-gradient(143.57deg,#f8fafc_0%,#fbf0e4_100%)]',
    monthlyPillClass: 'bg-[#fbf0e4] border-[#e5ba9e] text-[#6e3900]',
    avatarBorderClass: 'border-[#e5ba9e]',
    avatarBadgeClass: 'bg-[#fbf0e4] border-[#e5ba9e]',
    avatarBadgeIcon: `${tierCardAssets}bronze-avatar-badge.svg`,
    tierPillClass: 'bg-[#fbf0e4] border-[#e5ba9e] text-[#6e3900]',
    tierBadgeIcon: `${tierCardAssets}bronze-tier-badge.svg`,
    trackBgClass: 'bg-[#e5ba9e80]',
    barBgClass: 'bg-[linear-gradient(to_right,#c27848,#e5ba9e)]',
    dotBgClass: 'bg-[#c27848]',
    dotPillClass: 'bg-[#fbf0e4] border-[#e5ba9e] text-[#6e3900]',
    unreachedNodeBorderClass: 'border-[#e5ba9e]',
    dividerClass: 'border-[#e5ba9e]',
    linkClass: 'text-[#6e3900]',
    arrowIcon: `${tierCardAssets}bronze-arrow.svg`,
    bronzeLabelClass: 'font-semibold text-[#6e3900]',
    silverLabelClass: 'font-normal text-[#475569]',
    goldLabelClass: 'font-normal text-[#475569]',
  },
  Silver: {
    cardClass:
      'border-[#cbd5e1] bg-[linear-gradient(154.12deg,#f8fafc_0%,#edf2f7_100%)] max-[767px]:bg-[linear-gradient(143.57deg,#f8fafc_0%,#edf2f7_100%)]',
    monthlyPillClass: 'bg-[#edf2f7] border-[#cbd5e1] text-[#475569]',
    avatarBorderClass: 'border-[#cbd5e1]',
    avatarBadgeClass: 'bg-[#edf2f7] border-[#cbd5e1]',
    avatarBadgeIcon: `${tierCardAssets}silver-avatar-badge.svg`,
    tierPillClass: 'bg-[#edf2f7] border-[#cbd5e1] text-[#1a1b23]',
    tierBadgeIcon: `${tierCardAssets}silver-tier-badge.svg`,
    trackBgClass: 'bg-[#cbd5e199]',
    barBgClass: 'bg-[linear-gradient(to_right,#c27848,#64748b_50%,#cbd5e1)]',
    dotBgClass: 'bg-[#64748b]',
    dotPillClass: 'bg-[#edf2f7] border-[#cbd5e1] text-[#1a1b23]',
    unreachedNodeBorderClass: 'border-[#cbd5e1]',
    dividerClass: 'border-[#cbd5e1]',
    linkClass: 'text-[#1d4ed8]',
    arrowIcon: `${tierCardAssets}silver-arrow.svg`,
    bronzeLabelClass: 'font-normal text-[#6e3900]',
    silverLabelClass: 'font-semibold text-[#1a1b23]',
    goldLabelClass: 'font-normal text-[#475569]',
  },
  Gold: {
    cardClass:
      'border-[#fcd34d] bg-[linear-gradient(153.43deg,#f8fafc_0%,#fff3c7_100%)] max-[767px]:bg-[linear-gradient(143.57deg,#f8fafc_0%,#fff3c7_100%)]',
    monthlyPillClass: 'bg-[#fff3c7] border-[#fcd34d] text-[#92400e]',
    avatarBorderClass: 'border-[#fcd34d]',
    avatarBadgeClass: 'bg-[#fff3c7] border-[#fcd34d]',
    avatarBadgeIcon: `${tierCardAssets}gold-avatar-badge.svg`,
    tierPillClass: 'bg-[#fff3c7] border-[#fcd34d] text-[#92400e]',
    tierBadgeIcon: `${tierCardAssets}gold-tier-badge.svg`,
    trackBgClass: 'bg-[#fcd34d99]',
    barBgClass: 'bg-[linear-gradient(to_right,#c27848,#d97706_50%,#fcd34d)]',
    dotBgClass: 'bg-[#d97706]',
    dotPillClass: 'bg-[#fff3c7] border-[#fcd34d] text-[#92400e]',
    unreachedNodeBorderClass: 'border-[#fcd34d]',
    dividerClass: 'border-[#fcd34d]',
    linkClass: 'text-[#92400e]',
    arrowIcon: `${tierCardAssets}gold-arrow.svg`,
    bronzeLabelClass: 'font-normal text-[#475569]',
    silverLabelClass: 'font-normal text-[#475569]',
    goldLabelClass: 'font-semibold text-[#92400e]',
  },
}

export function DashboardPage({ go, onOpenItem }: {
  go: (v: string) => void
  onOpenItem: (id: string) => void
}) {
  const {
    data: { me, items, bookings, slots, tickets, leaderboard, booth },
  } = useWorkspace()

  const tier = getTier(me.ecoPoints)
  const tierLabel = getTierLabel(me.ecoPoints)
  const tierKey: DisplayTier = tier.name ?? 'Starter'
  const t = TIER_STYLES[tierKey]
  const ecoPts = Math.max(0, me.ecoPoints)
  // Proportional dot position inside the active Figma track segment (padded off adjacent nodes so pills never collide)
  const dotPct =
    tierKey === 'Starter'
      ? Math.min(24, (ecoPts / 500) * 24)
      : tierKey === 'Bronze'
        ? 18 + Math.min(1, (ecoPts - 500) / 500) * 34
        : tierKey === 'Silver'
          ? 52 + Math.min(1, (ecoPts - 1000) / 2000) * 34
          : 100
  const barPct =
    tierKey === 'Starter'
      ? (ecoPts / 500) * 33.33
      : tierKey === 'Bronze'
        ? dotPct
        : tierKey === 'Silver'
          ? dotPct
          : 100
  const barWidth = `${barPct.toFixed(2)}%`
  const activeBooking = bookings.find((b) => b.status === 'CONFIRMED')
  const activeTicket = tickets.find(
    (tk) => !['COMPLETED', 'NO_SHOW', 'EVICTED', 'LEFT'].includes(tk.status),
  )
  const openSlot = acceptsCheckIn(booth, useAuthoritativeNow()) &&
    slots.find((x) => x.status === 'OPEN' && x.id === booth?.slotId)
  const nextSlot = activeBooking ? slots.find((x) => x.id === activeBooking.slotId) : undefined

  const completedItems = items.filter((i) => i.status === 'REUSED' || i.status === 'RECYCLED')
  const reusedItems = items.filter((i) => i.status === 'REUSED')
  const reusedCount = reusedItems.length
  const repairedCount = reusedItems.filter((i) => i.outcome === 'REPAIRED_TO_REUSE').length
  const recycledCount = items.filter((i) => i.status === 'RECYCLED').length
  const inspectingCount = items.length - completedItems.length
  const divertedUnits = completedItems.reduce((n, i) => n + units(i.actualWeightKg ?? 0), 0)
  const divertedKg = divertedUnits / 100
  const co2Saved = (divertedKg * 1.39).toFixed(2)
  const monthPts = leaderboard.find((a) => a.mine)?.monthly ?? 0
  const initials = me.name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const divertedPct = Math.min(100, Math.round((completedItems.length / Math.max(1, items.length)) * 100))

  const impactDots = [
    ...Array(Math.min(12, inspectingCount)).fill('bg-amber-400'),
    ...Array(Math.min(12, reusedCount)).fill('bg-emerald-500'),
    ...Array(Math.min(12, recycledCount)).fill('bg-blue-500'),
  ].slice(0, 18)

  return (
    <div className="space-y-5">
      {/* Contextual Left-Accent Banner */}
      <section
        className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 lg:flex rounded-xl border border-slate-200/90 border-l-[3px] bg-white px-4 py-4 sm:px-5 ${
          activeTicket
            ? 'border-l-emerald-500'
            : activeBooking
              ? 'border-l-[#1D4ED8]'
              : openSlot
                ? 'border-l-amber-500'
                : 'border-l-[#1D4ED8]'
        }`}
      >
        <div
          className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center ${
            activeTicket
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-blue-50 text-[#1D4ED8]'
          }`}
        >
          {activeTicket ? <Sparkles className="w-5 h-5" /> : <CalendarDays className="w-5 h-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-bold text-[#0F172A]">
            {activeTicket
              ? `Live Queue Ticket · ${activeTicket.number} (${activeTicket.status === 'CALLED' ? 'Called' : activeTicket.status === 'SERVING' ? 'Serving' : activeTicket.status === 'SKIPPED' ? 'Skipped' : 'Waiting'})`
              : activeBooking
                ? `Upcoming Priority Drop-Off · ${activeBooking.number}`
                : openSlot
                  ? 'Atrium Booth A is LIVE now: ready to drop off e-waste'
                  : 'Atrium Booth A · Drop-Off Schedule'}
          </div>
          <div className="text-[12.5px] text-[#64748B] mt-0.5 tabular-nums">
            {activeTicket
              ? activeTicket.status === 'CALLED'
                ? 'Go to the Atrium Booth A counter now.'
                : `Queue skips used: ${activeTicket.skips}/${activeTicket.bookingId ? 3 : 2}`
              : activeBooking && nextSlot
                ? `${myt(nextSlot.start)} MYT · ${activeBooking.items.length} declared item${activeBooking.items.length === 1 ? '' : 's'}`
                : 'Mon, Wed & Fri · 09:00–11:00 and 15:00–17:00 MYT'}
          </div>
        </div>
        <div className="col-span-full grid grid-cols-2 gap-2.5 w-full lg:flex lg:w-auto lg:shrink-0">
          <button
            type="button"
            onClick={() => go('Live Queue')}
            className="min-w-0 whitespace-nowrap h-11 px-2 lg:px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-[#334155] transition-colors"
          >
            Live Queue
          </button>
          <button
            type="button"
            onClick={() => go('Book Slot')}
            className="min-w-0 whitespace-nowrap h-11 px-2 lg:px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold transition-colors"
          >
            {activeBooking ? 'View Booking' : 'Book Slot'}
          </button>
        </div>
      </section>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Recycler Level & Progress Card (exact Figma layout & palette, desktop + mobile) */}
          <section
            className={`rounded-[16px] border border-solid p-[20px] flex flex-col gap-[16px] drop-shadow-[0px_1px_1px_#0000000d] ${t.cardClass}`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 w-full">
              <h2 className="m-0 text-[16px] leading-[24px] font-semibold text-[#1a1b23] tracking-normal whitespace-nowrap">
                Recycler Level<span className="max-[767px]:hidden"> &amp; Progress</span>
              </h2>
              <span
                className={`shrink-0 px-[11px] py-[5px] rounded-[9999px] border border-solid text-[12px] leading-[16px] font-semibold tabular-nums whitespace-nowrap ${t.monthlyPillClass}`}
              >
                +{monthPts} pts this month
              </span>
            </div>

            {/* User Profile & Current Tier */}
            <div className="flex items-center justify-between gap-3 w-full">
              <div className="flex items-center gap-[12px] min-w-0">
                <div className="relative shrink-0">
                  <div
                    className={`size-[44px] rounded-[9999px] border-2 border-solid bg-[linear-gradient(135deg,#3b82f6_0%,#1d4ed8_100%)] text-white font-bold text-[12px] flex items-center justify-center shadow-[0px_1px_2px_0px_#0000000d] ${t.avatarBorderClass}`}
                  >
                    {initials}
                  </div>
                  <span
                    className={`absolute -bottom-[2px] -right-[2px] size-[20px] rounded-[9999px] border border-solid flex items-center justify-center p-px drop-shadow-[0px_1px_1px_#0000000d] ${t.avatarBadgeClass}`}
                  >
                    {t.avatarBadgeIcon ? (
                      <img
                        src={t.avatarBadgeIcon}
                        alt=""
                        width={12.02}
                        height={16}
                        className="block shrink-0"
                      />
                    ) : (
                      <Award className="w-3 h-3" aria-hidden="true" />
                    )}
                  </span>
                </div>
                <div className="flex flex-col items-start min-w-0">
                  <div className="text-[14px] leading-[20px] font-semibold text-[#1a1b23] truncate max-w-full">
                    {me.name}
                  </div>
                  <div className="text-[12px] leading-[18px] font-normal text-[#475569] whitespace-nowrap">
                    {tierLabel} Recycler
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => go('Profile')}
                className={`shrink-0 px-[11px] py-[5px] rounded-[9999px] border border-solid text-[12px] leading-[16px] font-semibold inline-flex items-center gap-[4px] whitespace-nowrap hover:opacity-90 transition-opacity ${t.tierPillClass}`}
              >
                {t.tierBadgeIcon ? (
                  <img
                    src={t.tierBadgeIcon}
                    alt=""
                    width={14.02}
                    height={20}
                    className="block shrink-0"
                  />
                ) : (
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{tierLabel} Tier</span>
              </button>
            </div>

            {/* Tier Progress Bar */}
            <div className="relative w-full">
              <div className="relative h-[32px] w-full">
                {/* Track */}
                <div
                  className={`absolute left-[14px] right-[14px] top-[12px] h-[8px] rounded-[9999px] overflow-hidden ${t.trackBgClass}`}
                >
                  <div
                    className={`h-full rounded-[9999px] transition-all duration-500 ${t.barBgClass}`}
                    style={{ width: barWidth }}
                  />
                </div>

                {/* Nodes & Current Dot */}
                <div className="absolute inset-y-0 left-[14px] right-[14px] pointer-events-none">
                  {/* Bronze Node */}
                  <div
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: tierKey === 'Starter' ? '33.33%' : '0%' }}
                  >
                    {tierKey === 'Starter' ? (
                      <div
                        className={`size-[28px] rounded-[9999px] bg-white border-2 border-solid shadow-[0px_1px_2px_0px_#0000000d] ${t.unreachedNodeBorderClass}`}
                      />
                    ) : (
                      <div
                        className={`rounded-[9999px] border-2 border-solid border-[#c27848] flex items-center justify-center p-[2px] bg-[linear-gradient(135deg,#fbf0e4_0%,#c27848_100%)] ${
                          tierKey === 'Bronze'
                            ? 'size-[32px] shadow-[0px_0px_0px_4px_#fbf0e4,0px_4px_6px_-1px_#0000001a,0px_2px_4px_-2px_#0000001a]'
                            : 'size-[28px] drop-shadow-[0px_1px_1px_#0000000d]'
                        }`}
                      >
                        <span
                          className={`size-[10px] rounded-[9999px] ${
                            tierKey === 'Bronze' ? 'bg-[#ffffffcc]' : 'bg-[#ffffffb3]'
                          }`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Silver Node */}
                  <div
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left:
                        tierKey === 'Silver'
                          ? '33.33%'
                          : tierKey === 'Gold'
                            ? '50%'
                            : '66.67%',
                    }}
                  >
                    {tierKey === 'Starter' || tierKey === 'Bronze' ? (
                      <div
                        className={`size-[28px] rounded-[9999px] bg-white border-2 border-solid shadow-[0px_1px_2px_0px_#0000000d] ${t.unreachedNodeBorderClass}`}
                      />
                    ) : (
                      <div
                        className={`rounded-[9999px] border-2 border-solid border-[#64748b] flex items-center justify-center p-[2px] bg-[linear-gradient(135deg,#ffffff_0%,#64748b_100%)] ${
                          tierKey === 'Silver'
                            ? 'size-[32px] shadow-[0px_0px_0px_4px_#edf2f7,0px_4px_6px_-1px_#0000001a,0px_2px_4px_-2px_#0000001a]'
                            : 'size-[28px] drop-shadow-[0px_1px_1px_#0000000d]'
                        }`}
                      >
                        <span
                          className={`size-[10px] rounded-[9999px] ${
                            tierKey === 'Silver' ? 'bg-[#ffffffcc]' : 'bg-[#ffffffb3]'
                          }`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Gold Node */}
                  <div className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2">
                    {tierKey === 'Gold' ? (
                      <div className="size-[32px] rounded-[9999px] border-2 border-solid border-[#d97706] flex items-center justify-center p-[2px] bg-[linear-gradient(135deg,#fff3c7_0%,#d97706_100%)] shadow-[0px_0px_0px_4px_#fff3c7,0px_4px_6px_-1px_#0000001a,0px_2px_4px_-2px_#0000001a]">
                        <span className="size-[10px] rounded-[9999px] bg-[#ffffffcc]" />
                      </div>
                    ) : (
                      <div
                        className={`size-[28px] rounded-[9999px] bg-white border-2 border-solid shadow-[0px_1px_2px_0px_#0000000d] ${t.unreachedNodeBorderClass}`}
                      />
                    )}
                  </div>

                  {/* Current User Dot (Starter / Bronze / Silver only) */}
                  {tierKey !== 'Gold' && (
                    <div
                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-[14px] rounded-[9999px] border-2 border-solid border-white shadow-[0px_1px_2px_0px_#0000000d] z-10 ${t.dotBgClass}`}
                      style={{ left: `${dotPct.toFixed(2)}%` }}
                    />
                  )}
                </div>
              </div>

              {/* Labels & Current Points Pill */}
              <div className="relative pt-[6px] h-[37px] text-[12px] whitespace-nowrap">
                {tierKey !== 'Starter' && (
                  <div className="absolute left-0 top-[6px] text-left">
                    <div className={`leading-[15px] ${t.bronzeLabelClass}`}>Bronze</div>
                    <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                      500 pts
                    </div>
                  </div>
                )}

                <div className="absolute inset-x-[14px] top-[6px]">
                  {tierKey === 'Starter' && (
                    <div
                      className="absolute top-0 -translate-x-1/2 text-center"
                      style={{ left: '33.33%' }}
                    >
                      <div className={`leading-[15px] ${t.bronzeLabelClass}`}>Bronze</div>
                      <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                        500 pts
                      </div>
                    </div>
                  )}

                  {tierKey !== 'Gold' && (
                    <div
                      className={`absolute top-0 px-[9px] py-[3px] rounded-[9999px] border border-solid text-[12px] leading-[16px] font-semibold text-center tabular-nums ${t.dotPillClass} ${
                        tierKey === 'Starter' && dotPct < 8
                          ? 'translate-x-0'
                          : tierKey === 'Starter'
                            ? '-translate-x-1/2 max-[767px]:!left-0 max-[767px]:translate-x-0'
                            : '-translate-x-1/2'
                      }`}
                      style={
                        tierKey === 'Starter' && dotPct < 8
                          ? { left: '0%' }
                          : { left: `${dotPct.toFixed(2)}%` }
                      }
                    >
                      {ecoPts.toLocaleString()} pts
                    </div>
                  )}

                  <div
                    className="absolute top-0 -translate-x-1/2 text-center"
                    style={{
                      left:
                        tierKey === 'Silver'
                          ? '33.33%'
                          : tierKey === 'Gold'
                            ? '50%'
                            : '66.67%',
                    }}
                  >
                    <div className={`leading-[15px] ${t.silverLabelClass}`}>Silver</div>
                    <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                      1,000 pts
                    </div>
                  </div>
                </div>

                <div className="absolute right-0 top-[6px] text-right">
                  <div className={`leading-[15px] ${t.goldLabelClass}`}>Gold</div>
                  <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                    3,000 pts
                  </div>
                </div>
              </div>
            </div>

            {/* Footer - See Rewards */}
            <div
              className={`border-t border-solid w-full ${t.dividerClass}`}
            >
              <button
                type="button"
                onClick={() => go('Rewards')}
                className={`text-[14px] leading-[20px] font-medium hover:underline flex w-full min-h-11 items-center justify-between gap-[4px] whitespace-nowrap ${t.linkClass}`}
              >
                <span>See Rewards</span>
                <img
                  src={t.arrowIcon}
                  alt=""
                  width={14.02}
                  height={20}
                  className="block shrink-0"
                />
              </button>
            </div>
          </section>

          {/* Your Recycling Impact Card */}
          <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">Your Recycling Impact</h2>
              <Pill tone="emerald">{divertedPct}% diverted</Pill>
            </div>
            <div className="mt-4 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:gap-x-6 tabular-nums">
              <div className="flex flex-col items-center text-center">
                <div className="relative size-20 sm:size-[108px] grid place-items-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#E2E8F0" strokeWidth="10" />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="10"
                      strokeLinecap="round"
                      pathLength="100"
                      strokeDasharray={`${divertedPct} 100`}
                    />
                  </svg>
                  <Leaf className="w-7 h-7 text-emerald-700 absolute" />
                </div>
                <span className="mt-2 px-1 sm:px-3 py-1 rounded-full bg-[#DCFCE7] text-[#14532D] text-[12px] font-bold tabular-nums">
                  {co2Saved} kg CO₂
                </span>
                <span className="mt-1 text-[11.5px] font-medium text-[#059669]">
                  {Number(co2Saved) > 0 ? Math.round(Number(co2Saved) / 12) : 0} tree saved equiv.
                </span>
              </div>

              <div className="min-w-0 space-y-4">
                <div>
                  <div className="text-[12px] text-[#64748B]">E-waste diverted</div>
                  <div className="text-[15px] font-extrabold text-[#0F172A] mt-0.5 tabular-nums">
                    {kg(divertedKg)} <span className="text-[12px] text-slate-400 font-normal">(You)</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#10B981] rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(items.length ? 8 : 0, divertedPct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#0F172A]">Items handed in</span>
                    <span className="text-[#64748B] tabular-nums">{items.length} total</span>
                  </div>
                  {impactDots.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      {impactDots.map((cls, i) => (
                        <span key={i} className={`w-2.5 h-2.5 rounded-full ${cls}`} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="col-span-full flex flex-wrap items-center gap-2">
              <Pill tone="amber">{inspectingCount} in progress</Pill>
              <Pill tone="emerald">
                {reusedCount} reused{repairedCount > 0 ? ` (${repairedCount} repaired)` : ''}
              </Pill>
              <Pill tone="blue">{recycledCount} recycled</Pill>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Recent Items */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">Recent Items</h2>
            <button
              type="button"
              onClick={() => go('My Items')}
              className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-0.5"
            >
              View all
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {items.length === 0 ? (
            <div className="flex-1 grid place-items-center py-12 px-5 text-center text-[13px] text-slate-500">
              No items handed in yet. Book a slot at Atrium Booth A to start earning
              Eco-Points.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {items
                .slice(-6)
                .reverse()
                .map((i) => (
                  <div
                    key={i.id}
                    className="relative flex items-center gap-2 sm:pr-5 hover:bg-slate-50/75"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenItem(i.id)}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 px-3 py-3.5 sm:pl-5 sm:pr-0 sm:gap-x-3 min-w-0 flex-1 text-left active:bg-slate-100 after:absolute after:inset-0"
                    >
                      <div className="row-span-2">
                        {i.photo ? (
                          <ItemPhoto imageUrl={i.photo} alt={i.model} size="sm" />
                        ) : (
                          <ItemThumbnail item={i} size="sm" />
                        )}
                      </div>
                      <div className="font-bold text-[13.5px] text-[#0F172A] truncate">
                        {i.model}
                      </div>
                      <div className="shrink-0 sm:row-span-2">
                        <Pill value={i.status} />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex min-w-0 items-center gap-1.5 text-[12px] text-[#64748B] tabular-nums">
                        <span className="whitespace-nowrap shrink-0">{i.id}</span>
                        <span className="shrink-0">·</span>
                        <span className="min-w-0 truncate">{CATEGORY_LABELS[i.category]}</span>
                      </div>
                    </button>
                    <CopyIdButton value={i.id} label="Item ID" className="relative max-sm:hidden" />
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
