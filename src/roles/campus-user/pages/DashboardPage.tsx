import { ArrowRight, Award, CalendarDays, ChevronRight, Leaf, Sparkles } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { kg, myt, units } from '@/lib/format'
import { getTier, getTierLabel } from '@/data/tiers'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ItemPhoto, ItemThumbnail } from '@/shared/components/uiHelpers'

type DisplayTier = 'Starter' | 'Bronze' | 'Silver' | 'Gold'

const TIER_STYLES: Record<
  DisplayTier,
  {
    pill: string
    cardBg: string
    cardBorder: string
    avatarBorder: string
    pillBg: string
    pillBorder: string
    monthlyPillColor: string
    tierPillColor: string
    trackBg: string
    barBg: string
    barWidth: string
    dotBg: string
    dotPillColor: string
    unreachedNodeBorder: string
    divider: string
    linkColor: string
    bronzeLabelColor: string
    silverLabelColor: string
    goldLabelColor: string
  }
> = {
  Starter: {
    pill: 'Starter Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(239, 246, 255) 100%)',
    cardBorder: '#CBD5E1',
    avatarBorder: '#CBD5E1',
    pillBg: '#F1F5F9',
    pillBorder: '#CBD5E1',
    monthlyPillColor: '#334155',
    tierPillColor: '#334155',
    trackBg: 'rgba(203, 213, 225, 0.6)',
    barBg: 'linear-gradient(to right, #1D4ED8, #60A5FA)',
    barWidth: '0%',
    dotBg: '#1D4ED8',
    dotPillColor: '#1E40AF',
    unreachedNodeBorder: '#CBD5E1',
    divider: '#E2E8F0',
    linkColor: '#1D4ED8',
    bronzeLabelColor: '#475569',
    silverLabelColor: '#475569',
    goldLabelColor: '#475569',
  },
  Bronze: {
    pill: 'Bronze Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(251, 240, 228) 100%)',
    cardBorder: '#E5BA9E',
    avatarBorder: '#E5BA9E',
    pillBg: '#FBF0E4',
    pillBorder: '#E5BA9E',
    monthlyPillColor: '#6E3900',
    tierPillColor: '#6E3900',
    trackBg: 'rgba(229, 186, 158, 0.5)',
    barBg: 'linear-gradient(to right, #C27848, #E5BA9E)',
    barWidth: '33.33%',
    dotBg: '#C27848',
    dotPillColor: '#6E3900',
    unreachedNodeBorder: '#E5BA9E',
    divider: '#E5BA9E',
    linkColor: '#6E3900',
    bronzeLabelColor: '#6E3900',
    silverLabelColor: '#475569',
    goldLabelColor: '#475569',
  },
  Silver: {
    pill: 'Silver Tier',
    cardBg: 'linear-gradient(154.12deg, rgb(248, 250, 252) 0%, rgb(237, 242, 247) 100%)',
    cardBorder: '#CBD5E1',
    avatarBorder: '#CBD5E1',
    pillBg: '#EDF2F7',
    pillBorder: '#CBD5E1',
    monthlyPillColor: '#475569',
    tierPillColor: '#1A1B23',
    trackBg: 'rgba(203, 213, 225, 0.6)',
    barBg: 'linear-gradient(to right, #C27848, #64748B, #CBD5E1)',
    barWidth: '66.67%',
    dotBg: '#64748B',
    dotPillColor: '#1A1B23',
    unreachedNodeBorder: '#CBD5E1',
    divider: '#CBD5E1',
    linkColor: '#1D4ED8',
    bronzeLabelColor: '#6E3900',
    silverLabelColor: '#1A1B23',
    goldLabelColor: '#475569',
  },
  Gold: {
    pill: 'Gold Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(255, 243, 199) 100%)',
    cardBorder: '#FCD34D',
    avatarBorder: '#FCD34D',
    pillBg: '#FFF3C7',
    pillBorder: '#FCD34D',
    monthlyPillColor: '#92400E',
    tierPillColor: '#92400E',
    trackBg: 'rgba(252, 211, 77, 0.6)',
    barBg: 'linear-gradient(to right, #C27848, #D97706, #FCD34D)',
    barWidth: '100%',
    dotBg: '#D97706',
    dotPillColor: '#92400E',
    unreachedNodeBorder: '#FCD34D',
    divider: '#FCD34D',
    linkColor: '#92400E',
    bronzeLabelColor: '#475569',
    silverLabelColor: '#475569',
    goldLabelColor: '#92400E',
  },
}

