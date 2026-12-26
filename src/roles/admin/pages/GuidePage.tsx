import { useState } from 'react'
import { BookOpen, Calendar, Recycle, Search, Shield, Wrench } from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import type { Settings } from '@/types'

function buildGuideSections(settings: Settings) {
  return [
  {
    id: 'sec-1',
    shortTitle: 'Account Moderation',
    title: '1. Account Moderation, Self-Activation & 4-Guard Removal',
    badgeBg: 'bg-[#EFF6FF] text-[#1D4ED8]',
    icon: Shield,
    rules: [
      {
        label: 'Staff Invitations:',
        text: 'Admin invites Collectors, Technicians, and Admins. Accounts start in INVITED status and complete self-activation via their 24-hour invite link (no admin password creation and no manual revoke button).',
        chips: ['Self-Activation', '24h Invite Link'],
      },
      {
        label: 'Technician 4-Guard Removal:',
        text: 'Deactivating an active Technician requires: > 1 active Technician, zero open workbench items, zero pending recycling batches, and zero awaiting handovers.',
        chips: ['4 Guards', 'Min 1 Active Tech'],
      },
      {
        label: 'Collector Deposit Stake:',
        text: `Collectors begin with 75 / 75 Deposit Stake points. Falling below 25 pts locks claiming until an Admin resets stake back to 75 pts. New-collector weekly miss grace period is ${settings.collectorGraceDays} days.`,
        chips: ['< 25 Locked', 'Reset → 75', `${settings.collectorGraceDays}d Grace`],
      },
      {
        label: 'Campus User Strikes:',
        text: 'Rolling 6-month read-only strikes escalate at 3/5 (SUSPENDED: reward redemption is paused while previously donated items still settle, Admin may Unsuspend) and 5/5 (BANNED permanently).',
        chips: ['3/5 Suspended', '5/5 Banned'],
      },
    ],
  },
  {
    id: 'sec-2',
    shortTitle: 'Schedule Oversight',
    title: '2. Atrium Booth A Schedule, Weekly Cap & Sunday Lock',
    badgeBg: 'bg-[#EFF6FF] text-[#1D4ED8]',
    icon: Calendar,
    rules: [
      {
        label: 'Single Booth Cadence:',
        text: 'Atrium Booth A operates Mon / Wed / Fri across 09:00–11:00 and 15:00–17:00 MYT (6 slots per week).',
        chips: ['Atrium Booth A', '6 Slots / Week'],
      },
      {
        label: 'Sunday 00:00 MYT Lock:',
        text: 'Before Sunday lock, Admins review PENDING_DROP slots (Reassign, Release to Pool, or Reject). After lock, unclaimed slots close automatically.',
        chips: ['Sunday 00:00 Lock'],
      },
      {
        label: 'Zero-Strike Closure:',
        text: 'Admin closing a post-lock slot cancels booked appointments with 0 strikes issued to campus users.',
        chips: ['0 Strike Closure'],
      },
    ],
  },
  {
    id: 'sec-3',
    shortTitle: 'Workbench & SLA',
    title: '3. Technician Custody, Reassignment & SLAs',
    badgeBg: 'bg-[#FEF9C3] text-[#A16207]',
    icon: Wrench,
    rules: [
      {
        label: 'SLA Windows:',
        text: `Normal items carry a ${settings.normalHours}-hour inspection SLA. Hazardous items (e.g. swollen batteries) carry a ${settings.hazardHours}-hour priority SLA.`,
        chips: [`${settings.normalHours}h Normal`, `${settings.hazardHours}h Hazardous`],
      },
      {
        label: 'Custody Reassignment:',
        text: 'Open unlocked items can be reassigned to any other active Technician. Items locked inside a PENDING_ADMIN recycling batch cannot be reassigned.',
        chips: ['Batch-Lock Safe'],
      },
    ],
  },
  {
    id: 'sec-4',
    shortTitle: 'Recycling Batches',
    title: '4. 3rd-Party Recycling Batches & 5-Material Attribution',
    badgeBg: 'bg-[#DCFCE7] text-[#15803D]',
    icon: Recycle,
    rules: [
      {
        label: '5-Material Weight Split:',
        text: 'Every AWAITING_BATCH and RECYCLED item records exact Metals, Plastics, PCB, Batteries, and Other (with note when > 0) weights summing strictly to actualWeightKg.',
        chips: ['5 Materials', 'Exact Sum'],
      },
      {
        label: 'Confirm Recycle Only:',
        text: 'Admins verify the handover photo, E-Receipt (RCP-RB-xxx), and material totals, then Confirm Recycle (admin.id !== batch.techId). There is no Return Batch or RM sale tracking in APCycle v3.',
        chips: ['Confirm Recycle', 'E-Receipt'],
      },
    ],
  },
  {
    id: 'sec-5',
    shortTitle: 'Rewards & Settings',
    title: '5. Dual Ledgers, Digital Vouchers & Live Settings',
    badgeBg: 'bg-[#F1F5F9] text-[#334155]',
    icon: BookOpen,
    rules: [
      {
        label: 'Dual Points Ledgers:',
        text: 'Campus User Eco-Points/Reward Points and Staff Ops Points are strictly separated. Rewards are digital vouchers & passes redeemed directly at campus outlets (no physical merch pickup QR scanning).',
        chips: ['Eco vs Ops', 'Digital Vouchers'],
      },
      {
        label: 'Immutable Settings:',
        text: 'Publishing updated rates in System Settings applies strictly to future outcomes without rewriting historical ledger records.',
        chips: ['CO₂ 1.39 kg/kg', 'MYT'],
      },
    ],
  },
]
}

