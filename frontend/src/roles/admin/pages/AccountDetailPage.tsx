import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { displayText, strikeReference } from '@/shared/components/referenceLabels'
import { publicReference } from '@/lib/accountIdentity'
import { activeStrikeIds } from '@/lib/timeDisplay'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  RotateCcw,
  Unlock,
  UserCheck,
  UserX,
} from 'lucide-react'
import { api, mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { claimLimit, iso, myt } from '@/lib/format'
import type { Account } from '@/types'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { AdminBadge, RoleLabel, StandingBadge } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { PasskeyGateModal } from '../components/PasskeyGateModal'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { Button } from '@/shared/components/Button'
import { formatEventLabel, formatStrikeReason } from '@/shared/components/formatLabels'
import { formatSlotWindow, formatWeekRange, MONTH_SHORT } from '../components/adminMetrics'
import type { AdminNavPayload } from './DashboardPage'

function StrikeTrack({ strikeCount, isBanned }: { strikeCount: number; isBanned: boolean }) {
  const nodes = [
    { v: 0, l: 'Clear' },
    { v: 1, l: 'Warning' },
    { v: 2, l: 'Final Warn.' },
    { v: 3, l: 'Suspended' },
    { v: 4, l: 'Re-Susp.' },
    { v: 5, l: 'Perm. Ban' },
  ]
  const idx = isBanned ? 5 : Math.min(5, Math.max(0, strikeCount))
  const pct = (idx / 5) * 100
  const lineCls = idx >= 3 ? 'bg-[#B91C1C]' : idx > 0 ? 'bg-[#D97706]' : 'bg-transparent'

  return (
    <div className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 rounded-[10px] border border-[#E2E8F0] bg-white px-5 py-4">
      <div className="text-[12px] font-medium text-[#475569] mb-4">Strike Escalation Track</div>
      <div className="relative">
        <div className="absolute left-[8.333%] right-[8.333%] top-[14px] h-[3px] rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${lineCls}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="relative z-10 grid grid-cols-6 gap-1">
          {nodes.map((n, i) => {
            const cur = i === idx
            const done = i < idx
            let circ = 'bg-white border-slate-300 text-[#64748B]'
            let lblCls = 'text-[#64748B] font-medium'
            if (idx === 0 && i === 0) {
              circ = 'bg-[#15803D] border-[#15803D] text-white ring-4 ring-emerald-100'
              lblCls = 'text-[#15803D] font-semibold'
            } else if (i <= 2 && (cur || done)) {
              circ = `bg-[#D97706] border-[#D97706] text-white${cur ? ' ring-4 ring-amber-100' : ''}`
              if (cur) lblCls = 'text-[#A16207] font-semibold'
            } else if (i >= 3 && (cur || done)) {
              circ = `bg-[#B91C1C] border-[#B91C1C] text-white${cur ? ' ring-4 ring-red-100' : ''}`
              if (cur) lblCls = 'text-[#B91C1C] font-bold'
            }
            return (
              <div key={n.v} className="flex flex-col items-center gap-2 text-center">
                <div
                  className={`w-[30px] h-[30px] text-[12px] rounded-full border-2 flex items-center justify-center font-bold tabular-nums ${circ}`}
                >
                  {n.v}
                </div>
                <span className={`max-sm:hidden text-[11px] sm:text-[12px] whitespace-nowrap ${lblCls}`}>
                  {n.l}
                </span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="sm:hidden mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600">
        {nodes.map(({ v, l }) => (
          <span key={v} className={v === idx ? 'font-bold text-slate-900' : undefined}>{v} · {l}</span>
        ))}
      </div>
    </div>
  )
}

export function AccountDetailPage({
  account,
  onBack,
  go,
}: {
  account: Account
  onBack: () => void
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, pending } = useWorkspace()
  const [auditOpen, setAuditOpen] = useState(false)
  const [profile, setProfile] = useState<{ id: string; expectedName: string; name: string } | null>(null)
  const canEdit = data.me.role === 'ADMIN' && data.me.status === 'ACTIVE' &&
    (account.status === 'ACTIVE' || account.status === 'SUSPENDED')
  const name = profile?.name.trim() ?? ''
  const stale = profile && profile.expectedName !== account.name
  const nameError = stale
    ? 'The name changed. Close this dialog and review the latest profile.'
    : !name || [...name].length > 100 || /\p{Cc}/u.test(profile?.name ?? '')
      ? 'Enter a name of 1–100 characters without control characters.'
      : ''
  const [techStageTab, setTechStageTab] = useState<string | null>(null)
  const [collectorTab, setCollectorTab] = useState<'slots' | 'handovers' | null>(null)
  const [selectedAttWeek, setSelectedAttWeek] = useState<string | null>(null)
  const [passkeyAction, setPasskeyAction] = useState<'DEACTIVATE' | 'BAN' | null>(null)
  const [resetStakeOpen, setResetStakeOpen] = useState(false)
  const [resetReason, setResetReason] = useState('')
  const [unsuspendOpen, setUnsuspendOpen] = useState(false)
  const [unsuspendNote, setUnsuspendNote] = useState('')
  const [resentInvite, setResentInvite] = useState<{ token: string; url: string } | null>(null)
  const stakePts = account.depositStakePts ?? 0

  const isAdmin = account.role === 'ADMIN'
  const adminHasBackup = data.accounts.some(a => a.role === 'ADMIN' && a.id !== account.id && a.status === 'ACTIVE')
  const isOps = account.role === 'TECHNICIAN' || account.role === 'COLLECTOR'
  const isTech = account.role === 'TECHNICIAN'
  const isCollector = account.role === 'COLLECTOR'
  const isInvited = account.status === 'INVITED'
  const isInactive = account.status === 'DEACTIVATED'
  const isSuspended = account.status === 'SUSPENDED'
  const isBanned = account.status === 'BANNED'

  // Live role-scoped guards matching mockApi.ts
  const activeTechs = data.accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const techHasBackup = activeTechs.filter((t) => t.id !== account.id).length >= 1
  const techOpenItems = data.items.filter(
    (i) =>
      i.ownerTechId === account.id &&
      ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
  )
  const techPendingBatches = data.batches.filter(
    (b) => b.techId === account.id && b.status === 'PENDING_ADMIN',
  )
  const techAwaitingHandovers = data.handovers.filter(
    (h) => h.status === 'AWAITING' && h.assignedTechId === account.id,
  )
  const techCanDeactivate =
    techHasBackup &&
    techOpenItems.length === 0 &&
    techPendingBatches.length === 0 &&
    techAwaitingHandovers.length === 0
  const techGuardsDone =
    (techHasBackup ? 1 : 0) +
    (techOpenItems.length === 0 ? 1 : 0) +
    (techPendingBatches.length === 0 ? 1 : 0) +
    (techAwaitingHandovers.length === 0 ? 1 : 0)

  const collectorSlots = data.slots.filter(
    (s) =>
      s.collectorId === account.id &&
      !['COMPLETED', 'TEMPORARILY_CLOSED'].includes(s.status),
  )
  const collectorHandovers = data.handovers.filter(
    (h) => h.status === 'AWAITING' && h.collectorId === account.id,
  )
  const collectorReceivedItems = data.items.filter(
    (i) => i.collectorId === account.id && i.status === 'RECEIVED',
  )
  const collectorCanDeactivate =
    collectorSlots.length === 0 &&
    collectorHandovers.length === 0 &&
    collectorReceivedItems.length === 0

  const allSlotWeeks = Array.from(new Set(data.slots.map((s) => Date.parse(s.week)))).sort((a, b) => a - b).map(iso)
  const nowMs = useAuthoritativeNow()
  const pastAndCurrentWeeks = allSlotWeeks.filter((w) => Date.parse(w) <= nowMs)
  const last4WeekKeys = pastAndCurrentWeeks.slice(-4)
  const activeIds = activeStrikeIds(account, nowMs)
  const currentStrikes = account.strikes.length && !isBanned ? activeIds.size : (account.strikeCount ?? 0)
  const attendanceWeeks = last4WeekKeys.map((weekIso) => {
    const slots = data.slots
      .filter((s) => Date.parse(s.week) === Date.parse(weekIso) && s.collectorId === account.id)
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    const completed = slots.filter((s) => !s.missed && s.status === 'COMPLETED').length
    const missed = slots.filter((s) => Boolean(s.missed)).length
    const pendingCount = slots.filter(
      (s) =>
        !s.missed &&
        ['CLAIMED', 'CONFIRMED', 'OPEN', 'PAUSED', 'PENDING_DROP'].includes(s.status),
    ).length
    const total = completed + pendingCount + missed
    const d = new Date(Date.parse(weekIso) + 8 * 3600_000)
    const wkNum = Math.ceil(d.getUTCDate() / 7)
    const label = `${MONTH_SHORT[d.getUTCMonth()]} Wk ${wkNum}`
    return { week: weekIso, label, slots, completed, pendingCount, missed, total }
  })
  const weeklyCap = claimLimit(stakePts)
  const attScaleMax = Math.max(3, ...attendanceWeeks.map((w) => w.total))
  const attYTicks = Array.from({ length: attScaleMax + 1 }, (_, i) => i)
  const activeAttWeek =
    attendanceWeeks.find((w) => w.week === selectedAttWeek) ??
    attendanceWeeks[attendanceWeeks.length - 1] ??
    null

  const isProtectedTech = isTech && account.status === 'ACTIVE' && !techCanDeactivate

  const auditTrail = data.auditLogs.filter(
    (l) =>
      l.actor === account.id || l.ref === account.id || l.beneficiary === account.id,
  )

  const stageItems = (status: string) => techOpenItems.filter((i) => i.status === status)

  const auditFooter = (
    <button
      type="button"
      onClick={() => setAuditOpen(true)}
      className="flex min-h-11 w-full items-center justify-between border-t border-slate-100 text-[13px] font-semibold text-blue-700 hover:underline tabular-nums"
    >
      Audit History ({auditTrail.length})
      <ChevronRight className="size-4" />
    </button>
  )

  return (
    <div className="space-y-4 lg:space-y-6 max-w-[1156px]">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-[#1D4ED8] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Accounts &amp; Moderation
      </button>

      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em] [overflow-wrap:anywhere]">
              {account.name}
            </h1>
            <StandingBadge account={account} isProtectedTech={isProtectedTech} />
            <span className="px-2.5 py-0.5 rounded-[6px] bg-[#F1F5F9] text-[#475569] text-[12px] font-semibold">
              {RoleLabel(account.role, account.email)}
            </span>
          </div>
          <div className="max-sm:flex-col max-sm:items-start flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#475569] tabular-nums">
            <span className="font-semibold text-[#0F172A]">{account.accountCode}</span>
            <span className="max-sm:hidden text-slate-300">•</span>
            <span>{account.email}</span>
            <span className="max-sm:hidden text-slate-300">•</span>
            <span>Joined {myt(account.createdAt)}</span>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2.5 lg:flex lg:w-auto lg:justify-end lg:shrink-0 [&>button]:h-11 [&>button]:whitespace-nowrap [&>button]:min-w-0 max-sm:[&>button]:text-xs max-sm:[&>button]:px-1 max-sm:[&>button>svg]:hidden max-lg:[&>button:only-child]:col-span-2 max-lg:[&>button:only-child]:justify-self-start max-lg:[&>button:only-child]:px-4">
          {isCollector && account.status === 'ACTIVE' && stakePts < 25 && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setResetReason('')
                setResetStakeOpen(true)
              }}
              className="col-span-2 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Deposit Stake to 75
            </button>
          )}
          {account.role === 'CAMPUS_USER' && isSuspended && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setUnsuspendNote('')
                setUnsuspendOpen(true)
              }}
              className="col-span-2 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Unlock className="w-4 h-4" />
              Unsuspend Account
            </button>
          )}
          {canEdit && (
            <Button type="button" variant="secondary" disabled={pending}
              className="[&.button]:border-slate-300 [&.button]:bg-white text-slate-800 [&.button]:hover:bg-slate-50 [&.button]:hover:border-slate-400"
              onClick={() => setProfile({ id: account.id, name: account.name, expectedName: account.name })}>
              Edit Profile
            </Button>
          )}

          {(isOps || account.role === 'ADMIN') && isInvited && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const res = await api.admin.account({ id: account.id, action: 'RESEND_INVITE' })
                  if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && res && res.demoToken) {
                    setResentInvite({
                      token: res.demoToken,
                      url: `${window.location.origin}/?view=activate&email=${encodeURIComponent(account.email)}&token=${encodeURIComponent(res.demoToken)}`,
                    })
                  }
                }, `Invitation resent to ${account.email}`)
              }
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Resend Invite
            </button>
          )}

          {(isOps || isAdmin) && isInactive && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(
                  () => api.admin.account({ id: account.id, action: 'REACTIVATE' }),
                  `${account.name} reactivated`,
                )
              }
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-50"
            >
              <UserCheck className="w-4 h-4" />
              Reactivate Account
            </button>
          )}

          {(isOps || isAdmin) && account.status === 'ACTIVE' && (
            <button
              type="button"
              disabled={pending || !(isAdmin ? adminHasBackup : isTech ? techCanDeactivate : collectorCanDeactivate)}
              onClick={() => setPasskeyAction('DEACTIVATE')}
              className={`inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] text-sm font-semibold ${
                (isAdmin ? adminHasBackup : isTech ? techCanDeactivate : collectorCanDeactivate)
                  ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                  : 'bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B] cursor-not-allowed'
              }`}
            >
              {(isAdmin ? adminHasBackup : isTech ? techCanDeactivate : collectorCanDeactivate) ? (
                <UserX className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              Deactivate Account
            </button>
          )}
          {account.role === 'CAMPUS_USER' && !isBanned && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setPasskeyAction('BAN')}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[8px] border border-red-200 bg-white text-red-700 hover:bg-red-50 text-sm font-semibold disabled:opacity-50"
            >
              <UserX className="w-4 h-4" />
              Permanent Ban
            </button>
          )}

          {account.role === 'CAMPUS_USER' && isBanned && (
            <button
              type="button"
              disabled
              className="h-11 px-4 rounded-[8px] bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-sm font-semibold cursor-not-allowed"
            >
              Permanently Banned
            </button>
          )}
        </div>
      </section>

      {/* Main 2-column content */}
      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && resentInvite && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[13px] text-blue-950 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-bold text-[#1D4ED8]">
              Latest Mock Invite Link · {account.email}
            </div>
            <div className="text-[12px] text-slate-700 font-mono break-all">
              Token: <strong>{resentInvite.token}</strong> · Link: {resentInvite.url}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CopyIdButton value={resentInvite.url} label="Invite link" />
            <button
              type="button"
              onClick={() => setResentInvite(null)}
              className="h-8 px-3 rounded-lg border border-blue-200 bg-white hover:bg-blue-100 text-[12px] font-semibold text-[#1D4ED8]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {!isAdmin && (
      <div className="max-lg:gap-3 tabular-nums max-lg:[overflow-wrap:anywhere] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        <div className="space-y-5 min-w-0">
          {isCollector && (
            <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 aria-label="Booth Attendance & Deposit Stake" className="min-w-0 text-[15px] sm:text-lg font-bold text-slate-900">
                  <span className="max-sm:hidden">Booth </span>Attendance &amp; <span className="max-sm:hidden">Deposit </span>Stake
                </h2>
                <AdminBadge
                  value={stakePts < 25 ? 'BANNED' : 'ACTIVE'}
                  label={`${stakePts} / 75 pts`}
                  className="shrink-0 whitespace-nowrap tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 divide-x divide-slate-100 border-y border-slate-100">

                <button
                  type="button"
                  onClick={() => setCollectorTab(collectorTab === 'slots' ? null : 'slots')}
                  className={`min-w-0 py-3 px-1 text-left sm:px-4 transition-colors ${
                    collectorTab === 'slots'
                      ? 'bg-blue-50 shadow-[inset_0_-2px_#2563EB]'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-[12.5px] font-medium text-[#64748B]">Upcoming Slots</div>
                    <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                      {collectorSlots.length}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCollectorTab(collectorTab === 'handovers' ? null : 'handovers')
                  }
                  className={`min-w-0 py-3 px-1 text-left sm:px-4 transition-colors ${
                    collectorTab === 'handovers'
                      ? 'bg-blue-50 shadow-[inset_0_-2px_#2563EB]'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-[12.5px] font-medium text-[#64748B]">Open Handovers</div>
                    <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                      {collectorHandovers.length}
                    </div>
                  </div>
                </button>
              </div>

              {collectorTab === 'slots' && (
                <div className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                  <div className="text-[13.5px] font-bold text-[#0F172A]">
                    Upcoming Duty Slots ({collectorSlots.length})
                  </div>
                  {collectorSlots.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">
                      No upcoming duty slots assigned.
                    </p>
                  ) : (
                    <div className="max-lg:border-0 max-lg:rounded-none divide-y divide-[#E2E8F0] rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
                      {collectorSlots.map((s) => {
                        const win = formatSlotWindow(s.start)
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => go?.('Schedule Oversight', { slotId: s.id })}
                            className="max-lg:px-0 max-lg:flex-wrap w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#F8FAFC]"
                          >
                            <div>
                              <div className="text-[13.5px] font-semibold text-[#0F172A]">
                                Atrium Booth A · {win.dayDate}
                              </div>
                              <div className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
                                {s.id} · {win.time}
                              </div>
                            </div>
                            <AdminBadge value={s.status} />
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {collectorTab === 'handovers' && (
                <div className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                  <div className="text-[13.5px] font-bold text-[#0F172A]">
                    Awaiting Handovers ({collectorHandovers.length})
                  </div>
                  {collectorHandovers.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">All handovers are confirmed.</p>
                  ) : (
                    <div className="max-lg:border-0 max-lg:rounded-none divide-y divide-[#E2E8F0] rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
                      {collectorHandovers.map((h) => (
                        <div
                          key={h.id}
                          className="max-lg:px-0 max-lg:flex-wrap px-4 py-3 flex items-center justify-between gap-2 text-[13px]"
                        >
                          <div>
                            <div className="font-semibold text-[#0F172A] tabular-nums">
                              {h.id} · {h.items.length} item(s)
                            </div>
                            <div className="text-[12px] text-[#64748B]">{myt(h.submittedAt)}</div>
                          </div>
                          <AdminBadge value="HANDOVER_SUBMITTED" label="Awaiting Tech" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Last 4 Weeks Attendance Bar Chart + Selected Week Record List */}
              {attendanceWeeks.length > 0 && (
                <div className="space-y-4">
                  <div className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 rounded-[10px] border border-[#E2E8F0] bg-white p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[12.5px] font-semibold text-[#0F172A]">
                        Weekly Slots (max 3 / week{weeklyCap < 3 ? ` · current cap ${weeklyCap}` : ''}) — click a bar to inspect
                      </div>
                      <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] font-medium text-[#475569]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1D4ED8]" />
                          Completed
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F59E0B]" />
                          Pending
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#DC2626]" />
                          Missed
                        </span>
                      </div>
                    </div>

                    <div className="pt-5">
                      <div className="flex gap-3">
                        <div className="relative h-[168px] w-5 shrink-0 select-none">
                          {attYTicks.map((t) => (
                            <span
                              key={t}
                              className="absolute right-0 translate-y-1/2 text-[11px] font-medium text-[#94A3B8] tabular-nums leading-none"
                              style={{ bottom: `${(t / attScaleMax) * 100}%` }}
                            >
                              {t}
                            </span>
                          ))}
                        </div>

                        <div className="relative flex-1 h-[168px]">
                          {attYTicks.map((t) => (
                            <div
                              key={t}
                              className={`absolute left-0 right-0 border-b ${
                                t === 0
                                  ? 'border-[#CBD5E1]'
                                  : 'border-dashed border-[#E2E8F0]'
                              }`}
                              style={{ bottom: `${(t / attScaleMax) * 100}%` }}
                            />
                          ))}

                          <div className="relative z-10 h-full grid grid-cols-4 sm:gap-4 sm:px-4 lg:max-xl:gap-0 lg:max-xl:px-0">
                            {attendanceWeeks.map((w) => {
                              const isSelected = activeAttWeek?.week === w.week
                              const barPct = (w.total / attScaleMax) * 100
                              const compPct = w.total > 0 ? (w.completed / w.total) * 100 : 0
                              const pendPct = w.total > 0 ? (w.pendingCount / w.total) * 100 : 0
                              const missPct = w.total > 0 ? (w.missed / w.total) * 100 : 0
                              return (
                                <button
                                  key={w.week}
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={() => setSelectedAttWeek(w.week)}
                                  className="group relative flex flex-col items-center justify-end h-full w-full bg-transparent border-0 p-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 rounded-[6px]"
                                >
                                  {w.total > 0 ? (
                                    <div
                                      className="relative w-10 sm:w-12"
                                      style={{ height: `${Math.max(barPct, 4)}%` }}
                                    >
                                      <span
                                        className={`absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 text-[11.5px] tabular-nums leading-none whitespace-nowrap ${
                                          isSelected
                                            ? 'font-bold text-[#0F172A]'
                                            : 'font-medium text-[#475569] group-hover:text-[#0F172A]'
                                        }`}
                                      >
                                        {w.total}/{attScaleMax}
                                      </span>
                                      <div className="w-full h-full rounded-t-[6px] overflow-hidden flex flex-col-reverse transition-colors duration-200">
                                        {w.completed > 0 && (
                                          <div
                                            className={
                                              isSelected
                                                ? 'bg-[#1D4ED8]'
                                                : 'bg-[#93B4F5] group-hover:bg-[#60A5FA]'
                                            }
                                            style={{ height: `${compPct}%` }}
                                          />
                                        )}
                                        {w.pendingCount > 0 && (
                                          <div
                                            className={
                                              isSelected
                                                ? 'bg-[#F59E0B]'
                                                : 'bg-[#FCD34D] group-hover:bg-[#FBBF24]'
                                            }
                                            style={{ height: `${pendPct}%` }}
                                          />
                                        )}
                                        {w.missed > 0 && (
                                          <div
                                            className={
                                              isSelected
                                                ? 'bg-[#DC2626]'
                                                : 'bg-[#FCA5A5] group-hover:bg-[#F87171]'
                                            }
                                            style={{ height: `${missPct}%` }}
                                          />
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="relative w-10 sm:w-12">
                                      <span
                                        className={`absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 text-[11.5px] tabular-nums leading-none whitespace-nowrap ${
                                          isSelected
                                            ? 'font-bold text-[#0F172A]'
                                            : 'font-medium text-[#94A3B8] group-hover:text-[#0F172A]'
                                        }`}
                                      >
                                        0/{attScaleMax}
                                      </span>
                                      <div
                                        className={`w-full h-[3px] rounded-full ${
                                          isSelected ? 'bg-[#1D4ED8]' : 'bg-[#E2E8F0]'
                                        }`}
                                      />
                                    </div>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-3 mt-2">
                        <div className="w-5 shrink-0" />
                        <div className="flex-1 grid grid-cols-4 sm:gap-4 sm:px-4 lg:max-xl:gap-0 lg:max-xl:px-0">
                          {attendanceWeeks.map((w) => {
                            const isSelected = activeAttWeek?.week === w.week
                            return (
                              <button
                                key={w.week}
                                type="button"
                                onClick={() => setSelectedAttWeek(w.week)}
                                className="flex flex-col items-center gap-1.5 bg-transparent border-0 p-0 cursor-pointer focus:outline-none"
                              >
                                <span
                                  className={`text-[11px] sm:text-[12px] lg:max-xl:text-[11px] tracking-tight whitespace-nowrap ${
                                    isSelected
                                      ? 'font-bold text-[#0F172A]'
                                      : 'font-medium text-[#64748B] hover:text-[#0F172A]'
                                  }`}
                                >
                                  {w.label}
                                </span>
                                <span
                                  className={`h-[2px] w-10 rounded-full transition-colors ${
                                    isSelected ? 'bg-[#1D4ED8]' : 'bg-transparent'
                                  }`}
                                />
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {activeAttWeek && (
                    <div className="max-lg:border-0 max-lg:rounded-none rounded-[10px] border border-[#E2E8F0] bg-white overflow-hidden">
                      <div className="max-lg:bg-transparent max-lg:px-0 max-lg:flex-wrap px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[13px]">
                          <span className="font-bold text-[#0F172A]">{activeAttWeek.label}</span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span className="text-[#64748B] tabular-nums">
                            {formatWeekRange(activeAttWeek.week)}
                          </span>
                        </div>
                        <span className="text-[12.5px] font-semibold text-[#0F172A] tabular-nums">
                          {activeAttWeek.total} / {attScaleMax} slots
                        </span>
                      </div>

                      {activeAttWeek.slots.length === 0 ? (
                        <div className="px-4 py-6 text-center text-[13px] text-[#64748B]">
                          No attendance records for this week.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E2E8F0]">
                          {activeAttWeek.slots.map((s) => {
                            const win = formatSlotWindow(s.start)
                            const bookingCount = data.bookings.filter(
                              (b) => b.slotId === s.id,
                            ).length
                            const ticketCount = data.tickets.filter(
                              (t) => t.slotId === s.id,
                            ).length
                            const activityText =
                              bookingCount > 0 && ticketCount > 0
                                ? `${bookingCount} booking${bookingCount === 1 ? '' : 's'} · ${ticketCount} visit${ticketCount === 1 ? '' : 's'}`
                                : ticketCount > 0
                                  ? `${ticketCount} visit${ticketCount === 1 ? '' : 's'}`
                                  : `${bookingCount} booking${bookingCount === 1 ? '' : 's'}`
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => go?.('Schedule Oversight', { slotId: s.id })}
                                className="max-lg:px-0 max-lg:flex-wrap w-full text-left px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-[#F8FAFC] transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-[13px] font-semibold text-[#0F172A] tabular-nums">
                                    {s.id} · {win.dayDate} · {win.shortTime}
                                  </div>
                                  <div className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                                    Atrium Booth A · {activityText}
                                  </div>
                                </div>
                                {s.missed ? (
                                  <AdminBadge value="BANNED" label="Missed" />
                                ) : s.status === 'COMPLETED' ? (
                                  <AdminBadge value="ACTIVE" label="Completed" />
                                ) : (
                                  <AdminBadge value={s.status} />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-slate-100 pt-3 text-[13px] text-slate-600">
                <div className="font-semibold text-slate-900">Deactivation requires zero outstanding items</div>
                {collectorSlots.length} active/upcoming slots · {collectorHandovers.length} awaiting handovers · {collectorReceivedItems.length} unhanded received items
              </div>
              {auditFooter}
            </section>
          )}

          {isTech && (
            <>
              <section className="rounded-xl border border-slate-200/80 bg-white px-4 py-2 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="min-w-0 text-[15px] sm:text-lg font-bold text-slate-900">
                    Workbench Custody<span className="max-sm:hidden"> Summary</span>
                  </h2>
                  <button
                    type="button"
                    aria-label="Inspect Workload →"
                    onClick={() => go?.('Operations & Audits', { opsTab: 'Tech Workload' })}
                    className="min-h-11 shrink-0 whitespace-nowrap text-[13px] font-semibold text-blue-700 hover:underline"
                  >
                    Workload →
                  </button>
                </div>

                <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
                  {(
                    [
                      ['INSPECTING', 'Inspecting'],
                      ['UNDER_REPAIR', 'Under Repair'],
                      ['AWAITING_BATCH', 'Awaiting Batch'],
                    ] as const
                  ).map(([key, label]) => {
                    const count = stageItems(key).length
                    const active = techStageTab === key
                    const Indicator = active ? ChevronDown : ChevronRight
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTechStageTab(active ? null : key)}
                        aria-expanded={active}
                        className={`min-w-0 cursor-pointer py-2 px-1 text-center transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                          active
                            ? 'bg-blue-50 shadow-[inset_0_-2px_#2563EB]'
                            : 'bg-white hover:bg-slate-100'
                        }`}
                      >
                        <div>
                          <div
                            className={`flex items-center justify-center min-h-8 sm:min-h-4 max-sm:text-[11.5px] leading-4 text-[12.5px] font-medium ${
                              active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                            }`}
                          >
                            {label}
                          </div>
                          <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                            <span className="relative inline-block">
                              {count}
                              <Indicator aria-hidden="true" className="absolute left-full top-1/2 ml-1 size-4 -translate-y-1/2 text-blue-600" />
                            </span>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>

                {techStageTab && (
                  <div className="my-3 max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="text-[13.5px] font-bold text-[#0F172A]">
                      {formatEventLabel(techStageTab)} ({stageItems(techStageTab).length})
                    </div>
                    {stageItems(techStageTab).length === 0 ? (
                      <p className="text-[13px] text-[#64748B]">No items in this stage.</p>
                    ) : (
                      <div className="max-lg:border-0 max-lg:rounded-none divide-y divide-[#E2E8F0] rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
                        {stageItems(techStageTab).map((it) => (
                          <div
                            key={it.id}
                            className="max-lg:px-0 max-lg:flex-wrap px-4 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] tabular-nums">
                                {it.id} · {it.model}
                              </div>
                              <div className="text-[12px] text-[#64748B]">
                                {CATEGORY_LABELS[it.category]}
                                {it.batchId ? ` · Locked in ${it.batchId}` : ''}
                              </div>
                            </div>
                            {it.isHazardous && <AdminBadge value="Hazardous" />}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {auditFooter}
              </section>

              {account.status === 'ACTIVE' && (
                <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 space-y-3">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[15px] sm:text-lg font-bold text-slate-900">
                        <span className="max-sm:hidden">4-Guard </span>Removal Checklist
                      </h2>
                      <span className="shrink-0 text-xs text-slate-600">{techGuardsDone} / 4 passed</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        techHasBackup,
                        techOpenItems.length === 0,
                        techPendingBatches.length === 0,
                        techAwaitingHandovers.length === 0,
                      ].map((ok, i) => (
                        <div
                          key={i}
                          className={`h-1 rounded-full ${ok ? 'bg-[#15803D]' : 'bg-[#CBD5E1]'}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {[
                      {
                        ok: techHasBackup,
                        title: '1. Active Technician Floor (> 1)',
                        desc: techHasBackup
                          ? `${activeTechs.length} active technicians available.`
                          : 'Cannot deactivate the last active technician.',
                      },
                      {
                        ok: techOpenItems.length === 0,
                        title: '2. Zero Open Workbench Items',
                        desc: `${techOpenItems.length} open item(s) currently held.`,
                      },
                      {
                        ok: techPendingBatches.length === 0,
                        title: '3. Zero Pending Recycling Batches',
                        desc: `${techPendingBatches.length} batch(es) awaiting admin confirmation.`,
                      },
                      {
                        ok: techAwaitingHandovers.length === 0,
                        title: '4. Zero Awaiting Handovers',
                        desc: `${techAwaitingHandovers.length} handover(s) awaiting intake.`,
                      },
                    ].map((g) => (
                      <div key={g.title} className="py-3.5 flex items-start gap-3">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[12px] font-bold ${
                            g.ok
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-[#FEF3C7] text-[#A16207]'
                          }`}
                        >
                          {g.ok ? <Check className="w-3.5 h-3.5" /> : '!'}
                        </span>
                        <div>
                          <div className="text-[14px] font-bold text-[#0F172A]">{g.title}</div>
                          <p className="text-[12.5px] text-[#475569] mt-0.5">{g.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {!isOps && (
            <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 space-y-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="min-w-0 text-[15px] sm:text-lg font-bold text-slate-900">
                    <span className="max-sm:hidden">Rolling </span>6-Month Strike Ledger
                  </h2>
                  <AdminBadge
                    value={isBanned ? 'BANNED' : isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                    label={isBanned ? 'Permanent Ban' : isSuspended ? 'Frozen' : currentStrikes ? 'Running' : 'Clear'}
                  />
                </div>
                <div className="inline-flex items-center gap-1 text-sm tabular-nums">
                  <span>
                    <strong
                      className={
                        isBanned || isSuspended
                          ? 'text-[#B91C1C]'
                          : currentStrikes >= 1
                            ? 'text-[#C2410C]'
                            : 'text-[#15803D]'
                      }
                    >
                      {currentStrikes}
                    </strong>{' '}
                    <span className="text-[#64748B]">/ 5 active</span>
                  </span>
                  <span title="Strikes auto-expire after 6 months" className="text-[#64748B]">
                    <Info className="w-4 h-4" />
                  </span>
                </div>
                <StrikeTrack strikeCount={currentStrikes} isBanned={isBanned} />
                {account.strikes.length === 0 ? (
                  <div className="py-8 text-center space-y-1">
                    <div className="text-[14px] font-semibold text-[#0F172A]">
                      No active strikes recorded
                    </div>
                    <p className="text-[13px] text-[#64748B]">
                      0 / 5 strikes in the rolling 6-month window.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {account.strikes.map((s, i) => (
                      <div key={s.id} className="max-lg:flex-wrap py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-[14px] font-semibold text-[#0F172A]">
                            Strike {i + 1} · {formatStrikeReason(s.reason)}
                          </div>
                          <div className="text-[12.5px] text-[#64748B] tabular-nums mt-0.5">
                            {myt(s.at)}{strikeReference(s.ref, data)}
                          </div>
                        </div>
                        <span
                          className={`text-[12.5px] font-bold tabular-nums ${
                            isBanned ? 'text-[#B91C1C]' : 'text-[#334155]'
                          }`}
                        >
                          {isBanned ? 'Archived' : activeIds.has(s.id) ? 'Active' : 'Expired'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {auditFooter}
            </section>
          )}
        </div>

        {/* Right Summary Rail */}
        <section className="rounded-xl border border-slate-200/80 bg-white px-4 py-2 tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 text-base font-bold text-slate-900">Points &amp; Rewards</h2>
            <button
              type="button"
              aria-label="View Rewards Ledger"
              onClick={() =>
                go?.('Rewards & Ledger', {
                  rewardsTab: 'ledger',
                  ledgerRole: isOps ? 'STAFF' : 'CAMPUS_USER',
                  ledgerUserId: account.id,
                })
              }
              className="min-h-11 shrink-0 whitespace-nowrap text-[13px] font-semibold text-blue-700 hover:underline"
            >
              Ledger →
            </button>
          </div>
          {isOps ? (
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 py-3">
              <span className="text-[13px] font-medium text-slate-600">Ops Points Balance</span>
              <strong className="text-2xl text-slate-900">{account.opsPointsBalance ?? 0} pts</strong>
            </div>
          ) : (
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 py-3 text-xs text-slate-600">
              <div className="pr-3">
                Eco-Points
                <div className={`mt-1 text-xl font-bold ${isBanned ? 'text-slate-500 line-through decoration-2' : 'text-slate-900'}`}>
                  {account.ecoPoints} pts
                </div>
              </div>
              <div className="pl-3">
                <span className="sr-only">Spendable </span>Reward Points
                <div className="mt-1 text-xl font-bold text-slate-900">{account.rewardPoints} pts</div>
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {/* Vertical Timeline Audit History Drawer */}
      <AdminDrawer
        dismissOnBackdrop
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Account Audit History"
        subtitle={`${account.name} · ${account.accountCode}`}
        footer={
          <button
            type="button"
            onClick={() => setAuditOpen(false)}
            className="w-full h-[44px] rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[14px] font-semibold text-[#0F172A]"
          >
            Close History
          </button>
        }
      >
        {auditTrail.length === 0 ? (
          <p className="text-[13.5px] text-[#64748B]">
            No immutable audit entries reference this account yet.
          </p>
        ) : (
          <div className="relative pl-6">
            <div className="absolute left-[5px] top-2 bottom-2 w-[2px] bg-[#E2E8F0]" />
            <div className="max-lg:space-y-3 space-y-6">
              {auditTrail.map((log, i) => (
                <div key={log.at + log.ref + i} className="relative space-y-1">
                  <span className="absolute -left-[24px] top-1 w-3 h-3 rounded-full bg-[#475569] ring-4 ring-white" />
                  <div className="text-[12px] text-[#64748B] tabular-nums">
                    {myt(log.at)} · {log.actor === 'SYSTEM' ? 'System' : data.accounts.find(a => a.id === log.actor)?.accountCode ?? 'Account'}
                  </div>
                  <div className="text-[14px] font-bold text-[#0F172A]">
                    {formatEventLabel(log.action)}
                  </div>
                  <p className="text-[13px] text-[#475569] leading-relaxed">
                    {displayText(publicReference(log.detail || log.ref, data.accounts), data)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </AdminDrawer>

      {canEdit && profile?.id === account.id && (
        <CenteredModal dismissOnBackdrop={false} title="Edit Profile" subtitle="Update this account’s full name."
          close={() => { if (!pending) setProfile(null) }}>
          <form className="space-y-4" onSubmit={async (event) => {
            event.preventDefault()
            if (pending || nameError || name === profile.expectedName) return
            const saved = await run(() => api.admin.updateProfile({ ...profile, name }), 'Profile updated')
            if (saved) setProfile(null)
          }}>
            <div className="rounded-lg bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]">
              <p className="font-semibold">{account.accountCode}</p>
              <p className="text-slate-600">{account.email}</p>
            </div>
            <label className="block font-semibold">
              Full Name
              <input className="mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                value={profile.name} disabled={pending || !!stale} aria-invalid={!!nameError}
                aria-describedby={nameError ? 'profile-error' : undefined}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })} />
            </label>
            {nameError && <p id="profile-error" role="alert" className="text-sm text-red-700">{nameError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" disabled={pending} onClick={() => setProfile(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !!nameError || name === profile.expectedName}>
                Save Changes
              </Button>
            </div>
          </form>
        </CenteredModal>
      )}

      {passkeyAction && (
        <PasskeyGateModal
          title={
            passkeyAction === 'BAN'
              ? `Permanent Ban · ${account.name}`
              : `Deactivate Staff · ${account.name}`
          }
          summary={<DialogSummaryCard title={account.name} metadata={account.accountCode} />}
          subtitle={(
            passkeyAction === 'BAN'
              ? 'This permanently bans the campus user account and cannot be undone.'
              : isAdmin ? 'Another active Admin will retain access. Enter your passkey and reason.' : 'All four checks passed. Enter your Admin passkey and reason to deactivate.'
          )}
          actionLabel={passkeyAction === 'BAN' ? 'Confirm Permanent Ban' : 'Confirm Deactivate'}
          onCancel={() => setPasskeyAction(null)}
          onSubmit={async ({ reason, passkey }) => {
            let failure: unknown
            const ok = await run(async () => {
              try {
                await api.admin.account({id: account.id, action: passkeyAction, reason, passkey})
              } catch (error) {
                failure = error
                throw error
              }
            })
            if (failure) throw failure
            if (ok) setPasskeyAction(null)
            return ok
          }}
        />
      )}

      {resetStakeOpen && (
        <CenteredModal dismissOnBackdrop={false}
          title="Reset Deposit Stake to 75"
          onRequestClose={() => setResetStakeOpen(false)}
        >
          <div className="space-y-4">
            <DialogSummaryCard title={account.name} metadata={account.accountCode}>
              <DialogSummaryRow label="Deposit stake" value={<>{stakePts} → 75 pts</>} />
            </DialogSummaryCard>
            <label className="block space-y-1">
              <span className="text-[12.5px] font-semibold text-[#0F172A]">
                Mandatory Reason <span className="text-red-600">*</span>
              </span>
              <textarea
                rows={3}
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder="Explain why deposit stake is being reset..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[13px]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetStakeOpen(false)}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !resetReason.trim()}
                onClick={() =>
                  run(async () => {
                    await api.admin.account({
                      id: account.id,
                      action: 'RESET_STAKE',
                      reason: resetReason.trim(),
                    })
                    setResetStakeOpen(false)
                  }, `${account.name}'s deposit stake reset to 75 pts`)
                }
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13px] font-semibold"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </CenteredModal>
      )}

      {unsuspendOpen && (
        <CenteredModal dismissOnBackdrop={false}
          title="Unsuspend Account"
          subtitle="Restoring access keeps existing strikes and restarts the 6-month expiry period."
          onRequestClose={() => setUnsuspendOpen(false)}
        >
          <div className="space-y-4">
            <DialogSummaryCard title={account.name} metadata={account.accountCode} />
            <label className="block space-y-1">
              <span className="text-[12.5px] font-semibold text-[#0F172A]">
                Mandatory Note <span className="text-red-600">*</span>
              </span>
              <textarea
                rows={3}
                value={unsuspendNote}
                onChange={(e) => setUnsuspendNote(e.target.value)}
                placeholder="Enter review note for unsuspending this account..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[13px]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnsuspendOpen(false)}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !unsuspendNote.trim()}
                onClick={() =>
                  run(async () => {
                    await api.admin.account({
                      id: account.id,
                      action: 'UNSUSPEND',
                      reason: unsuspendNote.trim(),
                    })
                    setUnsuspendOpen(false)
                  }, `${account.name} unsuspended (strikes retained)`)
                }
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13px] font-semibold"
              >
                Confirm Unsuspend
              </button>
            </div>
          </div>
        </CenteredModal>
      )}
    </div>
  )
}