export function DashboardPage({ go }: { go: (v: string) => void }) {
  const {
    data: { me, items, bookings, slots, tickets, leaderboard },
  } = useWorkspace()

  const tier = getTier(me.ecoPoints)
  const tierLabel = getTierLabel(me.ecoPoints)
  const tierKey: DisplayTier = tier.name ?? 'Starter'
  const t = TIER_STYLES[tierKey]
  const starterPct = Math.max(0, Math.min(25, (me.ecoPoints / 500) * 25))
  const barWidth = tierKey === 'Starter' ? `${starterPct}%` : t.barWidth
  const activeBooking = bookings.find((b) => b.status === 'CONFIRMED')
  const activeTicket = tickets.find(
    (tk) => !['COMPLETED', 'NO_SHOW', 'EVICTED', 'LEFT'].includes(tk.status),
  )
  const openSlot = slots.find((x) => x.status === 'OPEN')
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
        className={`flex flex-wrap items-center gap-3.5 rounded-xl border border-slate-200/90 border-l-[3px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,30,54,0.05)] ${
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
              ? `Live Queue Ticket · ${activeTicket.number} (${activeTicket.status})`
              : activeBooking
                ? `Upcoming Priority Drop-Off · ${activeBooking.number}`
                : openSlot
                  ? 'Atrium Booth A is LIVE now — Ready to drop off e-waste?'
                  : 'Atrium Booth A · Drop-Off Schedule'}
          </div>
          <div className="text-[12.5px] text-[#64748B] mt-0.5 tabular-nums">
            {activeTicket
              ? activeTicket.status === 'CALLED'
                ? 'Proceed to the Atrium Booth A counter now.'
                : `Queue skips used: ${activeTicket.skips}/${activeTicket.bookingId ? 3 : 2}`
              : activeBooking && nextSlot
                ? `${myt(nextSlot.start)} MYT · ${activeBooking.items.length} declared item${activeBooking.items.length === 1 ? '' : 's'}`
                : 'Mon, Wed & Fri · 09:00–11:00 and 15:00–17:00 MYT'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => go('Live Queue')}
            className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-[#334155] transition-colors"
          >
            Live Queue
          </button>
          <button
            type="button"
            onClick={() => go('Book Slot')}
            className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold transition-colors"
          >
            {activeBooking ? 'View Booking' : 'Book Slot'}
          </button>
        </div>
      </section>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Metallic Recycler Level & Progress Card */}
          <section
            className="rounded-2xl border p-5 flex flex-col gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            style={{ background: t.cardBg, borderColor: t.cardBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-[16px] leading-[24px] font-semibold text-[#1A1B23] tracking-normal">
                Recycler Level<span className="max-[767px]:hidden"> &amp; Progress</span>
              </h2>
              <span
                className="shrink-0 px-[11px] py-[5px] rounded-full text-[12px] leading-[16px] font-semibold tabular-nums border"
                style={{
                  background: t.pillBg,
                  color: t.monthlyPillColor,
                  borderColor: t.pillBorder,
                }}
              >
                +{monthPts} pts this month
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div
                    className="w-11 h-11 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    style={{ border: `2px solid ${t.avatarBorder}` }}
                  >
                    {initials}
                  </div>
                  <span
                    className="absolute -bottom-[2px] -right-[2px] w-5 h-5 rounded-full flex items-center justify-center shadow-[0_1px_1px_rgba(0,0,0,0.05)] border"
                    style={{
                      background: t.pillBg,
                      color: t.monthlyPillColor,
                      borderColor: t.pillBorder,
                    }}
                  >
                    <Award className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] leading-[20px] font-semibold text-[#1A1B23] truncate">
                    {me.name}
                  </div>
                  {tierKey === 'Starter' && (
                    <div className="text-[12px] leading-[16px] text-[#475569] tabular-nums">
                      {me.ecoPoints.toLocaleString()} pts · {tier.remaining.toLocaleString()} pts to Bronze
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => go('Profile')}
                className="shrink-0 px-[11px] py-[5px] rounded-full text-[12px] leading-[16px] font-semibold inline-flex items-center gap-1 border hover:opacity-90 transition-opacity"
                style={{
                  background: t.pillBg,
                  color: t.tierPillColor,
                  borderColor: t.pillBorder,
                }}
              >
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                {tierLabel} Tier
              </button>
            </div>

            {/* 3-Tier Metallic Progress Track */}
            <div>
              <div className="relative h-[32px]">
                <div
                  className="absolute left-[14px] right-[14px] top-[12px] h-[8px] rounded-full overflow-hidden"
                  style={{ background: t.trackBg }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: barWidth, background: t.barBg }}
                  />
                </div>

                <div className="absolute inset-y-0 left-[14px] right-[14px] pointer-events-none">
                  {/* Current User Dot (Starter state: proportional 0%–25% before Bronze) */}
                  {tierKey === 'Starter' && (
                    <div
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14px] h-[14px] rounded-full border-2 border-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] z-10"
                      style={{ left: `${starterPct}%`, background: t.dotBg }}
                    />
                  )}

                  {/* Bronze Node */}
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 ${
                      tierKey === 'Starter' ? '-translate-x-1/2' : 'left-0 -translate-x-1/2'
                    }`}
                    style={tierKey === 'Starter' ? { left: '25%' } : undefined}
                  >
                    {tierKey === 'Starter' ? (
                      <div
                        className="w-[28px] h-[28px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                        style={{ border: `2px solid ${t.unreachedNodeBorder}` }}
                      />
                    ) : (
                      <div
                        className="rounded-full flex items-center justify-center"
                        style={{
                          width: tierKey === 'Bronze' ? 32 : 28,
                          height: tierKey === 'Bronze' ? 32 : 28,
                          border: '2px solid #C27848',
                          background:
                            'linear-gradient(135deg, rgb(251,240,228) 0%, rgb(194,120,72) 100%)',
                          boxShadow:
                            tierKey === 'Bronze'
                              ? '0 0 0 4px #FBF0E4, 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)'
                              : '0 1px 1px rgba(0,0,0,0.05)',
                        }}
                      >
                        <span
                          className="w-[10px] h-[10px] rounded-full"
                          style={{
                            background:
                              tierKey === 'Bronze'
                                ? 'rgba(255,255,255,0.8)'
                                : 'rgba(255,255,255,0.7)',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Current User Dot (Bronze state: 33.33%) */}
                  {tierKey === 'Bronze' && (
                    <div
                      className="absolute left-[33.33%] top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14px] h-[14px] rounded-full border-2 border-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                      style={{ background: t.dotBg }}
                    />
                  )}

                  {/* Silver Node */}
                  <div
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left:
                        tierKey === 'Starter'
                          ? '62.5%'
                          : tierKey === 'Bronze'
                            ? '66.67%'
                            : tierKey === 'Silver'
                              ? '33.33%'
                              : '50%',
                    }}
                  >
                    {tierKey === 'Starter' || tierKey === 'Bronze' ? (
                      <div
                        className="w-[28px] h-[28px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                        style={{ border: `2px solid ${t.unreachedNodeBorder}` }}
                      />
                    ) : (
                      <div
                        className="rounded-full flex items-center justify-center"
                        style={{
                          width: tierKey === 'Silver' ? 32 : 28,
                          height: tierKey === 'Silver' ? 32 : 28,
                          border: '2px solid #64748B',
                          background:
                            'linear-gradient(135deg, rgb(255,255,255) 0%, rgb(100,116,139) 100%)',
                          boxShadow:
                            tierKey === 'Silver'
                              ? '0 0 0 4px #EDF2F7, 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)'
                              : '0 1px 1px rgba(0,0,0,0.05)',
                        }}
                      >
                        <span
                          className="w-[10px] h-[10px] rounded-full"
                          style={{
                            background:
                              tierKey === 'Silver'
                                ? 'rgba(255,255,255,0.8)'
                                : 'rgba(255,255,255,0.7)',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Current User Dot (Silver state: 66.67%) */}
                  {tierKey === 'Silver' && (
                    <div
                      className="absolute left-[66.67%] top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14px] h-[14px] rounded-full border-2 border-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                      style={{ background: t.dotBg }}
                    />
                  )}

                  {/* Gold Node */}
                  <div className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2">
                    {tierKey === 'Gold' ? (
                      <div
                        className="w-[32px] h-[32px] rounded-full flex items-center justify-center"
                        style={{
                          border: '2px solid #D97706',
                          background:
                            'linear-gradient(135deg, rgb(255,243,199) 0%, rgb(217,119,6) 100%)',
                          boxShadow:
                            '0 0 0 4px #FFF3C7, 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                        }}
                      >
                        <span className="w-[10px] h-[10px] rounded-full bg-white/80" />
                      </div>
                    ) : (
                      <div
                        className="w-[28px] h-[28px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                        style={{ border: `2px solid ${t.unreachedNodeBorder}` }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Tier Labels & Current Points Pill */}
              <div className="relative mt-[6px] h-[31px] text-[12px] whitespace-nowrap">
                {tierKey !== 'Starter' && (
                  <div className="absolute left-0 top-0 text-left">
                    <div
                      className="leading-[15px]"
                      style={{
                        color: t.bronzeLabelColor,
                        fontWeight: tierKey === 'Bronze' ? 600 : 400,
                      }}
                    >
                      Bronze
                    </div>
                    <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                      500 pts
                    </div>
                  </div>
                )}

                <div className="absolute inset-x-[14px] top-0">
                  {tierKey === 'Starter' && (
                    <div
                      className="absolute top-0 -translate-x-1/2 text-center"
                      style={{ left: '25%' }}
                    >
                      <div className="leading-[15px]" style={{ color: t.bronzeLabelColor }}>
                        Bronze
                      </div>
                      <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                        500 pts
                      </div>
                    </div>
                  )}

                  {tierKey === 'Bronze' && (
                    <div
                      className="absolute left-[33.33%] top-0 -translate-x-1/2 px-[7px] sm:px-[9px] py-[3px] rounded-full border text-[12px] leading-[16px] font-semibold text-center tabular-nums"
                      style={{
                        background: t.pillBg,
                        borderColor: t.pillBorder,
                        color: t.dotPillColor,
                      }}
                    >
                      {me.ecoPoints.toLocaleString()} pts
                    </div>
                  )}

                  <div
                    className="absolute top-0 -translate-x-1/2 text-center"
                    style={{
                      left:
                        tierKey === 'Starter'
                          ? '62.5%'
                          : tierKey === 'Bronze'
                            ? '66.67%'
                            : tierKey === 'Silver'
                              ? '33.33%'
                              : '50%',
                    }}
                  >
                    <div
                      className="leading-[15px]"
                      style={{
                        color: t.silverLabelColor,
                        fontWeight: tierKey === 'Silver' ? 600 : 400,
                      }}
                    >
                      Silver
                    </div>
                    <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                      1,000 pts
                    </div>
                  </div>

                  {tierKey === 'Silver' && (
                    <div
                      className="absolute left-[66.67%] top-0 -translate-x-1/2 px-[7px] sm:px-[9px] py-[3px] rounded-full border text-[12px] leading-[16px] font-semibold text-center tabular-nums"
                      style={{
                        background: t.pillBg,
                        borderColor: t.pillBorder,
                        color: t.dotPillColor,
                      }}
                    >
                      {me.ecoPoints.toLocaleString()} pts
                    </div>
                  )}
                </div>

                <div className="absolute right-0 top-0 text-right">
                  <div
                    className="leading-[15px]"
                    style={{
                      color: t.goldLabelColor,
                      fontWeight: tierKey === 'Gold' ? 600 : 400,
                    }}
                  >
                    Gold
                  </div>
                  <div className="leading-[16px] font-semibold text-[#475569] tabular-nums">
                    3,000 pts
                  </div>
                </div>
              </div>
            </div>

            {/* Footer - See Rewards only */}
            <div
              className="pt-[13px] flex items-center justify-end border-t"
              style={{ borderColor: t.divider }}
            >
              <button
                type="button"
                onClick={() => go('Rewards')}
                style={{ color: t.linkColor }}
                className="text-[14px] leading-[20px] font-medium hover:underline inline-flex items-center gap-1"
              >
                See Rewards
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Your Recycling Impact Card */}
          <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">Your Recycling Impact</h2>
              <Pill tone="emerald">{divertedPct}% diverted</Pill>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <div className="flex flex-col items-center shrink-0">
                <div className="relative w-[108px] h-[108px] grid place-items-center">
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
                <span className="mt-2 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#14532D] text-[12px] font-bold tabular-nums">
                  {co2Saved} kg CO₂
                </span>
                <span className="mt-1 text-[11.5px] font-medium text-[#059669]">
                  {Number(co2Saved) > 0 ? Math.round(Number(co2Saved) / 12) : 0} tree saved equiv.
                </span>
              </div>

              <div className="flex-1 min-w-[180px] space-y-4">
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
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <Pill tone="amber">{inspectingCount} in progress</Pill>
                    <Pill tone="emerald">
                      {reusedCount} reused{repairedCount > 0 ? ` (${repairedCount} repaired)` : ''}
                    </Pill>
                    <Pill tone="blue">{recycledCount} recycled</Pill>
                  </div>
                </div>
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
              No e-waste items handed in yet. Book a slot at Atrium Booth A to start earning
              Eco-Points!
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {items
                .slice(-6)
                .reverse()
                .map((i) => (
                  <div
                    key={i.id}
                    className="w-full px-5 py-3.5 flex items-center gap-3 hover:bg-slate-50/75 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => go('My Items')}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      {i.photo ? (
                        <ItemPhoto imageUrl={i.photo} alt={i.model} size="sm" />
                      ) : (
                        <ItemThumbnail item={i} size="sm" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[13.5px] text-[#0F172A] truncate">
                          {i.model}
                        </div>
                        <div className="flex items-center gap-1 text-[12px] text-[#64748B] tabular-nums">
                          <span>{i.id}</span>
                          <span>·</span>
                          <span className="truncate">{i.category}</span>
                        </div>
                      </div>
                    </button>
                    <CopyIdButton value={i.id} label="Item ID" />
                    <Pill value={i.status} />
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
