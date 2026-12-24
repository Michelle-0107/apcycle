import {
  Award,
  CalendarDays,
  ChevronRight,
  Leaf,
  Recycle,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { kg, myt, units } from '@/lib/format'
import { getTier } from '@/data/tiers'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ItemPhoto, ItemThumbnail } from '@/shared/components/uiHelpers'

const TIER_STYLES = {
  Starter: {
    title: 'New Recycler',
    pill: 'Starter',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(241, 245, 249) 100%)',
    cardBorder: '#CBD5E1',
    avatarBorder: '#CBD5E1',
    pillBg: '#F1F5F9',
    pillColor: '#334155',
    pillBorder: '#CBD5E1',
    trackBg: 'rgba(203, 213, 225, 0.5)',
    barBg: 'linear-gradient(to right, #94A3B8, #64748B)',
    divider: '#E2E8F0',
    emptyBadgeBorder: '#CBD5E1',
    linkColor: '#1D4ED8',
    dotColor: '#64748B',
  },
  Bronze: {
    title: 'Bronze Recycler',
    pill: 'Bronze Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(251, 240, 228) 100%)',
    cardBorder: '#E5BA9E',
    avatarBorder: '#E5BA9E',
    pillBg: '#FBF0E4',
    pillColor: '#6E3900',
    pillBorder: '#E5BA9E',
    trackBg: 'rgba(229, 186, 158, 0.5)',
    barBg: 'linear-gradient(to right, #C27848, #E5BA9E)',
    divider: '#E5BA9E',
    emptyBadgeBorder: '#E5BA9E',
    linkColor: '#6E3900',
    dotColor: '#C27848',
  },
  Silver: {
    title: 'Silver Recycler',
    pill: 'Silver Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(237, 242, 247) 100%)',
    cardBorder: '#CBD5E1',
    avatarBorder: '#CBD5E1',
    pillBg: '#EDF2F7',
    pillColor: '#1A1B23',
    pillBorder: '#CBD5E1',
    trackBg: 'rgba(203, 213, 225, 0.6)',
    barBg: 'linear-gradient(to right, #C27848, #64748B, #CBD5E1)',
    divider: '#CBD5E1',
    emptyBadgeBorder: '#CBD5E1',
    linkColor: '#1D4ED8',
    dotColor: '#64748B',
  },
  Gold: {
    title: 'Gold Recycler',
    pill: 'Gold Tier',
    cardBg: 'linear-gradient(153.43deg, rgb(248, 250, 252) 0%, rgb(255, 243, 199) 100%)',
    cardBorder: '#FCD34D',
    avatarBorder: '#FCD34D',
    pillBg: '#FFF3C7',
    pillColor: '#92400E',
    pillBorder: '#FCD34D',
    trackBg: 'rgba(252, 211, 77, 0.6)',
    barBg: 'linear-gradient(to right, #C27848, #D97706, #FCD34D)',
    divider: '#FCD34D',
    emptyBadgeBorder: '#FCD34D',
    linkColor: '#92400E',
    dotColor: '#D97706',
  },
}

const BADGES = [
  { icon: Leaf, bg: '#DCFCE7', color: '#15803D', border: '#86EFAC', label: 'First Drop-Off' },
  { icon: Recycle, bg: '#DBEAFE', color: '#1D4ED8', border: '#93C5FD', label: 'Waste Diverter' },
  { icon: ShieldCheck, bg: '#EDE9FE', color: '#6D28D9', border: '#C4B5FD', label: 'Zero-Strike' },
  { icon: Zap, bg: '#FEF3C7', color: '#B45309', border: '#FCD34D', label: 'Fast Starter' },
  { icon: Trophy, bg: '#FFE4E6', color: '#BE123C', border: '#FDA4AF', label: 'Eco Leader' },
]

