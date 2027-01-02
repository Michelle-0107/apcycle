import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { validEmail } from '@/lib/accountIdentity'
import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { api, mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { AdminBadge, RoleLabel, StandingBadge } from '../components/AdminBadges'
import { PasskeyGateModal } from '../components/PasskeyGateModal'
import { AdminDrawer } from '../components/AdminDrawer'
import { AccountDetailPage } from './AccountDetailPage'
import type { AdminNavPayload } from './DashboardPage'

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'INVITED', label: 'Invited' },
  { key: 'DEACTIVATED', label: 'Inactive' },
  { key: 'SUSPENDED', label: 'Suspended' },
  { key: 'BANNED', label: 'Banned' },
] as const

export function Accounts({
  initialAccountId,
  go,
}: {
  initialAccountId?: string
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, pending } = useWorkspace()
  const [statusTab, setStatusTab] = useState<string>('ALL')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialAccountId ?? null)
  const [inviteStep, setInviteStep] = useState<'details' | 'passkey' | null>(null)
  const [inviteRole, setInviteRole] = useState<'TECHNICIAN' | 'COLLECTOR' | 'ADMIN'>('TECHNICIAN')
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [lastInvite, setLastInvite] = useState<{ email: string; token: string; url: string } | null>(
    null,
  )

  const email = inviteEmail.trim()
  const normalizedEmail = email.toLowerCase()
  const inviteError =
    !email
      ? ''
      : !validEmail(normalizedEmail)
        ? 'Enter a valid email address.'
        : data.accounts.some((account) => account.email.toLowerCase() === normalizedEmail)
          ? 'An account already uses this email address.'
          : ''

  async function sendInvite(input: Parameters<typeof api.admin.invite>[0]) {
    let failure: unknown
    const ok = await run(async () => {
      try {
        const res = await api.admin.invite(input)
        if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && res.demoToken) {
          const url = `${window.location.origin}/?view=activate&email=${encodeURIComponent(res.email)}&token=${encodeURIComponent(res.demoToken)}`
          setLastInvite({ email: res.email, token: res.demoToken, url })
        }
        setInviteName('')
        setInviteEmail('')
        setInviteStep(null)
      } catch (error) {
        failure = error
        throw error
      }
    }, 'Staff invitation created')
    if (input.role === 'ADMIN' && failure) throw failure
    return ok
  }

  const consumedAccountRef = useRef<string>('')

  useEffect(() => {
    if (!initialAccountId || consumedAccountRef.current === initialAccountId) return
    consumedAccountRef.current = initialAccountId
    setSelectedId(initialAccountId)
  }, [initialAccountId])

  const selectedAccount = data.accounts.find((a) => a.id === selectedId)
  if (selectedAccount) {
    return (
      <AccountDetailPage
        account={selectedAccount}
        onBack={() => setSelectedId(null)}
        go={go}
      />
    )
  }

  const counts: Record<string, number> = {
    ALL: data.accounts.length,
    ACTIVE: 0,
    INVITED: 0,
    DEACTIVATED: 0,
    SUSPENDED: 0,
    BANNED: 0,
  }
  for (const a of data.accounts) {
    counts[a.status] = (counts[a.status] ?? 0) + 1
  }

  const q = search.trim().toLowerCase()
  const filtered = data.accounts.filter((a) => {
    if (statusTab !== 'ALL' && a.status !== statusTab) return false
    if (roleFilter !== 'ALL' && a.role !== roleFilter) return false
    if (q) {
      const hay = `${a.name} ${a.email} ${a.accountCode} ${RoleLabel(a.role, a.email)}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const workloadInfo = (id: string, role: string, status: string): { primary: string; secondary?: string } => {
    if (status === 'INVITED' || status === 'DEACTIVATED') return { primary: '—' }
    if (role === 'TECHNICIAN') {
      const n = data.items.filter(
        (i) =>
          i.ownerTechId === id &&
          ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
      ).length
      const pending = data.handovers
        .filter((h) => h.status === 'AWAITING' && h.assignedTechId === id)
        .reduce((total, h) => total + h.items.length, 0)
      return {
        primary: `${n + pending} Open ${n + pending === 1 ? 'Item' : 'Items'}`,
        secondary: pending ? `${pending} awaiting receipt` : undefined,
      }
    }
    if (role === 'COLLECTOR') {
      const n = data.slots.filter(
        (s) =>
          s.collectorId === id &&
          !['COMPLETED', 'TEMPORARILY_CLOSED'].includes(s.status),
      ).length
      return { primary: n > 0 ? `${n} Upcoming Slots` : 'No Upcoming Slots' }
    }
    return { primary: '—' }
  }

  return (
    <div className="max-lg:pb-14 space-y-4 max-w-[1156px]">
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        <h1 className="min-w-0 max-lg:leading-tight max-sm:text-[21px] text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
          Accounts &amp; Moderation
        </h1>
        <button
          type="button"
          onClick={() => setInviteStep('details')}
          className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap max-lg:gap-1 inline-flex items-center justify-center gap-2 h-[44px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Invite Staff
        </button>
      </div>

      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && lastInvite && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[13px] text-blue-950 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-bold text-[#1D4ED8]">
              Mock Staff Invite Created · {lastInvite.email}
            </div>
            <div className="text-[12px] text-slate-700 font-mono break-all">
              Token: <strong>{lastInvite.token}</strong> · Link: {lastInvite.url}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CopyIdButton value={lastInvite.url} label="Invite link" />
            <button
              type="button"
              onClick={() => setLastInvite(null)}
              className="h-8 px-3 rounded-lg border border-blue-200 bg-white hover:bg-blue-100 text-[12px] font-semibold text-[#1D4ED8]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Status filters */}
      <div className="grid min-w-0 gap-2.5 lg:gap-2 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-3">
        <div role="tablist" aria-label="Filter accounts by status" className="hidden lg:inline-flex lg:order-last w-fit max-w-full items-center flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {STATUS_TABS.map((t) => {
            const active = statusTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusTab(t.key)}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                    active ? 'bg-blue-100 text-[#1D4ED8]' : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {counts[t.key] ?? 0}
                </span>
              </button>
            )
          })}
        </div>

        {/* Search & Role Filter */}
        <div className="grid min-w-0 grid-cols-2 gap-2 md:max-lg:grid-cols-[minmax(0,1fr)_180px_180px] lg:flex lg:items-center">
          <div className="max-md:col-span-full relative min-w-0 flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or account code..."
              className="w-full h-10 lg:h-9 max-lg:rounded-xl pl-10 pr-3 rounded-[8px] border border-[#E2E8F0] focus:border-[#1D4ED8] bg-white text-[13px] xl:text-xs text-[#0F172A] placeholder:text-[#64748B] outline-none"
            />
          </div>
          <BoundedSelect
            ariaLabel="Filter accounts by status"
            value={statusTab}
            onChange={setStatusTab}
            options={STATUS_TABS.map(({ key, label }) => ({
              value: key,
              label: `${key === 'ALL' ? 'All statuses' : label} (${counts[key] ?? 0})`,
            }))}
            compact
            triggerClassName="lg:hidden w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
          />
          <BoundedSelect
            ariaLabel="Filter by role"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: 'ALL', label: 'All roles' },
              { value: 'ADMIN', label: 'Admin' },
              { value: 'TECHNICIAN', label: 'Unified Technician' },
              { value: 'COLLECTOR', label: 'Collector' },
              { value: 'CAMPUS_USER', label: 'Campus User' },
            ]}
            minMenuWidth={205}
            compact
            triggerClassName="w-full lg:w-[172px] h-10 lg:h-9 max-lg:rounded-xl text-[13px] shrink-0 font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-1.5">
          <h3 className="text-[16px] font-semibold text-[#0F172A]">No matching accounts found</h3>
        </section>
      ) : (
        <section className="min-w-0 lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
          <div className="min-w-0">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full lg:table-fixed text-left border-collapse">
              <colgroup className="max-lg:hidden">
                <col />
                <col className="w-[126px] xl:w-[166px]" />
                <col className="w-[118px] xl:w-[178px]" />
                <col className="w-[58px] xl:w-[72px]" />
                <col className="w-[100px] xl:w-[166px]" />
                <col className="w-[80px] xl:w-[122px]" />
                <col className="w-[96px] xl:w-[140px]" />
              </colgroup>
              <thead className="max-lg:sr-only lg:bg-slate-50/80 lg:border-y lg:border-slate-200/80">
                <tr className="[&>th]:h-10 [&>th]:text-xs [&>th]:leading-4 [&>th]:font-semibold [&>th]:normal-case [&>th]:tracking-normal [&>th]:text-slate-600">
                  <th className="pl-3 pr-1 xl:pl-5 xl:pr-3">User</th>
                  <th className="px-1 xl:px-3">Role &amp; Account Code</th>
                  <th className="px-1 xl:px-3">Standing</th>
                  <th className="pl-1 pr-3 xl:pr-4 text-right">Strikes</th>
                  <th className="pl-3 pr-1 xl:pl-4 xl:pr-3">Workload</th>
                  <th className="px-1 xl:px-3 text-right">Points</th>
                  <th className="pl-1 pr-3 xl:pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y lg:divide-slate-100 text-[13px] text-slate-700">
                {filtered.map((u) => {
                  const isOps = u.role === 'TECHNICIAN' || u.role === 'COLLECTOR'
                  const stakeLocked = u.role === 'COLLECTOR' && u.status === 'ACTIVE' && (u.depositStakePts ?? 0) < 25
                  const workload = workloadInfo(u.id, u.role, u.status)
                  return (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedId(u.id)}
                      className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-5 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-slate-50 cursor-pointer transition"
                    >
                      <td className="max-lg:contents py-3 pl-3 pr-1 xl:pl-5 xl:pr-3">
                        <div className="flex min-w-0 items-center gap-1.5 max-lg:row-start-1 max-lg:col-span-2 max-lg:self-start">
                          <span className="min-w-0 [overflow-wrap:anywhere] max-lg:text-sm max-lg:font-bold font-semibold text-[#0F172A]" title={u.name}>{u.name}</span>
                          {stakeLocked && (
                            <span className="shrink-0 whitespace-nowrap rounded-[6px] bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                              Stake Locked
                            </span>
                          )}
                        </div>
                        <div className="max-lg:row-start-2 max-lg:col-span-full md:max-lg:col-span-2 text-xs font-medium text-slate-500 mt-1 [overflow-wrap:anywhere]" title={u.email}>{u.email}</div>
                      </td>
                      <td className="max-lg:col-span-full max-lg:row-start-3 max-lg:flex max-lg:flex-wrap max-lg:items-baseline max-lg:text-xs md:max-lg:row-start-2 md:max-lg:col-start-3 md:max-lg:col-span-1 md:max-lg:justify-self-end py-3 px-1 xl:px-3">
                        <div className="max-lg:text-slate-500 font-medium text-[#0F172A]">{RoleLabel(u.role, u.email)}</div>
                        <div className="text-[12px] text-[#64748B] tabular-nums mt-0.5"><span className="lg:hidden">&nbsp;· </span>
                          <span className="font-semibold text-[#334155] whitespace-nowrap">{u.accountCode}</span>
                        </div>
                      </td>
                      <td className="max-lg:row-start-1 max-lg:col-start-3 max-lg:justify-self-end max-lg:self-start max-md:max-w-[118px] max-md:[&_span]:text-[11px] [&>span]:px-1.5 [&>span]:max-w-full [&>span]:whitespace-normal [&>span]:leading-4 [&_svg]:shrink-0 py-3 px-1 xl:px-2">
                        {stakeLocked ? <AdminBadge value="ACTIVE" /> : <StandingBadge account={u} />}
                      </td>
                      <td className={`max-lg:row-start-6 max-lg:col-start-1 ${u.role !== 'CAMPUS_USER' ? 'max-lg:hidden' : ''} py-3 pl-1 pr-3 xl:pr-4 lg:text-right tabular-nums font-semibold whitespace-nowrap`}>
                        {u.role !== 'CAMPUS_USER' ? (
                          <span className="text-[#94A3B8] font-normal">—</span>
                        ) : (
                          <span
                            className={
                              (u.strikeCount ?? 0) >= 3
                                ? 'text-[#B91C1C]'
                                : (u.strikeCount ?? 0) > 0
                                  ? 'text-[#C2410C]'
                                  : 'text-[#64748B]'
                            }
                          >
                            <span className="lg:hidden">Strikes </span>{u.strikeCount ?? 0} / 5
                          </span>
                        )}
                      </td>
                      <td className={`max-lg:row-start-6 max-lg:col-start-1 max-lg:whitespace-normal max-md:max-w-32 ${workload.primary === '—' ? 'max-lg:hidden' : ''} py-3 pl-3 pr-1 xl:pl-4 xl:pr-3 text-[13px] font-medium text-[#334155] [overflow-wrap:anywhere]`}>
                        <div>{workload.primary}</div>
                        {workload.secondary && (
                          <div className="text-[11.5px] font-medium text-[#64748B] mt-0.5">
                            {workload.secondary}
                          </div>
                        )}
                      </td>
                      <td className={`max-lg:row-start-6 max-lg:text-left ${workload.primary === '—' && isOps ? 'max-lg:col-span-2' : 'max-lg:col-start-2 max-lg:before:content-["·_"]'} ${u.role === 'ADMIN' ? 'max-lg:hidden' : ''} py-3 px-1 xl:px-3 text-right font-semibold text-[#0F172A] tabular-nums [overflow-wrap:anywhere]`}>
                        {isOps
                          ? `${u.opsPointsBalance ?? 0} Ops pts`
                          : u.role === 'ADMIN'
                            ? '—'
                            : u.status === 'BANNED'
                              ? 'Voided'
                              : `${u.ecoPoints} pts`}
                      </td>
                      <td
                        className="max-lg:row-start-6 max-lg:col-start-3 max-lg:justify-self-end py-3 pl-1 pr-3 xl:pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(u.id)}
                          aria-label={`View ${u.name}`}
                          className="inline-flex items-center gap-0.5 text-xs xl:text-[13px] font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {u.status === 'DEACTIVATED'
                            ? 'Reactivate'
                            : u.status === 'INVITED'
                              ? 'Manage'
                              : 'Details'}
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Invite Staff Drawer (v3: Collector / Technician / Admin, self-activation) */}
      <AdminDrawer
        open={inviteStep === 'details'}
        onClose={() => setInviteStep(null)}
        title="Invite Staff Account"
        subtitle="The invitee must activate their account."
        footer={
          <>
            <button
              type="button"
              onClick={() => setInviteStep(null)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || !inviteName.trim() || !email || !!inviteError}
              onClick={() => {
                if (inviteRole === 'ADMIN') setInviteStep('passkey')
                else void sendInvite({ name: inviteName.trim(), email, role: inviteRole })
              }}
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Send Invite
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">Role</label>
            <BoundedSelect
              ariaLabel="Role"
              value={inviteRole}
              onChange={(value) => setInviteRole(value as 'TECHNICIAN' | 'COLLECTOR' | 'ADMIN')}
              options={[
                { value: 'TECHNICIAN', label: 'Unified Technician' },
                { value: 'COLLECTOR', label: 'Collector' },
                { value: 'ADMIN', label: 'Admin' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">Full Name</label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Amir Hakim"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5" htmlFor="invite-email">Email address</label>
            <input
              type="email"
              id="invite-email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              aria-invalid={!!inviteError}
              placeholder="amir.hakim@gmail.com"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
            {inviteError && <p role="alert" className="text-sm text-red-700">{inviteError}</p>}
          </div>
          <div className="rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] p-3.5 text-[12.5px] text-[#1E40AF]">
            All staff roles accept personal or work email. Invitees set their password through the activation link. Collectors start with 75 / 75 Deposit Stake points.
          </div>
        </div>
      </AdminDrawer>
      {inviteStep === 'passkey' && (
        <PasskeyGateModal
          title="Invite Admin"
          subtitle={`Confirm the Admin invitation for ${email}.`}
          actionLabel="Send Invite"
          requireReason={false}
          onCancel={() => setInviteStep('details')}
          onSubmit={({ passkey }) =>
            sendInvite({ name: inviteName.trim(), email, role: 'ADMIN', passkey })
          }
        />
      )}
    </div>
  )
}