function buildGuideThresholds(settings: Settings) {
  return [
  { label: 'Active Booth', value: 'Atrium Booth A' },
  { label: 'Weekly Roster Lock', value: 'Sun 00:00 MYT' },
  { label: 'Collector Weekly Cap', value: '3 Shifts Max' },
  { label: 'Collector Stake Lock', value: '< 25 / 75 pts' },
  { label: 'Collector Grace Period', value: `${settings.collectorGraceDays} days` },
  { label: 'Normal / Hazard SLA', value: `${settings.normalHours}h / ${settings.hazardHours}h` },
  { label: 'Active Tech Floor', value: '1 Active Tech' },
  { label: 'Strike Escalation', value: '3 Susp. / 5 Ban' },
  { label: 'CO₂ Factor', value: 'v3.4 · 1.39 kg/kg' },
]
}

export function GuidePage() {
  const {
    data: { settings },
  } = useStaffWorkspace()
  const [search, setSearch] = useState('')
  const [activeId, setActiveId] = useState('sec-1')

  const GUIDE_SECTIONS = buildGuideSections(settings)
  const GUIDE_THRESHOLDS = buildGuideThresholds(settings)

  const q = search.trim().toLowerCase()
  const visibleSections = GUIDE_SECTIONS.filter(
    (s) =>
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.rules.some((r) => `${r.label} ${r.text} ${r.chips.join(' ')}`.toLowerCase().includes(q)),
  )
  const visibleThresholds = GUIDE_THRESHOLDS.filter(
    (t) => !q || `${t.label} ${t.value}`.toLowerCase().includes(q),
  )

  return (
    <div className="space-y-[20px] max-w-[1156px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-[10px]">
          <h1 className="text-[20px] sm:text-[24px] font-bold text-[#0F172A] leading-[32px]">
            Admin Governance &amp; Operations Guide
          </h1>
          <span className="px-[10px] py-[4px] rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-[12px] font-semibold text-[#334155]">
            v3 Policy
          </span>
        </div>
        <div className="h-[36px] w-full sm:w-[300px] rounded-[8px] bg-white border border-[#E2E8F0] px-[12px] flex items-center gap-[8px]">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rules or thresholds..."
            className="w-full text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none bg-transparent"
          />
        </div>
      </div>

      <div className="flex flex-col xl:flex-row items-start gap-[20px]">
        {/* Left: Governance Handbook */}
        <section className="flex-1 min-w-0 w-full bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="px-[20px] py-[12px] border-b border-[#E2E8F0]">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#64748B]">
              GOVERNANCE HANDBOOK &amp; COMPLIANCE RULES
            </h2>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {visibleSections.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#64748B]">
                No governance rules matched &ldquo;{search}&rdquo;.
              </div>
            ) : (
              visibleSections.map((sec) => {
                const Icon = sec.icon
                return (
                  <article
                    key={sec.id}
                    id={`guide-${sec.id}`}
                    className="px-[20px] py-[14px] flex items-start gap-[14px]"
                  >
                    <div
                      className={`w-[32px] h-[32px] rounded-[8px] ${sec.badgeBg} flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-[7px]">
                      <h3 className="text-[15px] font-bold text-[#0F172A] leading-[21px]">
                        {sec.title}
                      </h3>
                      {sec.rules.map((r) => (
                        <div key={r.label} className="space-y-[5px]">
                          <p className="text-[12.5px] leading-[18px] text-[#334155]">
                            <strong className="font-bold text-[#0F172A]">{r.label}</strong>{' '}
                            {r.text}
                          </p>
                          {r.chips.length > 0 && (
                            <div className="flex flex-wrap gap-[6px]">
                              {r.chips.map((c) => (
                                <span
                                  key={c}
                                  className="px-[7px] py-[3px] rounded-[5px] bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-medium text-[#334155] leading-[14px]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </section>

        {/* Right: Quick-Jump & 8 Thresholds Rail */}
        <aside className="w-full xl:w-[316px] shrink-0 bg-white border border-[#E2E8F0] rounded-[12px] p-[18px] space-y-[14px]">
          <h2 className="text-[15px] font-bold text-[#0F172A] leading-[21px]">
            Quick-Jump &amp; Thresholds
          </h2>
          <div className="space-y-[3px]">
            {GUIDE_SECTIONS.map((sec) => {
              const active = activeId === sec.id
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setActiveId(sec.id)
                    document
                      .getElementById(`guide-${sec.id}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  className={`w-full flex items-center gap-[10px] py-[8px] pr-[10px] rounded-[6px] text-left transition ${
                    active ? 'bg-[#EFF6FF]' : 'pl-[12px] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {active && (
                    <span className="w-[3px] h-[20px] rounded-[2px] bg-[#1D4ED8] shrink-0" />
                  )}
                  <span
                    className={`text-[13px] ${
                      active ? 'font-semibold text-[#1D4ED8]' : 'font-medium text-[#334155]'
                    }`}
                  >
                    {sec.shortTitle}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="h-px bg-[#E2E8F0]" />
          <div className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#64748B]">
            SYSTEM THRESHOLDS
          </div>
          <div className="space-y-[8px] text-[12px]">
            {visibleThresholds.map((t) => (
              <div key={t.label} className="flex items-center justify-between gap-2 py-[4px]">
                <span className="text-[#64748B]">{t.label}</span>
                <span className="font-semibold text-[#0F172A] text-right tabular-nums whitespace-nowrap">
                  {t.value}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  )
}