export function DashboardPage({ go }: { go: (v: string) => void }) {
  const {
    data: { me, items, bookings, slots, tickets, leaderboard },
  } = useWorkspace()

  const tier = getTier(me.ecoPoints)
  const tierKey = tier.name ?? 'Starter'
  const t = TIER_STYLES[tierKey]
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

  // Compute badge count dynamically from real state
  const earnedBadges = Math.min(
    5,
    (items.length > 0 ? 1 : 0) +
      (divertedUnits > 0 ? 1 : 0) +
      ((me.strikeCount ?? 0) === 0 ? 1 : 0) +
      (me.ecoPoints >= 1000 ? 1 : 0) +
      (me.ecoPoints >= 3000 ? 1 : 0),
  )

  // Compute 3-node bar fill percentage (Bronze 500, Silver 1,000, Gold 3,000)
  const barPct =
    me.ecoPoints < 500
      ? Math.max(0, Math.round((me.ecoPoints / 500) * 10))
      : me.ecoPoints < 1000
        ? Math.max(10, Math.min(48, Math.round(((me.ecoPoints - 500) / 500) * 50)))
        : me.ecoPoints < 3000
          ? Math.max(50, Math.min(96, 50 + Math.round(((me.ecoPoints - 1000) / 2000) * 50)))
          : 100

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
            className="rounded-xl border p-5 shadow-[0_1px_3px_rgba(15,30,54,0.05)]"
            style={{ background: t.cardBg, borderColor: t.cardBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">
                Recycler Level &amp; Progress
              </h2>
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums border"
                style={{
                  background: t.pillBg,
                  color: t.pillColor,
                  borderColor: t.pillBorder,
                }}
              >
                +{monthPts} pts this month
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div
                    className="w-11 h-11 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center shadow-sm"
                    style={{ border: `2px solid ${t.avatarBorder}` }}
                  >
                    {initials}
                  </div>
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center shadow-sm border"
                    style={{
                      background: t.pillBg,
                      color: t.pillColor,
                      borderColor: t.pillBorder,
                    }}
                  >
                    <Award className="w-3 h-3" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-bold text-[#0F172A] truncate">{me.name}</div>
                  <div className="text-[12px] text-[#475569]">
                    {t.title} ·{' '}
                    <span className="tabular-nums font-semibold">
                      {me.ecoPoints.toLocaleString()} Eco-Points (lifetime)
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
                    <span className="rounded-md bg-white/80 border border-slate-200 px-2 py-0.5 font-semibold text-[#1D4ED8] tabular-nums">
                      Eco-Points: {me.ecoPoints.toLocaleString()} pts (never deducted)
                    </span>
                    <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800 tabular-nums">
                      Reward Points: {me.rewardPoints.toLocaleString()} pts (spendable)
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => go('Profile')}
                className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 border hover:opacity-90 transition-opacity"
                style={{
                  background: t.pillBg,
                  color: t.pillColor,
                  borderColor: t.pillBorder,
                }}
              >
                <Award className="w-3.5 h-3.5" />
                {t.pill}
              </button>
            </div>

            {/* 3-Tier Metallic Progress Track */}
            <div className="mt-6">
              <div className="relative flex items-start justify-between">
                <div
                  className="absolute left-[14px] right-[14px] top-[12px] h-[8px] rounded-full overflow-hidden"
                  style={{ background: t.trackBg }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${barPct}%`, background: t.barBg }}
                  />
                </div>

                {/* Bronze Node */}
                <div className="relative z-10 flex flex-col items-start">
                  <div className="h-[32px] flex items-center justify-center">
                    <div
                      className="rounded-full flex items-center justify-center"
                      style={{
                        width: tier.name === 'Bronze' ? 32 : 28,
                        height: tier.name === 'Bronze' ? 32 : 28,
                        border: '2px solid #C27848',
                        background:
                          'linear-gradient(135deg, rgb(251,240,228) 0%, rgb(194,120,72) 100%)',
                        boxShadow:
                          tier.name === 'Bronze'
                            ? '0 0 0 4px #FBF0E4, 0 4px 6px -1px rgba(0,0,0,0.1)'
                            : '0 1px 1px rgba(0,0,0,0.05)',
                      }}
                    >
                      <span className="w-[10px] h-[10px] rounded-full bg-white/80" />
                    </div>
                  </div>
                  <div className="pt-1.5 text-[11.5px] leading-[15px]">
                    <div style={{ color: '#6E3900', fontWeight: tier.name === 'Bronze' ? 700 : 500 }}>
                      Bronze
                    </div>
                    <div className="font-semibold text-[#475569] tabular-nums">500 pts</div>
                  </div>
                </div>

                {/* Silver Node */}
                <div className="relative z-10 flex flex-col items-center">
                  <div className="h-[32px] flex items-center justify-center">
                    {tier.name === 'Bronze' || tier.name === null ? (
                      <div
                        className="w-[28px] h-[28px] rounded-full shadow-sm"
                        style={{ background: '#EDF2F7', border: '2px solid #94A3B8' }}
                      />
                    ) : (
                      <div
                        className="rounded-full flex items-center justify-center"
                        style={{
                          width: tier.name === 'Silver' ? 32 : 28,
                          height: tier.name === 'Silver' ? 32 : 28,
                          border: '2px solid #64748B',
                          background:
                            'linear-gradient(135deg, rgb(255,255,255) 0%, rgb(100,116,139) 100%)',
                          boxShadow:
                            tier.name === 'Silver'
                              ? '0 0 0 4px #EDF2F7, 0 4px 6px -1px rgba(0,0,0,0.1)'
                              : '0 1px 1px rgba(0,0,0,0.05)',
                        }}
                      >
                        <span className="w-[10px] h-[10px] rounded-full bg-white/80" />
                      </div>
                    )}
                  </div>
                  <div className="pt-1.5 text-[11.5px] leading-[15px] text-center">
                    <div
                      style={{
                        color: tier.name === 'Silver' ? '#1A1B23' : '#475569',
                        fontWeight: tier.name === 'Silver' ? 700 : 500,
                      }}
                    >
                      Silver
                    </div>
                    <div className="font-semibold text-[#475569] tabular-nums">1,000 pts</div>
                  </div>
                </div>

                {/* Gold Node */}
                <div className="relative z-10 flex flex-col items-end">
                  <div className="h-[32px] flex items-center justify-center">
                    {tier.name === 'Gold' ? (
                      <div
                        className="w-[32px] h-[32px] rounded-full flex items-center justify-center"
                        style={{
                          border: '2px solid #D97706',
                          background:
                            'linear-gradient(135deg, rgb(255,243,199) 0%, rgb(217,119,6) 100%)',
                          boxShadow: '0 0 0 4px #FFF3C7, 0 4px 6px -1px rgba(0,0,0,0.1)',
                        }}
                      >
                        <span className="w-[10px] h-[10px] rounded-full bg-white/80" />
                      </div>
                    ) : (
                      <div
                        className="w-[28px] h-[28px] rounded-full shadow-sm"
                        style={{ background: '#FFFBEB', border: '2px solid #F59E0B' }}
                      />
                    )}
                  </div>
                  <div className="pt-1.5 text-[11.5px] leading-[15px] text-right">
                    <div
                      style={{
                        color: '#92400E',
                        fontWeight: tier.name === 'Gold' ? 700 : 500,
                      }}
                    >
                      Gold
                    </div>
                    <div className="font-semibold text-[#475569] tabular-nums">3,000 pts</div>
                  </div>
                </div>
              </div>
              {tier.next && (
                <p className="text-[12px] text-[#475569] mt-3 tabular-nums">
                  <strong>{tier.remaining.toLocaleString()} pts</strong> more to reach{' '}
                  <strong>{tier.next}</strong>.
                </p>
              )}
            </div>

            {/* Colored Earned Badges Strip */}
            <div
              className="mt-4 pt-3.5 flex flex-wrap items-center justify-between gap-2 border-t"
              style={{ borderColor: t.divider }}
            >
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#64748B]">Badges earned:</span>
                <div className="flex items-center gap-1.5">
                  {BADGES.map((b, i) => {
                    const Icon = b.icon
                    return i < earnedBadges ? (
                      <span
                        key={b.label}
                        title={b.label}
                        className="w-6 h-6 rounded-full flex items-center justify-center border"
                        style={{
                          background: b.bg,
                          color: b.color,
                          borderColor: b.border,
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span
                        key={b.label}
                        title={`${b.label} (locked)`}
                        className="w-6 h-6 rounded-full bg-white/50 border border-dashed"
                        style={{ borderColor: t.emptyBadgeBorder }}
                      />
                    )
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => go('Rewards')}
                style={{ color: t.linkColor }}
                className="text-[12.5px] font-semibold hover:underline inline-flex items-center gap-0.5"
              >
                See Rewards
                <ChevronRight className="w-3.5 h-3.5" />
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
